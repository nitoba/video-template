import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import type {Executor} from './acoes';
import type {Evento} from './esquemas';
import {alcanceDaFase, ehLegado, itemDoRender, type Estado} from './estado';
import {AUSENTE, hasherDoDisco} from './artefatos';
import {carregar, ler} from './historico';
import {CAMINHO_DO_GUIA, secaoDoGuia} from './contexto';
import {carregarPapeis, papelPorNome, type DefPapel, type Papeis} from './papeis';

/** As variáveis com que o processo que roda um papel diz à extensão qual é o vídeo e qual é o papel da sessão. */
export const VARIAVEL_DO_VIDEO = 'HARNESS_SLUG';
export const VARIAVEL_DO_PAPEL = 'HARNESS_PAPEL';
/** O render que a sessão do papel julga, como `<seq>:<hash>`: o veredito dela só vale para ele (`revisao_registrar` confere). */
export const VARIAVEL_DO_RENDER = 'HARNESS_RENDER';
/** `estudio` quando o Estúdio abre o pi: a ponte grava as aprovações do humano e ela mesma audita as suspeitas. */
export const VARIAVEL_DA_ORIGEM = 'HARNESS_ORIGEM';

/** O que o pi recebe a mais do que o `pi` do dia a dia: só a extensão do harness, e nada do que contaminaria um contexto limpo. */
const ISOLAMENTO = ['--no-extensions', '--no-skills', '--no-prompt-templates', '--no-context-files', '--no-mcp'];

export type PedidoDePapel = {papel: string; slug: string; /** `provedor/id`; sem ele, o modelo padrão do papel. */ modelo?: string};

export type DepsDoPapel = {
	raiz: string;
	/** O falso nos testes: nenhum teste chama o pi de verdade. */
	executar: Executor;
	sinal?: AbortSignal;
	progresso?: (texto: string) => void;
	/** Sem isto, os arquivos de `harness/papeis` da raiz. */
	papeis?: Papeis;
};

export class ErroDePapel extends Error {
	override name = 'ErroDePapel';
}

export type RenderJulgado = {seq: number; hash: string};

/**
 * O render que uma revisão julga: o vigente da fase, com item no feed, ainda sem revisão e com o arquivo no disco igual ao registrado.
 * Lança `ErroDePapel` dizendo o que falta. Quem pede a revisão e quem a roda conferem isto antes de abrir a sessão.
 */
export function renderParaRevisar(estado: Estado, raiz: string): RenderJulgado & {alcance: 'prova' | 'completo'; item: string; caminho: string} {
	const alcance = alcanceDaFase(estado);
	const render = estado.renders[alcance];
	if (!render) throw new ErroDePapel(`Ainda não há render "${alcance}" registrado. Rode render('${alcance}') antes.`);
	const item = itemDoRender(alcance, render.seq);
	if (!estado.itens[item]) throw new ErroDePapel(`O render ${render.seq} não tem item no feed (foi feito antes de o render publicar um). Rode render('${alcance}') de novo.`);
	if (render.revisao) throw new ErroDePapel(`O render ${render.seq} já tem a revisão ${render.revisao.seq} (${render.revisao.veredito}). Corrija o que ela apontou e rode render('${alcance}') de novo para pedir outra.`);
	const noDisco = hasherDoDisco(raiz)(render.artefato.caminho);
	if (noDisco !== render.artefato.hash) {
		throw new ErroDePapel(`${render.artefato.caminho} ${noDisco === AUSENTE ? 'não existe mais' : 'mudou no disco'} desde o render ${render.seq} (um render novo em andamento?). Espere o render terminar e peça a revisão do render novo.`);
	}
	return {alcance, seq: render.seq, hash: render.artefato.hash, item, caminho: render.artefato.caminho};
}

/** O render que o ambiente da sessão do papel diz que ela julga (`HARNESS_RENDER=<seq>:<hash>`). */
export function renderDoAmbiente(env: Record<string, string | undefined>): RenderJulgado | undefined {
	const m = /^(\d+):(\S+)$/.exec(env[VARIAVEL_DO_RENDER] ?? '');
	return m ? {seq: Number(m[1]), hash: m[2]!} : undefined;
}

const cauda = (texto: string, n = 1500) => (texto.length > n ? `...${texto.slice(-n)}` : texto).trim();

// O contexto

const DO_CORE = new Set(['historico.jsonl', 'ANDAMENTO.md', '.trava', 'README.md']);

/**
 * O que um papel de contexto limpo recebe sobre o vídeo: onde estão o render vigente e os arquivos, os achados do `conferir`
 * sem as respostas, e as seções do guia do papel. Nada do histórico: decisões, comentários e respostas são justificativas.
 */
export function contextoDoPapel(papel: DefPapel, estado: Estado, eventos: readonly Evento[], raiz: string): string {
	const alcance = alcanceDaFase(estado);
	const render = estado.renders[alcance];
	const pasta = join(raiz, 'src', 'videos', estado.slug);
	const arquivos = existsSync(pasta) ? readdirSync(pasta).filter((a) => !DO_CORE.has(a)).sort() : [];
	const conferencia = render?.conferencia && eventos.find((e) => e.tipo === 'conferencia_feita' && e.seq === render.conferencia!.seq);
	const achados = conferencia?.tipo === 'conferencia_feita' ? conferencia.achados : [];
	const guia = papel.guia ?? [];
	const doGuia = guia.length ? readFileSync(join(raiz, CAMINHO_DO_GUIA), 'utf8') : '';

	const partes = [
		`# Contexto do papel "${papel.nome}": vídeo ${estado.slug}, fase "${estado.fase}"`,
		render
			? `Render vigente (${alcance}): ${render.artefato.caminho} (evento ${render.seq}). Item dele no feed: ${itemDoRender(alcance, render.seq)}.`
			: `Ainda não há render ${alcance} registrado.`,
		`Arquivos do vídeo, em src/videos/${estado.slug}/: ${arquivos.join(', ') || '(nenhum)'}.`,
		achados.length
			? ['Relatório do conferir deste render (sem as respostas de quem construiu):', ...achados.map((a) => `- \`${a.id}\` (${a.origem}${a.marco ? `, perto de ${a.marco}` : ''}, em ${a.em} s): ${a.texto}`)].join('\n')
			: 'Relatório do conferir deste render: nenhum achado, ou ainda não rodou.',
	];
	for (const titulo of guia) partes.push(secaoDoGuia(doGuia, titulo) ?? `(a seção "${titulo}" não está em ${CAMINHO_DO_GUIA})`);
	return partes.join('\n\n');
}

// O comando

export type Comando = {comando: string; args: string[]; env: Record<string, string>};

/** O `pi` de um papel: não interativo, em JSON, sem sessão gravada, com a extensão, só as ferramentas do papel e as instruções dele. */
export function comandoDoPapel(papel: DefPapel, pedido: PedidoDePapel, raiz: string, contexto: string, render?: RenderJulgado): Comando {
	return {
		comando: 'pi',
		args: [
			'-p',
			'--mode',
			'json',
			'--no-session',
			'-e',
			join(raiz, 'harness', 'pi', 'index.ts'),
			...ISOLAMENTO,
			'--model',
			pedido.modelo ?? papel.modelo,
			'--tools',
			papel.ferramentas.join(','),
			'--append-system-prompt',
			papel.instrucoes,
			'--append-system-prompt',
			contexto,
			`Faça o seu trabalho de ${papel.nome} no vídeo ${pedido.slug}, como as instruções descrevem.`,
		],
		env: {[VARIAVEL_DO_VIDEO]: pedido.slug, [VARIAVEL_DO_PAPEL]: papel.nome, ...(render && {[VARIAVEL_DO_RENDER]: `${render.seq}:${render.hash}`})},
	};
}

// A saída em JSON

type Registro = {type?: string; toolName?: string; args?: unknown; message?: {role?: string; content?: unknown; stopReason?: string; errorMessage?: string}};

function registros(texto: string): Registro[] {
	return texto.split('\n').flatMap((linha) => {
		try {
			const r: unknown = JSON.parse(linha);
			return typeof r === 'object' && r !== null ? [r as Registro] : [];
		} catch {
			return []; // o stdout do pi é só JSONL, mas uma linha estranha não derruba a leitura
		}
	});
}

const textoDaMensagem = (conteudo: unknown): string =>
	typeof conteudo === 'string'
		? conteudo
		: Array.isArray(conteudo)
			? conteudo.flatMap((b: {type?: string; text?: string}) => (b?.type === 'text' && b.text ? [b.text] : [])).join('\n')
			: '';

/** O que mostrar enquanto o papel trabalha: uma linha por ferramenta que ele chama. */
export function progressoDoRegistro(linha: string, papel: string): string | undefined {
	const [r] = registros(linha);
	if (r?.type !== 'tool_execution_start' || !r.toolName) return undefined;
	const args = JSON.stringify(r.args ?? {});
	return `[${papel}] ${r.toolName} ${args.length > 120 ? `${args.slice(0, 117)}...` : args}`;
}

export type ResultadoDoPapel = {
	/** A última resposta de texto do papel (o resumo que ele dá ao terminar). */
	resposta: string;
	/** O erro que o provedor devolveu no fim (modelo inexistente, sem credencial...), se houve. */
	erroDoModelo?: string;
	/** Os eventos que a sessão do papel gravou no histórico do vídeo. */
	novos: Evento[];
};

/**
 * Roda um papel como uma sessão do pi de contexto limpo: um subprocesso `pi -p --mode json` com a extensão do harness, só com as
 * ferramentas do papel. O que o papel produz entra no histórico pelas ferramentas dele (o `autor` leva o papel); aqui volta só
 * o resumo e os eventos novos. Falha se o papel não existe, não vale nesta fase, ou se o pi sai com erro. Um papel que registra uma
 * revisão nasce preso ao render vigente (seq e hash): se ele não pode ser revisado, nada é aberto; se outro render chegar no meio, o veredito é recusado.
 */
export async function rodarPapel(pedido: PedidoDePapel, deps: DepsDoPapel): Promise<ResultadoDoPapel> {
	const papel = papelPorNome(deps.papeis ?? carregarPapeis(deps.raiz), pedido.papel);
	const estado = carregar(pedido.slug, deps.raiz);
	if (ehLegado(estado)) throw new ErroDePapel(`O vídeo ${pedido.slug} é legado (sem historico.jsonl): nenhum papel roda nele.`);
	if (!papel.fases.includes(estado.fase)) throw new ErroDePapel(`O papel "${papel.nome}" só roda nas fases ${papel.fases.join(', ')}; o vídeo está em "${estado.fase}".`);

	const julga = papel.ferramentas.includes('revisao_registrar') ? renderParaRevisar(estado, deps.raiz) : undefined;

	const antes = ler(pedido.slug, deps.raiz).at(-1)?.seq ?? 0;
	const {comando, args, env} = comandoDoPapel(papel, pedido, deps.raiz, contextoDoPapel(papel, estado, ler(pedido.slug, deps.raiz), deps.raiz), julga && {seq: julga.seq, hash: julga.hash});
	const r = await deps.executar(comando, args, {
		cwd: deps.raiz,
		sinal: deps.sinal,
		env,
		aoEscrever: (linha) => {
			const p = progressoDoRegistro(linha, papel.nome);
			if (p) deps.progresso?.(p);
		},
	});
	if (r.codigo !== 0) throw new ErroDePapel(`O pi do papel "${papel.nome}" saiu com código ${r.codigo}:\n${cauda(r.stderr || r.stdout)}`);

	const mensagens = registros(r.stdout).filter((x) => x.type === 'message_end' && x.message?.role === 'assistant').map((x) => x.message!);
	const ultima = mensagens.at(-1);
	return {
		resposta: textoDaMensagem(ultima?.content).trim(),
		...(ultima?.stopReason === 'error' && {erroDoModelo: ultima.errorMessage ?? 'o provedor devolveu um erro'}),
		novos: ler(pedido.slug, deps.raiz).filter((e) => e.seq > antes),
	};
}
