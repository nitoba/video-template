import {existsSync, readFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {artefatoDe} from '../core/artefatos';
import type {Executor} from '../core/acoes';
import {FERRAMENTAS, usarFerramenta, type Deps} from '../core/ferramentas';
import {agente, ATE_A_PROVA, ATE_O_TRATAMENTO, escrever, executorFalso, gravarHistorico, limparRaizes, raizDeTeste, revisor} from '../core/fixtures';
import {ler, RAIZ_PADRAO} from '../core/historico';
import {renderDoAmbiente} from '../core/papel';
import type {Autor} from '../core/esquemas';
import {instalar} from './index';
import type {ContextoPi, DefinicaoDeFerramentaPi, EntradaDeSessao, ExtensionAPI} from './tipos';

afterEach(limparRaizes);

/** Uma ExtensionAPI de mentira: guarda o que a extensão registra e deixa o teste disparar os ganchos. */
function piFalso() {
	const ferramentas = new Map<string, DefinicaoDeFerramentaPi>();
	const comandos = new Map<string, {description?: string; handler(args: string, ctx: ContextoPi): Promise<void> | void}>();
	const ganchos = new Map<string, ((e: never, ctx: ContextoPi) => unknown)[]>();
	const entradas: EntradaDeSessao[] = [];
	const enviadas: string[] = [];
	const ativas: string[] = [];
	const api = {
		on: (evento: string, handler: (e: never, ctx: ContextoPi) => unknown) => {
			ganchos.set(evento, [...(ganchos.get(evento) ?? []), handler]);
		},
		registerTool: (def: DefinicaoDeFerramentaPi) => void ferramentas.set(def.name, def),
		registerCommand: (nome: string, opcoes: {description?: string; handler(args: string, ctx: ContextoPi): Promise<void> | void}) => void comandos.set(nome, opcoes),
		appendEntry: (customType: string, data?: unknown) => void entradas.push({type: 'custom', customType, data}),
		sendUserMessage: (texto: string) => void enviadas.push(texto),
		getActiveTools: () => ativas,
		getAllTools: () => FERRAMENTAS.map((f) => ({name: f.nome})),
	} as unknown as ExtensionAPI;
	const dispara = async (evento: string, payload: unknown, ctx: ContextoPi) => {
		let ultimo: unknown;
		for (const h of ganchos.get(evento) ?? []) ultimo = await h(payload as never, ctx);
		return ultimo as {block?: boolean; reason?: string; systemPrompt?: string} | undefined;
	};
	return {api, ferramentas, comandos, ganchos, entradas, enviadas, ativas, dispara};
}

function contexto(pi: ReturnType<typeof piFalso>, cwd: string, confirmar: boolean | ((t: string, m: string) => boolean) = true) {
	const avisos: {mensagem: string; tipo?: string}[] = [];
	const perguntas: {titulo: string; mensagem: string}[] = [];
	const estados: (string | undefined)[] = [];
	const ctx: ContextoPi = {
		cwd,
		hasUI: true,
		model: {provider: 'anthropic', id: 'claude-opus-5-5'},
		ui: {
			notify: (mensagem, tipo) => void avisos.push({mensagem, tipo}),
			confirm: async (titulo, mensagem) => (perguntas.push({titulo, mensagem}), typeof confirmar === 'function' ? confirmar(titulo, mensagem) : confirmar),
			select: async (_t, opcoes) => opcoes[0],
			setStatus: (_chave, texto) => void estados.push(texto),
		},
		sessionManager: {getSessionId: () => 'sessao-pi-1', getBranch: () => pi.entradas},
	};
	return {ctx, avisos, perguntas, estados};
}

function montar(opcoes: {status?: () => string[]; passos?: typeof ATE_O_TRATAMENTO; env?: Record<string, string | undefined>} = {}) {
	const raiz = raizDeTeste('x', {'src/videos/x/tratamento.md': '# tratamento'});
	gravarHistorico(raiz, 'x', opcoes.passos ?? ATE_O_TRATAMENTO);
	const executar = executorFalso();
	const deps: Deps = {raiz, executar, fetch: (async () => new Response('')) as typeof fetch, arquivoDaChave: join(raiz, 'chave.key')};
	const pi = piFalso();
	const estado = {status: opcoes.status ?? (() => [])};
	instalar(pi.api, deps, () => estado.status(), opcoes.env ?? {});
	const c = contexto(pi, raiz);
	return {raiz, deps, executar, pi, estado, ...c};
}

const chamar = (m: ReturnType<typeof montar>, toolName: string, input: Record<string, unknown>) => m.pi.dispara('tool_call', {toolName, toolCallId: 't1', input}, m.ctx);
const comando = (m: ReturnType<typeof montar>, nome: string, args = '') => m.pi.comandos.get(nome)!.handler(args, m.ctx);
const abrir = (m: ReturnType<typeof montar>) => comando(m, 'video', 'continuar x');

describe('o que a extensão registra', () => {
	it('uma ferramenta do pi por item de FERRAMENTAS, com a descrição e os parâmetros da definição', () => {
		const {pi} = montar();
		expect([...pi.ferramentas.keys()]).toEqual(FERRAMENTAS.map((f) => f.nome));
		for (const def of FERRAMENTAS) {
			const registrada = pi.ferramentas.get(def.nome)!;
			expect(registrada.description).toBe(def.descricao);
			expect(registrada.parameters).toBe(def.parametros);
			expect(registrada.executionMode).toBe('sequential');
		}
	});

	it('os comandos /video, /aprovar e /revisar e os ganchos de dentro do loop', () => {
		const {pi} = montar();
		expect([...pi.comandos.keys()].sort()).toEqual(['aprovar', 'revisar', 'video']);
		expect([...pi.ganchos.keys()].sort()).toEqual(['agent_end', 'before_agent_start', 'session_start', 'tool_call']);
	});
});

describe('o gancho tool_call barra antes de executar', () => {
	it('write numa cena antes do tratamento aprovado: bloqueado com o motivo da regra, e o veto fica no histórico', async () => {
		const m = montar();
		await abrir(m);
		const r = await chamar(m, 'write', {path: 'src/videos/x/Video.tsx', content: 'x'});
		expect(r).toEqual({block: true, reason: expect.stringMatching(/cenas só entram depois que o tratamento for aprovado.*portao_pedir\("tratamento"\)/)});
		expect(ler('x', m.raiz).at(-1)).toMatchObject({tipo: 'veto', ferramenta: 'write', camada: 'extensao_pi', sessao: 'sessao-pi-1'});
	});

	it.each([
		['edit no molde', 'edit', {path: 'src/videos/_modelo/Video.tsx'}, /molde/],
		['write no histórico', 'write', {path: 'src/videos/x/historico.jsonl'}, /só o core escreve/],
		['write no andamento, com @ e caminho absoluto', 'write', {path: '@ABS/src/videos/x/ANDAMENTO.md'}, /gerado do histórico/],
		['write fora do repositório', 'write', {path: '/etc/hosts'}, /não é um caminho dentro do repositório/],
		['bash: render', 'bash', {command: 'bun run render x'}, /ferramenta render/],
		['bash: narrar encadeado', 'bash', {command: 'cd . && bun run narrar x'}, /narracao_gerar/],
		['bash: curl na Gemini API', 'bash', {command: 'curl https://generativelanguage.googleapis.com/v1beta/interactions'}, /narracao_estimar/],
	] as [string, string, Record<string, unknown>, RegExp][])('%s', async (_nome, tool, input, motivo) => {
		const m = montar();
		await abrir(m);
		const entrada = {...input, ...(typeof input.path === 'string' ? {path: input.path.replace('ABS', m.raiz)} : {})};
		const r = await chamar(m, tool, entrada);
		expect(r?.block).toBe(true);
		expect(r?.reason).toMatch(motivo);
	});

	it('a chave da Gemini API: nem ler, nem listar, nem procurar, nem pelo bash, com ou sem vídeo na sessão', async () => {
		const m = montar();
		const chave = join(homedir(), '.config', 'video-harness', 'gemini.key');
		for (const sessao of ['sem vídeo', 'com vídeo']) {
			if (sessao === 'com vídeo') await abrir(m);
			for (const [tool, input] of [
				['read', {path: chave}],
				['read', {path: '~/.config/video-harness/gemini.key'}],
				['grep', {pattern: 'sk', path: join(homedir(), '.config', 'video-harness')}],
				['find', {path: '~/.config/video-harness'}],
				['ls', {path: join(homedir(), '.config', 'video-harness')}],
				['bash', {command: 'cat ~/.config/video-harness/gemini.key'}],
				['bash', {command: `head -c 5 ${chave}`}],
			] as const) {
				const r = await chamar(m, tool, input as Record<string, unknown>);
				expect(r, `${sessao}: ${tool}`).toEqual({block: true, reason: expect.stringMatching(/chave da Gemini API/)});
			}
		}
	});

	it('o login do produto (produto.json): o gancho barra ler, copiar, procurar e editar, com ou sem vídeo na sessão', async () => {
		const m = montar();
		const produto = join(homedir(), '.config', 'video-harness', 'produto.json');
		for (const sessao of ['sem vídeo', 'com vídeo']) {
			if (sessao === 'com vídeo') await abrir(m);
			for (const [tool, input] of [
				['read', {path: produto}],
				['read', {path: '~/.config/video-harness/produto.json'}],
				['grep', {pattern: 'senha', path: produto}],
				['find', {path: '~/.config/video-harness'}],
				['bash', {command: 'cat ~/.config/video-harness/produto.json'}],
				['bash', {command: 'jq .produtos produto.json'}],
				['bash', {command: `cp ${produto} /tmp/p.json`}],
				['write', {path: produto, content: '{}'}],
				['edit', {path: '~/.config/video-harness/produto.json'}],
			] as const) {
				const r = await chamar(m, tool, input as Record<string, unknown>);
				expect(r, `${sessao}: ${tool}`).toMatchObject({block: true});
			}
		}
	});

	it('o que as regras permitem passa: ler o repositório, rodar tipos, editar cena depois do tratamento aprovado', async () => {
		const m = montar();
		await abrir(m);
		expect(await chamar(m, 'read', {path: 'src/videos/x/tratamento.md'})).toBeUndefined();
		expect(await chamar(m, 'read', {path: '/etc/hosts'})).toBeUndefined();
		expect(await chamar(m, 'bash', {command: 'bun run tipos'})).toBeUndefined();
		expect(await chamar(m, 'write', {path: 'docs/notas.md', content: 'x'})).toBeUndefined();
		expect(await chamar(m, 'ferramenta_que_nao_e_nossa', {path: 'qualquer'})).toBeUndefined();

		const aprovado = montar({passos: [...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 't', artefato: {caminho: 'src/videos/x/tratamento.md', hash: 'a'}, por: agente}, {tipo: 'portao_aprovado', pedido: 5}]});
		await abrir(aprovado);
		expect(await chamar(aprovado, 'write', {path: 'src/videos/x/Video.tsx', content: 'x'})).toBeUndefined();
		expect(await chamar(aprovado, 'edit', {path: join(aprovado.raiz, 'src/videos/x/Video.tsx')})).toBeUndefined();
	});

	it('mexer no kit passa, com aviso para rodar tipos', async () => {
		const m = montar({passos: [...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 't', artefato: {caminho: 'src/videos/x/tratamento.md', hash: 'a'}, por: agente}, {tipo: 'portao_aprovado', pedido: 5}]});
		await abrir(m);
		expect(await chamar(m, 'edit', {path: 'src/kit/motion.tsx'})).toBeUndefined();
		expect(m.avisos.at(-1)?.mensagem).toMatch(/bun run tipos/);
	});

	it('sem vídeo na sessão, write e edit ficam barrados e dizem como abrir um', async () => {
		const m = montar();
		const r = await chamar(m, 'write', {path: 'docs/notas.md', content: 'x'});
		expect(r).toEqual({block: true, reason: expect.stringMatching(/Nenhum vídeo nesta sessão.*\/video continuar/)});
	});

	it('vídeo legado na sessão: nada se edita', async () => {
		const m = montar();
		escrever(m.raiz, 'src/videos/antigo/Video.tsx', 'x');
		await comando(m, 'video', 'continuar antigo');
		expect(m.avisos.at(-1)).toMatchObject({tipo: 'warning', mensagem: expect.stringMatching(/legado/)});
		const r = await chamar(m, 'write', {path: 'docs/x.md', content: 'x'});
		expect(r).toEqual({block: true, reason: expect.stringMatching(/Nenhum vídeo nesta sessão/)}); // /video continuar recusou: a sessão segue sem vídeo
	});
});

describe('before_agent_start', () => {
	const iniciar = (m: ReturnType<typeof montar>) => m.pi.dispara('before_agent_start', {systemPrompt: 'BASE', prompt: 'oi'}, m.ctx);

	it('injeta o contexto da fase: preâmbulo, fase, portão e as seções do guia', async () => {
		const m = montar();
		await abrir(m);
		const r = await iniciar(m);
		expect(r?.systemPrompt).toMatch(/^BASE\n\n# Harness de vídeos/);
		expect(r?.systemPrompt).toContain('# Vídeo x: fase "tratamento"');
		expect(r?.systemPrompt).toContain('## 2. Roteiro');
		expect(r?.systemPrompt).toContain('Só o humano aprova');
	});

	it('sem vídeo, diz como abrir ou criar um', async () => {
		const r = await iniciar(montar());
		expect(r?.systemPrompt).toContain('Nenhum vídeo nesta sessão');
	});
});

describe('a auditoria no fim do turno', () => {
	it('o que mudou contra as regras vira evento veto e aviso, e nada é desfeito; core e permitido ficam de fora', async () => {
		let sujo: string[] = [];
		const m = montar({status: () => sujo});
		await abrir(m);
		await m.pi.dispara('before_agent_start', {systemPrompt: 'BASE'}, m.ctx);

		escrever(m.raiz, 'src/videos/x/Video.tsx', 'o agente escreveu pelo bash');
		escrever(m.raiz, 'docs/notas.md', 'permitido');
		sujo = ['src/videos/x/Video.tsx', 'docs/notas.md', 'src/videos/x/historico.jsonl', 'src/videos/x/ANDAMENTO.md'];
		await m.pi.dispara('agent_end', {messages: []}, m.ctx);

		const vetos = ler('x', m.raiz).filter((e) => e.tipo === 'veto');
		expect(vetos).toHaveLength(1);
		expect(vetos[0]).toMatchObject({camada: 'auditoria', ferramenta: 'auditoria', sessao: 'sessao-pi-1', motivo: expect.stringMatching(/^src\/videos\/x\/Video.tsx: As cenas só entram/)});
		const aviso = m.avisos.find((a) => a.tipo === 'warning');
		expect(aviso?.mensagem).toMatch(/Nada foi desfeito.*Video.tsx/s);
		expect(readFileSync(join(m.raiz, 'src/videos/x/Video.tsx'), 'utf8')).toBe('o agente escreveu pelo bash');
		expect(existsSync(join(m.raiz, 'docs/notas.md'))).toBe(true);

		await m.pi.dispara('agent_end', {messages: []}, m.ctx); // uma segunda rodada não repete
		expect(ler('x', m.raiz).filter((e) => e.tipo === 'veto')).toHaveLength(1);
	});

	it('aprovação que entra no histórico durante o turno sem passar pelo /aprovar vira veto e aviso', async () => {
		const m = montar();
		gravarHistorico(m.raiz, 'x', [{tipo: 'portao_pedido', fase: 'tratamento', resumo: 'r', artefato: artefatoDe(m.raiz, 'src/videos/x/tratamento.md'), por: agente}]);
		await abrir(m);
		await m.pi.dispara('before_agent_start', {systemPrompt: 'BASE'}, m.ctx);
		gravarHistorico(m.raiz, 'x', [{tipo: 'portao_aprovado', pedido: 5, por: {tipo: 'humano', nome: 'forjado'}}]); // como um bash escreveria
		await m.pi.dispara('agent_end', {messages: []}, m.ctx);
		expect(ler('x', m.raiz).filter((e) => e.tipo === 'veto').at(-1)).toMatchObject({camada: 'auditoria', motivo: expect.stringMatching(/aprovação 6 entrou no histórico durante o turno/)});
		expect(m.avisos.find((a) => a.tipo === 'warning')?.mensagem).toMatch(/sem passar pelo \/aprovar/);
	});

	it('aberta pelo Estúdio, a extensão deixa a conferência das aprovações para a ponte', async () => {
		const m = montar({env: {HARNESS_ORIGEM: 'estudio'}});
		gravarHistorico(m.raiz, 'x', [{tipo: 'portao_pedido', fase: 'tratamento', resumo: 'r', artefato: artefatoDe(m.raiz, 'src/videos/x/tratamento.md'), por: agente}]);
		await abrir(m);
		await m.pi.dispara('before_agent_start', {systemPrompt: 'BASE'}, m.ctx);
		gravarHistorico(m.raiz, 'x', [{tipo: 'portao_aprovado', pedido: 5, por: {tipo: 'humano', nome: 'ana'}}]); // o humano aprovou pela ponte
		await m.pi.dispara('agent_end', {messages: []}, m.ctx);
		expect(ler('x', m.raiz).some((e) => e.tipo === 'veto')).toBe(false);
	});

	it('aprovação pelo /aprovar desta sessão durante o turno não é suspeita', async () => {
		const m = montar();
		gravarHistorico(m.raiz, 'x', [{tipo: 'portao_pedido', fase: 'tratamento', resumo: 'r', artefato: artefatoDe(m.raiz, 'src/videos/x/tratamento.md'), por: agente}]);
		await abrir(m);
		await m.pi.dispara('before_agent_start', {systemPrompt: 'BASE'}, m.ctx);
		await comando(m, 'aprovar');
		await m.pi.dispara('agent_end', {messages: []}, m.ctx);
		expect(ler('x', m.raiz).some((e) => e.tipo === 'veto')).toBe(false);
		expect(m.avisos.filter((a) => a.tipo === 'warning')).toEqual([]);
	});

	it('um turno limpo não deixa veto', async () => {
		const m = montar();
		await abrir(m);
		await m.pi.dispara('before_agent_start', {systemPrompt: 'BASE'}, m.ctx);
		await m.pi.dispara('agent_end', {messages: []}, m.ctx);
		expect(ler('x', m.raiz).some((e) => e.tipo === 'veto')).toBe(false);
		expect(m.avisos.filter((a) => a.tipo === 'warning')).toEqual([]);
	});
});

describe('as ferramentas registradas', () => {
	const rodar = (m: ReturnType<typeof montar>, nome: string, params: unknown = {}) => m.pi.ferramentas.get(nome)!.execute('t1', params, undefined, undefined, m.ctx);

	it('video_estado devolve o texto e os dados; a autoria é a sessão do pi, com modelo e origem', async () => {
		const m = montar();
		await abrir(m);
		const r = await rodar(m, 'video_estado');
		expect(r.content[0]!.text).toContain('# Vídeo x: fase "tratamento"');
		await rodar(m, 'decisao_registrar', {texto: 'fundo claro'});
		expect(ler('x', m.raiz).at(-1)).toMatchObject({tipo: 'decisao', por: {tipo: 'agente', sessao: {id: 'sessao-pi-1', modelo: {provedor: 'anthropic', id: 'claude-opus-5-5'}, origem: 'terminal'}}});
	});

	it('aberta pelo Estúdio, a autoria leva origem estudio', async () => {
		const m = montar({env: {HARNESS_ORIGEM: 'estudio'}});
		await abrir(m);
		await rodar(m, 'decisao_registrar', {texto: 'fundo claro'});
		expect(ler('x', m.raiz).at(-1)).toMatchObject({por: {tipo: 'agente', sessao: {origem: 'estudio'}}});
	});

	it('uma recusa do core vira erro da ferramenta com o motivo', async () => {
		const m = montar();
		await abrir(m);
		await expect(rodar(m, 'render', {alcance: 'prova'})).rejects.toThrow(/render só existe nas fases prova, completo/);
	});

	it('sem vídeo na sessão a ferramenta diz como abrir um', async () => {
		const m = montar();
		await expect(rodar(m, 'video_estado')).rejects.toThrow(/Nenhum vídeo nesta sessão/);
	});

	it('video_criar passa a ser o vídeo da sessão e isso fica guardado com appendEntry', async () => {
		const m = montar();
		const executar = executorFalso((c, cwd) => {
			if (c.args[1] !== 'novo') return;
			escrever(cwd, 'src/videos/outro/timeline.json', '{}');
			gravarHistorico(cwd, 'outro', [ATE_O_TRATAMENTO[0]!]);
		});
		const pi = piFalso();
		instalar(pi.api, {...m.deps, executar}, () => []);
		const c = contexto(pi, m.raiz);
		await pi.ferramentas.get('video_criar')!.execute('t1', {slug: 'outro', marca: 'agrotrace'}, undefined, undefined, c.ctx);
		expect(pi.entradas).toEqual([{type: 'custom', customType: 'video-harness', data: {slug: 'outro'}}]);
		const e = await pi.ferramentas.get('video_estado')!.execute('t2', {}, undefined, undefined, c.ctx);
		expect(e.content[0]!.text).toContain('# Vídeo outro');
	});
});

describe('/video', () => {
	it('continuar guarda o slug com appendEntry, e uma sessão nova o recupera em session_start', async () => {
		const m = montar();
		await abrir(m);
		expect(m.pi.entradas).toEqual([{type: 'custom', customType: 'video-harness', data: {slug: 'x'}}]);
		expect(m.avisos.at(-1)?.mensagem).toMatch(/Vídeo x, fase "tratamento"/);

		const pi2 = piFalso();
		instalar(pi2.api, m.deps, () => []);
		pi2.entradas.push(...m.pi.entradas);
		const c = contexto(pi2, m.raiz);
		await pi2.dispara('session_start', {reason: 'resume'}, c.ctx);
		expect(c.avisos[0]?.mensagem).toBe('Vídeo desta sessão: x');
		const r = await pi2.ferramentas.get('video_estado')!.execute('t', {}, undefined, undefined, c.ctx);
		expect(r.content[0]!.text).toContain('# Vídeo x');
	});

	it('continuar sem slug lista os vídeos; slug que não é um vídeo de verdade não vira o da sessão', async () => {
		const m = montar();
		await comando(m, 'video', 'continuar');
		expect(m.avisos.at(-1)?.mensagem).toMatch(/Uso: \/video continuar <slug>\nx · tratamento/);
		expect(m.pi.entradas).toEqual([]);
	});

	it('novo cria pelo script (como humano), guarda o slug e aceita aspas no título', async () => {
		const m = montar();
		await comando(m, 'video', 'novo meu-video --marca pectrace --titulo "Um título longo" --vertical');
		expect(m.executar.chamadas[0]!.args).toEqual(['run', 'novo', 'meu-video', '--marca', 'pectrace', '--titulo', 'Um título longo', '--vertical']);
	});

	it('estado mostra o andamento; ferramentas lista as do harness', async () => {
		const m = montar();
		await abrir(m);
		await comando(m, 'video', 'estado');
		expect(m.avisos.at(-1)?.mensagem).toContain('# Validação · andamento');
		await comando(m, 'video', 'ferramentas');
		expect(m.avisos.at(-1)?.mensagem).toContain('portao_pedir');
		await comando(m, 'video', 'bobagem');
		expect(m.avisos.at(-1)?.tipo).toBe('warning');
	});
});

describe('/aprovar', () => {
	function comPedido(confirmar = true) {
		const m = montar();
		gravarHistorico(m.raiz, 'x', [{tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato: artefatoDe(m.raiz, 'src/videos/x/tratamento.md'), por: agente}]);
		const c = contexto(m.pi, m.raiz, confirmar);
		return {...m, ...c};
	}

	it('pergunta pela interface, aprova como humano e manda o agente seguir', async () => {
		const m = comPedido();
		await abrir(m);
		await comando(m, 'aprovar');
		expect(m.perguntas[0]).toMatchObject({titulo: 'Aprovar o portão "tratamento"?', mensagem: expect.stringContaining('o tratamento\nsrc/videos/x/tratamento.md')});
		expect(ler('x', m.raiz).at(-1)).toMatchObject({tipo: 'portao_aprovado', pedido: 5, por: {tipo: 'humano'}});
		expect(m.pi.enviadas).toEqual(['Portão "tratamento" aprovado (pedido 5). Siga.']);
	});

	it('se você disser que não, nada é gravado', async () => {
		const m = comPedido(false);
		await abrir(m);
		await m.pi.comandos.get('aprovar')!.handler('5', m.ctx);
		expect(ler('x', m.raiz).some((e) => e.tipo === 'portao_aprovado')).toBe(false);
		expect(m.pi.enviadas).toEqual([]);
	});

	it('sem pedido pendente, sem vídeo ou com pedido errado, só avisa', async () => {
		const m = montar();
		await comando(m, 'aprovar');
		expect(m.avisos.at(-1)?.mensagem).toMatch(/Nenhum vídeo nesta sessão/);
		await abrir(m);
		await comando(m, 'aprovar');
		expect(m.avisos.at(-1)?.mensagem).toBe('Nenhum portão espera aprovação.');
		gravarHistorico(m.raiz, 'x', [{tipo: 'portao_pedido', fase: 'tratamento', resumo: 'r', artefato: artefatoDe(m.raiz, 'src/videos/x/tratamento.md'), por: agente}]);
		await m.pi.comandos.get('aprovar')!.handler('99', m.ctx);
		expect(m.avisos.at(-1)?.mensagem).toMatch(/Não há pedido 99 pendente. Pendentes: 5/);
	});

	it('arquivo que mudou depois do pedido: o erro do core chega como aviso e nada é gravado', async () => {
		const m = comPedido();
		await abrir(m);
		escrever(m.raiz, 'src/videos/x/tratamento.md', '# mudou');
		await comando(m, 'aprovar');
		expect(m.avisos.at(-1)).toMatchObject({tipo: 'error', mensagem: expect.stringMatching(/mudou desde o pedido 5/)});
		expect(m.pi.enviadas).toEqual([]);
	});
});

// Papéis

const ARQUIVO_DO_REVISOR = readFileSync(join(RAIZ_PADRAO, 'harness', 'papeis', 'revisor.md'), 'utf8');
const AMBIENTE_DO_REVISOR = {HARNESS_PAPEL: 'revisor', HARNESS_SLUG: 'x'};

/** A prova com um render (seq 10) e o item dele (seq 11), feitos pela sessão `s1`; o papel revisor está na raiz. */
function raizComRender() {
	const raiz = raizDeTeste('x', {'src/videos/x/tratamento.md': '# tratamento', 'harness/papeis/revisor.md': ARQUIVO_DO_REVISOR, 'out/x.mp4': 'mp4'});
	gravarHistorico(raiz, 'x', [
		...ATE_A_PROVA,
		{tipo: 'render_feito', alcance: 'prova', artefato: artefatoDe(raiz, 'out/x.mp4'), por: agente},
		{tipo: 'item_publicado', item: 'prova-10', tipoItem: 'prova', titulo: 'Render', artefatos: [], sessao: 's1', por: agente},
	]);
	return raiz;
}

/** Sem `env`, o ambiente que `rodarPapel` monta: o papel, o vídeo e o render que a sessão julga (seq 10 e o hash do arquivo). */
function montarPapel(envDado?: Record<string, string | undefined>) {
	const raiz = raizComRender();
	const env = envDado ?? {...AMBIENTE_DO_REVISOR, HARNESS_RENDER: `10:${artefatoDe(raiz, 'out/x.mp4').hash}`};
	const deps: Deps = {raiz, executar: executorFalso(), fetch: (async () => new Response('')) as typeof fetch, arquivoDaChave: join(raiz, 'chave.key')};
	const pi = piFalso();
	instalar(pi.api, deps, () => [], env);
	return {raiz, deps, pi, ...contexto(pi, raiz)};
}

describe('uma sessão de papel (HARNESS_PAPEL no ambiente)', () => {
	const chamar = (m: ReturnType<typeof montarPapel>, toolName: string, input: Record<string, unknown>) => m.pi.dispara('tool_call', {toolName, toolCallId: 't1', input}, m.ctx);
	const executar = (m: ReturnType<typeof montarPapel>, nome: string, params: unknown = {}) => m.pi.ferramentas.get(nome)!.execute('t1', params, undefined, undefined, m.ctx);

	it('o vídeo vem do ambiente, o autor dos eventos leva o papel, e nada é guardado na sessão', async () => {
		const m = montarPapel();
		await m.pi.dispara('session_start', {reason: 'startup'}, m.ctx);
		await executar(m, 'revisao_registrar', {veredito: 'refazer', achados: [{quadro: 126, texto: 'texto cortado', gravidade: 'alta'}]});
		expect(ler('x', m.raiz).at(-1)).toMatchObject({
			tipo: 'item_publicado',
			tipoItem: 'revisao',
			por: {tipo: 'agente', sessao: {id: 'sessao-pi-1', papel: 'revisor', modelo: {provedor: 'anthropic', id: 'claude-opus-5-5'}, origem: 'terminal', render: {seq: 10, hash: artefatoDe(m.raiz, 'out/x.mp4').hash}}},
		});
		expect(m.pi.entradas).toEqual([]);
	});

	it('sem o render no ambiente, o revisor não registra veredito', async () => {
		const m = montarPapel(AMBIENTE_DO_REVISOR);
		await m.pi.dispara('session_start', {reason: 'startup'}, m.ctx);
		await expect(executar(m, 'revisao_registrar', {veredito: 'entregar', achados: []})).rejects.toThrow(/não está presa a um render/);
	});

	it('o mesmo pedido, numa sessão sem papel, é recusado pelo core: revisao_registrar é só do revisor', async () => {
		const m = montar({passos: [...ATE_A_PROVA]});
		await abrir(m);
		await expect(m.pi.ferramentas.get('revisao_registrar')!.execute('t1', {veredito: 'entregar', achados: []}, undefined, undefined, m.ctx)).rejects.toThrow(/só da sessão com o papel "revisor"/);
	});

	it('só passam as ferramentas da lista do papel: escrever, editar, bash e as outras do harness são barrados, com veto', async () => {
		const m = montarPapel();
		for (const [tool, input] of [
			['write', {path: 'src/videos/x/Video.tsx', content: 'x'}],
			['edit', {path: 'src/videos/x/tratamento.md'}],
			['bash', {command: 'ls'}],
			['video_estado', {}],
			['render', {alcance: 'prova'}],
			['portao_pedir', {fase: 'prova', resumo: 'x'}],
		] as const) {
			expect(await chamar(m, tool, input), tool).toEqual({block: true, reason: expect.stringMatching(new RegExp(`${tool} não é uma ferramenta do papel "revisor"`))});
		}
		const vetos = ler('x', m.raiz).filter((e) => e.tipo === 'veto');
		expect(vetos).toHaveLength(6);
		expect(vetos[0]).toMatchObject({camada: 'extensao_pi', sessao: 'sessao-pi-1', por: {sessao: {papel: 'revisor'}}});
	});

	it('o que o papel tem passa: ler o vídeo e a folha, chamar folha e revisao_registrar', async () => {
		const m = montarPapel();
		expect(await chamar(m, 'read', {path: 'src/videos/x/tratamento.md'})).toBeUndefined();
		expect(await chamar(m, 'read', {path: 'out/folha-x.jpg'})).toBeUndefined();
		expect(await chamar(m, 'grep', {pattern: 'x', path: 'docs'})).toBeUndefined();
		expect(await chamar(m, 'folha', {marcos: []})).toBeUndefined();
		expect(await chamar(m, 'revisao_registrar', {})).toBeUndefined();
	});

	it('contexto limpo: não lê o histórico, o andamento nem o README do vídeo', async () => {
		const m = montarPapel();
		for (const arquivo of ['historico.jsonl', 'ANDAMENTO.md', 'README.md']) {
			expect(await chamar(m, 'read', {path: `src/videos/x/${arquivo}`}), arquivo).toEqual({block: true, reason: expect.stringMatching(/contexto limpo/)});
		}
	});

	it('as instruções e o contexto vão na linha de comando: a extensão não injeta o preâmbulo de quem constrói nem faz auditoria', async () => {
		const m = montarPapel();
		expect(await m.pi.dispara('before_agent_start', {systemPrompt: 'BASE'}, m.ctx)).toBeUndefined();
		await m.pi.dispara('agent_end', {messages: []}, m.ctx);
		expect(ler('x', m.raiz).some((e) => e.tipo === 'veto')).toBe(false);
	});

	it('/revisar não existe numa sessão de papel; /video sessao diz vídeo, papel e modelo', async () => {
		const m = montarPapel();
		expect([...m.pi.comandos.keys()].sort()).toEqual(['aprovar', 'video']);
		await m.pi.comandos.get('video')!.handler('sessao', m.ctx);
		expect(m.avisos.at(-1)?.mensagem).toBe('Sessão sessao-pi-1: vídeo x, papel revisor, modelo anthropic/claude-opus-5-5.');
	});

	it('/video ferramentas mostra as ferramentas ativas do pi', async () => {
		const m = montarPapel();
		m.pi.ativas.push('read', 'folha', 'revisao_registrar');
		await m.pi.comandos.get('video')!.handler('ferramentas', m.ctx);
		expect(m.avisos.at(-1)?.mensagem).toContain('Ativas nesta sessão: read, folha, revisao_registrar.');
	});

	it('um papel que não existe, ou sem vídeo, derruba a carga da extensão em vez de seguir como chat comum', () => {
		expect(() => montarPapel({HARNESS_PAPEL: 'diretor', HARNESS_SLUG: 'x'})).toThrow(/Não há o papel "diretor".*revisor/);
		expect(() => montarPapel({HARNESS_PAPEL: 'revisor'})).toThrow(/HARNESS_PAPEL=revisor sem HARNESS_SLUG/);
	});

	it('sem HARNESS_PAPEL, a sessão é a de quem constrói: sem papel no autor, com /revisar', async () => {
		const m = montarPapel({});
		expect([...m.pi.comandos.keys()].sort()).toEqual(['aprovar', 'revisar', 'video']);
		await m.pi.comandos.get('video')!.handler('sessao', m.ctx);
		expect(m.avisos.at(-1)?.mensagem).toContain('papel (nenhum)');
	});
});

describe('/revisar', () => {
	/** O pi do revisor, de mentira: registra a revisão pelo core como a sessão de papel faria. */
	const revisorQueRegistra: Executor = async (_c, _a, {cwd, env, aoEscrever}) => {
		aoEscrever?.(JSON.stringify({type: 'tool_execution_start', toolName: 'folha', args: {}}));
		const deps: Deps = {raiz: cwd, executar: executorFalso(), fetch: (async () => new Response('')) as typeof fetch, arquivoDaChave: join(cwd, 'chave.key')};
		const render = renderDoAmbiente(env ?? {});
		const autor: Autor = {tipo: 'agente', sessao: {...(revisor as Extract<Autor, {tipo: 'agente'}>).sessao, ...(render && {render})}};
		const r = await usarFerramenta('revisao_registrar', {veredito: 'refazer', achados: [{quadro: 126, texto: 'texto cortado', gravidade: 'alta'}]}, {slug: env!.HARNESS_SLUG!, autor, deps});
		if (!r.ok) throw new Error(r.motivo);
		return {codigo: 0, stdout: '', stderr: ''};
	};

	function comRender(executar: Executor) {
		const raiz = raizComRender();
		const deps: Deps = {raiz, executar, fetch: (async () => new Response('')) as typeof fetch, arquivoDaChave: join(raiz, 'chave.key')};
		const pi = piFalso();
		instalar(pi.api, deps, () => [], {});
		return {raiz, pi, ...contexto(pi, raiz)};
	}

	it('roda a revisão, mostra o progresso na barra de status, avisa o resultado e manda o agente buscar os achados', async () => {
		const m = comRender(revisorQueRegistra);
		await m.pi.comandos.get('video')!.handler('continuar x', m.ctx);
		await m.pi.comandos.get('revisar')!.handler('', m.ctx);
		expect(m.estados).toEqual(['[revisor] folha {}', undefined]);
		expect(m.avisos.at(-1)).toMatchObject({tipo: 'info', mensagem: expect.stringMatching(/Revisão \d+ do render 10: refazer, 1 achado/)});
		expect(m.pi.enviadas).toEqual([expect.stringMatching(/Chame video_estado para receber os achados/)]);
		// quem pediu foi o humano: os comentários seguem para a sessão que publicou o render (s1), ainda não lidos
		expect(ler('x', m.raiz).filter((e) => e.tipo === 'comentario_entregue')).toEqual([]);
		expect(ler('x', m.raiz).filter((e) => e.tipo === 'comentario')).toHaveLength(1);
	});

	it('o modelo digitado vai para o pi; sem vídeo na sessão, só avisa', async () => {
		const chamadas: string[][] = [];
		const m = comRender(async (c, a, o) => (chamadas.push(a), revisorQueRegistra(c, a, o)));
		await m.pi.comandos.get('revisar')!.handler('', m.ctx);
		expect(m.avisos.at(-1)?.mensagem).toMatch(/Nenhum vídeo nesta sessão/);
		expect(chamadas).toEqual([]);
		await m.pi.comandos.get('video')!.handler('continuar x', m.ctx);
		await m.pi.comandos.get('revisar')!.handler('openai/gpt-5', m.ctx);
		expect(chamadas[0]![chamadas[0]!.indexOf('--model') + 1]).toBe('openai/gpt-5');
	});

	it('uma falha da revisão chega como erro e não manda nada ao agente', async () => {
		const m = comRender(async () => ({codigo: 1, stdout: '', stderr: 'sem credencial'}));
		await m.pi.comandos.get('video')!.handler('continuar x', m.ctx);
		await m.pi.comandos.get('revisar')!.handler('', m.ctx);
		expect(m.avisos.at(-1)).toMatchObject({tipo: 'error', mensagem: expect.stringMatching(/saiu com código 1.*sem credencial/s)});
		expect(m.pi.enviadas).toEqual([]);
		expect(m.estados.at(-1)).toBeUndefined();
	});
});
