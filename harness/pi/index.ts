import {relative, resolve} from 'node:path';
import {gerarAndamento, registrarVeto} from '../core/andamento';
import {verificar, hasherDoDisco} from '../core/artefatos';
import {auditar, mudancasEntre, statusDoGit, tirarSnapshot, type LeitorDeStatus, type Snapshot} from '../core/auditoria';
import {humano} from '../core/autores';
import {contextoDaFase} from '../core/contexto';
import {textoDoCusto} from '../core/custos';
import type {Autor} from '../core/esquemas';
import {ehLegado, type VideoEstado} from '../core/estado';
import {depsPadrao, FERRAMENTAS, usarFerramenta, type Deps} from '../core/ferramentas';
import {carregar, ler, temHistorico} from '../core/historico';
import {carregarPapeis, papelPorNome, type DefPapel} from '../core/papeis';
import {renderDoAmbiente, VARIAVEL_DA_ORIGEM, VARIAVEL_DO_PAPEL, VARIAVEL_DO_VIDEO, type RenderJulgado} from '../core/papel';
import {podeEditar, podeLer, podeRodar, type Veredito} from '../core/regras';
import {aprovar, listarVideos, pedidosPendentes} from '../core/videos';
import type {ContextoPi, ExtensionAPI} from './tipos';

const TIPO_DA_ENTRADA = 'video-harness';
const FERRAMENTAS_DE_LEITURA = new Set(['read', 'grep', 'find', 'ls']);

const PREAMBULO = `# Harness de vídeos
Você trabalha num vídeo deste template pelas ferramentas do harness (video_estado, portao_pedir, render, conferir...). Comece cada turno com video_estado: ele traz o contexto da fase e os comentários novos. Siga as fases na ordem. Só o humano aprova: peça com portao_pedir e termine o turno. Não edite historico.jsonl nem ANDAMENTO.md, e não rode render, narrar, conferir ou audio pelo bash: há uma ferramenta para cada um. Escreva para a pessoa sempre em português do Brasil, inclusive as frases curtas entre uma ferramenta e outra.`;

const SEM_VIDEO = 'Nenhum vídeo nesta sessão: crie um com video_criar (peça o briefing a quem pediu antes) ou abra um com /video continuar <slug>. Sem vídeo, o write e o edit ficam barrados.';

/** Divide "novo meu-slug --titulo "Um título"" em argumentos, respeitando as aspas. */
export function dividirArgumentos(texto: string): string[] {
	return [...texto.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? '');
}

function opcao(args: string[], nome: string): string | undefined {
	const i = args.indexOf(`--${nome}`);
	return i >= 0 ? args[i + 1] : undefined;
}

function autorDe(ctx: ContextoPi, origem: 'estudio' | 'terminal', papel?: string, render?: RenderJulgado): Autor {
	return {
		tipo: 'agente',
		sessao: {
			id: ctx.sessionManager.getSessionId(),
			modelo: {provedor: ctx.model?.provider ?? 'desconhecido', id: ctx.model?.id ?? 'desconhecido'},
			...(papel && {papel}),
			origem,
			...(render && {render}),
		},
	};
}

/**
 * Liga o core ao pi: registra as ferramentas, barra `write`, `edit`, `bash` e a leitura da chave antes de executar, injeta o
 * contexto da fase em cada turno, audita o que mudou no disco no fim e traz os comandos /video e /aprovar.
 * Quando `HARNESS_PAPEL` está no ambiente, a sessão é a de um papel (`rodarPapel` a abre): o vídeo é `HARNESS_SLUG`, o autor dos
 * eventos leva o papel, e só as ferramentas do papel passam. Sem ele, é o chat de quem constrói o vídeo.
 * `deps`, `status` e `env` existem para os testes; o pi chama só a função padrão, no fim do arquivo.
 */
export function instalar(
	pi: ExtensionAPI,
	deps: Deps = depsPadrao(),
	status: LeitorDeStatus = statusDoGit,
	env: Record<string, string | undefined> = process.env,
): void {
	const {raiz} = deps;
	// Um papel que não existe derruba a carga da extensão: uma sessão que se diz de um papel sem sê-lo não pode seguir como chat comum.
	const papel: DefPapel | undefined = env[VARIAVEL_DO_PAPEL] ? papelPorNome(carregarPapeis(raiz), env[VARIAVEL_DO_PAPEL]!) : undefined;
	const origem = env[VARIAVEL_DA_ORIGEM] === 'estudio' ? 'estudio' : 'terminal';
	const render = papel ? renderDoAmbiente(env) : undefined;
	const autorDaSessao = (ctx: ContextoPi) => autorDe(ctx, origem, papel?.nome, render);
	let slug: string | undefined = papel ? env[VARIAVEL_DO_VIDEO] : undefined;
	if (papel && !slug) throw new Error(`${VARIAVEL_DO_PAPEL}=${papel.nome} sem ${VARIAVEL_DO_VIDEO}: uma sessão de papel precisa saber qual é o vídeo.`);
	// O que estava alterado quando o turno começou, e de qual vídeo: a auditoria compara com isso.
	let turno: {slug: string; antes: Snapshot; ultimoSeq: number} | undefined;
	// Aprovações gravadas pelo /aprovar desta sessão: qualquer outra que aparecer durante um turno do agente é suspeita. No Estúdio, o
	// humano aprova pela ponte, em outro processo; ela sabe quais aprovações gravou e faz essa conferência no lugar da extensão.
	const auditaAprovacoes = origem !== 'estudio';
	const aprovadasAqui = new Set<number>();

	const lembrar = (novo: string) => {
		slug = novo;
		if (!papel) pi.appendEntry(TIPO_DA_ENTRADA, {slug: novo});
	};

	const estadoDaSessao = (): VideoEstado | undefined => (slug ? carregar(slug, raiz) : undefined);

	const registrarVetoSeDer = (autor: Autor, ferramenta: string, motivo: string) => {
		if (!slug || !temHistorico(slug, raiz)) return;
		try {
			registrarVeto(slug, autor, {ferramenta, motivo, camada: 'extensao_pi'}, {raiz});
		} catch {
			// barrar vale mesmo que não dê para registrar (trava de outro processo)
		}
	};

	pi.on('session_start', (_evento, ctx) => {
		if (papel) return; // o vídeo da sessão de um papel vem do ambiente, e ela não grava entradas
		const guardadas = ctx.sessionManager.getBranch().filter((e) => e.type === 'custom' && e.customType === TIPO_DA_ENTRADA);
		const ultima = guardadas[guardadas.length - 1]?.data as {slug?: string} | undefined;
		slug = ultima?.slug;
		if (slug && ctx.hasUI) ctx.ui.notify(`Vídeo desta sessão: ${slug}`, 'info');
	});

	// Ferramentas

	for (const def of FERRAMENTAS) {
		pi.registerTool({
			name: def.nome,
			label: def.nome,
			description: def.descricao,
			promptSnippet: def.descricao,
			parameters: def.parametros,
			// o pi roda em paralelo as chamadas de uma mesma resposta; estas gravam no histórico e gastam, então uma por vez
			executionMode: 'sequential',
			async execute(_id, params, sinal, aoAtualizar, ctx) {
				const r = await usarFerramenta(def.nome, params, {
					slug,
					autor: autorDaSessao(ctx),
					deps,
					sinal,
					progresso: (texto) => aoAtualizar?.({content: [{type: 'text', text: texto}], details: {}}),
				});
				if (!r.ok) throw new Error(r.motivo);
				if (def.nome === 'video_criar') lembrar((params as {slug: string}).slug);
				return {content: [{type: 'text', text: r.aviso ? `${r.texto}\nAviso: ${r.aviso}` : r.texto}], details: r.dados};
			},
		});
	}

	// Barrar antes de executar

	const julgar = (nome: string, entrada: Record<string, unknown>, ctx: ContextoPi): Veredito | undefined => {
		const caminho = typeof entrada.path === 'string' ? entrada.path : undefined;
		const estado = estadoDaSessao() ?? {legado: true, slug: ''};
		if (papel && !papel.ferramentas.some((f) => f === nome)) {
			return {ok: false, motivo: `${nome} não é uma ferramenta do papel "${papel.nome}" (${papel.ferramentas.join(', ')}). Esta sessão só lê e registra o resultado.`};
		}
		if (FERRAMENTAS_DE_LEITURA.has(nome)) return caminho ? podeLer(estado, caminho, ctx.cwd, autorDaSessao(ctx)) : undefined;
		if (nome === 'bash' && typeof entrada.command === 'string') return podeRodar(estado, entrada.command);
		if (nome === 'write' || nome === 'edit') {
			if (!slug) return {ok: false, motivo: SEM_VIDEO};
			if (!caminho) return undefined;
			// a pasta das chaves e do login do produto também não se escreve: o `~` do pi vira a casa, e `podeLer` já sabe resolvê-lo
			const daPastaDasChaves = podeLer(estado, caminho, ctx.cwd);
			if (!daPastaDasChaves.ok) return daPastaDasChaves;
			return podeEditar(estado, relative(raiz, resolve(ctx.cwd, caminho.replace(/^@/, ''))));
		}
		return undefined;
	};

	pi.on('tool_call', (evento, ctx) => {
		const veredito = julgar(evento.toolName, evento.input, ctx);
		if (!veredito) return undefined;
		if (!veredito.ok) {
			registrarVetoSeDer(autorDaSessao(ctx), evento.toolName, veredito.motivo);
			return {block: true, reason: veredito.motivo};
		}
		if (veredito.aviso && ctx.hasUI) ctx.ui.notify(veredito.aviso, 'info');
		return undefined;
	});

	// Contexto no começo do turno, auditoria no fim

	pi.on('before_agent_start', (evento, ctx) => {
		turno = undefined;
		if (papel) return undefined; // as instruções e o contexto do papel já vão na linha de comando (`rodarPapel`); nada do preâmbulo de quem constrói
		const estado = estadoDaSessao();
		if (!slug || !estado) return {systemPrompt: `${evento.systemPrompt}\n\n${PREAMBULO}\n\n${SEM_VIDEO}`};
		if (ehLegado(estado)) {
			return {systemPrompt: `${evento.systemPrompt}\n\n${PREAMBULO}\n\nO vídeo ${slug} é legado (sem historico.jsonl): só leitura. Crie um vídeo novo com video_criar.`};
		}
		try {
			turno = {slug, antes: tirarSnapshot(raiz, {status}), ultimoSeq: ler(slug, raiz).at(-1)?.seq ?? 0};
		} catch (erro) {
			if (ctx.hasUI) ctx.ui.notify(`Sem auditoria neste turno: ${erro instanceof Error ? erro.message : String(erro)}`, 'warning');
		}
		const contexto = contextoDaFase(verificar(estado, hasherDoDisco(raiz)), {raiz, ferramentas: FERRAMENTAS.map((f) => f.nome)});
		return {systemPrompt: `${evento.systemPrompt}\n\n${PREAMBULO}\n\n${contexto}`};
	});

	pi.on('agent_end', (_evento, ctx) => {
		if (!turno) return;
		const {slug: doTurno, antes, ultimoSeq} = turno;
		const estado = carregar(doTurno, raiz);
		if (ehLegado(estado)) return;
		const eventos = ler(doTurno, raiz);
		const aprovacoesSuspeitas = eventos.filter((ev) => auditaAprovacoes && ev.seq > ultimoSeq && ev.tipo === 'portao_aprovado' && !aprovadasAqui.has(ev.seq));
		const depois = tirarSnapshot(raiz, {status, tambem: Object.keys(antes)});
		const {vetos, avisos} = auditar(estado, mudancasEntre(antes, depois));
		turno = {slug: doTurno, antes: depois, ultimoSeq: eventos.at(-1)?.seq ?? ultimoSeq}; // uma rodada de retry não repete o aviso
		const agente = autorDaSessao(ctx);
		for (const v of vetos) {
			try {
				registrarVeto(doTurno, agente, {ferramenta: 'auditoria', motivo: `${v.caminho}: ${v.motivo}`, camada: 'auditoria'}, {raiz});
			} catch {
				// o aviso abaixo sai mesmo sem o evento
			}
		}
		for (const ev of aprovacoesSuspeitas) {
			try {
				registrarVeto(doTurno, agente, {ferramenta: 'auditoria', motivo: `aprovação ${ev.seq} entrou no histórico durante o turno sem passar pelo /aprovar desta sessão`, camada: 'auditoria'}, {raiz});
			} catch {
				// o aviso abaixo sai mesmo sem o evento
			}
		}
		if (!ctx.hasUI) return;
		if (aprovacoesSuspeitas.length) {
			ctx.ui.notify(
				`Atenção: ${aprovacoesSuspeitas.length} aprovação(ões) entraram no histórico durante o turno do agente sem passar pelo /aprovar desta sessão (eventos ${aprovacoesSuspeitas.map((e) => e.seq).join(', ')}). Se não foi você em outro terminal, confira o historico.jsonl.`,
				'warning',
			);
		}
		if (vetos.length) {
			ctx.ui.notify(
				`A auditoria achou ${vetos.length} alteração(ões) que as regras não permitem. Nada foi desfeito: veja e decida (\`git diff -- <arquivo>\`, \`git checkout -- <arquivo>\`).\n${vetos.map((v) => `- ${v.caminho}: ${v.motivo}`).join('\n')}`,
				'warning',
			);
		}
		for (const a of avisos) ctx.ui.notify(`${a.caminho}: ${a.aviso}`, 'info');
	});

	// Comandos

	pi.registerCommand('video', {
		description: 'Escolhe o vídeo da sessão: /video novo <slug> [--marca id] [--titulo "..."] [--vertical] · /video continuar <slug> · /video estado · /video ferramentas · /video sessao',
		async handler(texto, ctx) {
			const [sub, ...args] = dividirArgumentos(texto);
			const dizer = (m: string, tipo: 'info' | 'warning' | 'error' = 'info') => ctx.ui.notify(m, tipo);

			if (sub === 'novo') {
				const novoSlug = args[0];
				if (!novoSlug) return dizer('Uso: /video novo <slug> [--marca id] [--titulo "..."] [--vertical]', 'warning');
				const r = await usarFerramenta('video_criar', {slug: novoSlug, marca: opcao(args, 'marca'), titulo: opcao(args, 'titulo'), vertical: args.includes('--vertical') || undefined}, {autor: humano(), deps});
				if (!r.ok) return dizer(r.motivo, 'error');
				lembrar(novoSlug);
				return dizer(`${r.texto}\nDescreva o pedido para o agente começar.`);
			}
			if (sub === 'continuar') {
				const alvo = args[0];
				if (!alvo) {
					const lista = listarVideos(raiz).map((v) => (v.legado ? `${v.slug} (legado)` : 'ilegivel' in v ? `${v.slug} (histórico ilegível)` : `${v.slug} · ${v.fase}${v.esperando ? ' · espera você' : ''}`));
					return dizer(`Uso: /video continuar <slug>\n${lista.join('\n') || '(nenhum vídeo)'}`, 'warning');
				}
				const e = carregar(alvo, raiz);
				if (ehLegado(e)) return dizer(`${alvo} é legado (sem historico.jsonl): só leitura, o agente não pode trabalhar nele.`, 'warning');
				lembrar(alvo);
				const espera = pedidosPendentes(e).map((p) => `${p.fase} (pedido ${p.pedido})`);
				return dizer(`Vídeo ${alvo}, fase "${e.fase}".${espera.length ? ` Esperando você: ${espera.join(', ')}. Use /aprovar.` : ''}${e.comentarios.length ? ` ${e.comentarios.length} comentário(s) aberto(s).` : ''}`);
			}
			if (sub === 'estado') {
				if (!slug) return dizer(SEM_VIDEO, 'warning');
				const e = carregar(slug, raiz);
				return dizer(ehLegado(e) ? `${slug} é legado: só leitura.` : gerarAndamento(e, ler(slug, raiz)));
			}
			if (sub === 'ferramentas') {
				const nomes = FERRAMENTAS.map((f) => f.nome);
				const noPi = pi.getAllTools?.().map((t) => t.name);
				const quantas = noPi ? ` (${nomes.filter((n) => noPi.includes(n)).length}/${nomes.length} registradas no pi)` : '';
				const ativas = pi.getActiveTools?.();
				return dizer(`Ferramentas do harness${quantas}: ${nomes.join(', ')}.${ativas ? `\nAtivas nesta sessão: ${ativas.join(', ')}.` : ''}`);
			}
			if (sub === 'sessao') {
				const a = autorDaSessao(ctx);
				const s = a.tipo === 'agente' ? a.sessao : undefined;
				return dizer(`Sessão ${s?.id}: vídeo ${slug ?? '(nenhum)'}, papel ${s?.papel ?? '(nenhum)'}, modelo ${s?.modelo.provedor}/${s?.modelo.id}.`);
			}
			return dizer('Uso: /video novo <slug> ... · /video continuar <slug> · /video estado · /video ferramentas · /video sessao', 'warning');
		},
	});

	if (!papel) {
		pi.registerCommand('revisar', {
			description: 'Pede a revisão final de contexto limpo do render vigente (outra sessão do pi, só de leitura). /revisar [provedor/modelo]',
			async handler(texto, ctx) {
				if (!slug) return ctx.ui.notify(SEM_VIDEO, 'warning');
				ctx.ui.notify('Revisão de contexto limpo em andamento: uma segunda sessão do pi vai olhar o render. Leva minutos.', 'info');
				const r = await usarFerramenta('revisao_pedir', {modelo: texto.trim() || undefined}, {slug, autor: humano(), deps, progresso: (linha) => ctx.ui.setStatus?.('revisao', linha)});
				ctx.ui.setStatus?.('revisao', undefined);
				if (!r.ok) return ctx.ui.notify(r.motivo, 'error');
				ctx.ui.notify(r.texto, 'info');
				pi.sendUserMessage('A revisão de contexto limpo terminou. Chame video_estado para receber os achados, corrija o que for ✗ e responda a cada comentário.', {deliverAs: 'followUp'});
			},
		});
	}

	pi.registerCommand('aprovar', {
		description: 'Aprova um portão que o agente pediu (pergunta antes de gravar). /aprovar [pedido]',
		async handler(texto, ctx) {
			if (!slug) return ctx.ui.notify(SEM_VIDEO, 'warning');
			const e = carregar(slug, raiz);
			if (ehLegado(e)) return ctx.ui.notify(`${slug} é legado: não há portões.`, 'warning');
			const pendentes = pedidosPendentes(e);
			if (!pendentes.length) return ctx.ui.notify('Nenhum portão espera aprovação.', 'info');

			const pedido = Number.parseInt(texto.trim(), 10);
			let alvo = pendentes.find((p) => p.pedido === pedido) ?? (texto.trim() ? undefined : pendentes.length === 1 ? pendentes[0] : undefined);
			if (!alvo && texto.trim()) return ctx.ui.notify(`Não há pedido ${texto.trim()} pendente. Pendentes: ${pendentes.map((p) => p.pedido).join(', ')}.`, 'warning');
			if (!alvo) {
				const rotulo = (p: (typeof pendentes)[number]) => `${p.pedido} · ${p.fase} · ${p.resumo}`;
				const escolha = await ctx.ui.select('Qual portão aprovar?', pendentes.map(rotulo));
				alvo = pendentes.find((p) => rotulo(p) === escolha);
				if (!alvo) return;
			}
			const o = alvo.artefato ? `${alvo.artefato.caminho} (${alvo.artefato.hash.slice(0, 8)})` : alvo.custo ? textoDoCusto(alvo.custo) : 'sem arquivo';
			if (!(await ctx.ui.confirm(`Aprovar o portão "${alvo.fase}"?`, `${alvo.resumo}\n${o}`))) return ctx.ui.notify('Nada foi aprovado.', 'info');
			try {
				aprovadasAqui.add(aprovar(slug, alvo.pedido, humano(), {raiz}).seq);
			} catch (erro) {
				return ctx.ui.notify(erro instanceof Error ? erro.message : String(erro), 'error');
			}
			ctx.ui.notify(`Portão "${alvo.fase}" aprovado. O agente segue.`, 'info');
			pi.sendUserMessage(`Portão "${alvo.fase}" aprovado (pedido ${alvo.pedido}). Siga.`, {deliverAs: 'followUp'});
		},
	});
}

export default function (pi: ExtensionAPI): void {
	instalar(pi);
}
