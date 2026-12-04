import {mkdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {artefatoDe} from '../core/artefatos';
import {ehLegado} from '../core/estado';
import {FERRAMENTAS, type Deps} from '../core/ferramentas';
import type {Executor} from '../core/acoes';
import {usarFerramenta} from '../core/ferramentas';
import {agente, ATE_A_PROVA, ATE_O_TRATAMENTO, escrever, executorFalso, gravarHistorico, limparRaizes, raizDeTeste, revisor} from '../core/fixtures';
import {carregar, ler, RAIZ_PADRAO} from '../core/historico';
import {principal, type Io} from './index';
import {renderDoAmbiente} from '../core/papel';
import type {Autor} from '../core/esquemas';

afterEach(limparRaizes);

function terminal(respostas: boolean[] = []) {
	const saida = {out: [] as string[], err: [] as string[], perguntas: [] as string[]};
	const io: Io = {
		out: (t) => saida.out.push(t),
		err: (t) => saida.err.push(t),
		async confirmar(p) {
			saida.perguntas.push(p);
			return respostas.shift() ?? false;
		},
	};
	return {io, saida};
}

function preparar() {
	const raiz = raizDeTeste('x', {'src/videos/x/tratamento.md': '# tratamento'});
	gravarHistorico(raiz, 'x', ATE_O_TRATAMENTO);
	const deps: Deps = {raiz, executar: executorFalso(), fetch: (async () => new Response('')) as typeof fetch, arquivoDaChave: join(raiz, 'chave.key')};
	return {raiz, deps};
}

describe('ajuda e uso', () => {
	it('sem comando, mostra a ajuda com as ferramentas e sai com 0', async () => {
		const {io, saida} = terminal();
		expect(await principal([], io, preparar().deps)).toBe(0);
		for (const f of FERRAMENTAS) expect(saida.out[0]).toContain(f.nome);
		expect(saida.out[0]).toContain('aprovar <slug> <pedido>');
	});

	it('comando sem slug, comando desconhecido e JSON ruim saem com 2', async () => {
		const {deps} = preparar();
		const a = terminal();
		expect(await principal(['estado'], a.io, deps)).toBe(2);
		expect(a.saida.err[0]).toContain('Falta o slug');
		const b = terminal();
		expect(await principal(['inventada', 'x', '{}'], b.io, deps)).toBe(2);
		expect(b.saida.err[0]).toContain('Comando desconhecido: inventada');
		const c = terminal();
		expect(await principal(['decisao_registrar', 'x', '{texto'], c.io, deps)).toBe(2);
		expect(c.saida.err[0]).toContain('não é JSON');
	});
});

describe('listar e estado', () => {
	it('listar mostra a fase e quem espera você', async () => {
		const {raiz, deps} = preparar();
		mkdirSync(join(raiz, 'src/videos/antigo'));
		const {io, saida} = terminal();
		expect(await principal(['listar'], io, deps)).toBe(0);
		expect(saida.out[0]).toBe('antigo  legado (só leitura)\nx  tratamento  gasto 0');
	});

	it('estado mostra o contexto da fase e o andamento; --json devolve os dados', async () => {
		const {deps} = preparar();
		const a = terminal();
		expect(await principal(['estado', 'x'], a.io, deps)).toBe(0);
		expect(a.saida.out[0]).toContain('# Vídeo x: fase "tratamento"');
		expect(a.saida.out[0]).toContain('# Validação · andamento');
		const b = terminal();
		await principal(['estado', 'x', '--json'], b.io, deps);
		expect(JSON.parse(b.saida.out[0]!)).toMatchObject({estado: {slug: 'x', fase: 'tratamento'}, pendentes: []});
	});

	it('estado de um vídeo legado não é erro: é só leitura', async () => {
		const {raiz, deps} = preparar();
		mkdirSync(join(raiz, 'src/videos/antigo'));
		const {io, saida} = terminal();
		expect(await principal(['estado', 'antigo'], io, deps)).toBe(0);
		expect(saida.out[0]).toContain('legado');
	});
});

describe('chamar uma ferramenta', () => {
	it('uma ferramenta liberada devolve o texto com 0, e grava como agente da sessão "cli"', async () => {
		const {raiz, deps} = preparar();
		const {io, saida} = terminal();
		expect(await principal(['decisao_registrar', 'x', '{"texto":"fundo claro"}'], io, deps)).toBe(0);
		expect(saida.out[0]).toContain('Decisão 5 registrada');
		expect(ler('x', raiz).at(-1)).toMatchObject({tipo: 'decisao', por: {tipo: 'agente', sessao: {id: 'cli', origem: 'terminal'}}});
	});

	it('uma ferramenta que o portão não libera é recusada com 1, dizendo o que fazer, e deixa o veto', async () => {
		const {raiz, deps} = preparar();
		const {io, saida} = terminal();
		expect(await principal(['render', 'x', '{"alcance":"prova"}'], io, deps)).toBe(1);
		expect(saida.err[0]).toMatch(/^Recusado: render só existe nas fases prova, completo.*portao_pedir\('tratamento'\)/);
		expect(ler('x', raiz).at(-1)).toMatchObject({tipo: 'veto', sessao: 'cli', ferramenta: 'render'});
	});

	it('--json imprime o resultado inteiro, inclusive a recusa', async () => {
		const {deps} = preparar();
		const a = terminal();
		await principal(['decisao_registrar', 'x', '{"texto":"y"}', '--json'], a.io, deps);
		expect(JSON.parse(a.saida.out[0]!)).toMatchObject({ok: true, dados: {seq: 5}});
		const b = terminal();
		await principal(['render', 'x', '{"alcance":"prova"}', '--json'], b.io, deps);
		expect(JSON.parse(b.saida.err[0]!)).toMatchObject({ok: false, recusada: true});
	});

	it('video_criar usa o slug da linha de comando', async () => {
		const {deps} = preparar();
		const executar = executorFalso();
		const {io} = terminal();
		await principal(['video_criar', 'novo-video', '{"marca":"agrotrace","titulo":"Teste"}'], io, {...deps, executar});
		expect(executar.chamadas[0]!.args).toEqual(['run', 'novo', 'novo-video', '--marca', 'agrotrace', '--titulo', 'Teste']);
	});
});

describe('liberar', () => {
	const reservada = () => {
		const {raiz, deps} = preparar();
		gravarHistorico(raiz, 'x', [{tipo: 'geracao_reservada', chave: 'k1', arquivo: 'public/x/voz/raw/01-a.wav', custo: {servico: 'gemini', dolares: 0.01}, por: agente}]);
		return {raiz, deps};
	};

	it('pergunta (avisando que pode cobrar de novo) e, com o "sim", libera a tomada incerta como humano', async () => {
		const {raiz, deps} = reservada();
		const nao = terminal([false]);
		expect(await principal(['liberar', 'x', 'k1'], nao.io, deps)).toBe(1);
		expect(nao.saida.perguntas[0]).toMatch(/01-a\.wav.*pode já ter cobrado/s);
		const sim = terminal([true]);
		expect(await principal(['liberar', 'x', 'k1'], sim.io, deps)).toBe(0);
		expect(ler('x', raiz).at(-1)).toMatchObject({tipo: 'geracao_liberada', chave: 'k1', por: {tipo: 'humano'}});
		const e = carregar('x', raiz);
		expect(ehLegado(e) ? null : e.reservas).toEqual({});
	});

	it('uma chave que não está incerta é recusada e diz quais estão', async () => {
		const {deps} = reservada();
		const t = terminal();
		expect(await principal(['liberar', 'x', 'outra', '--sim'], t.io, deps)).toBe(1);
		expect(t.saida.err[0]).toMatch(/não está incerta.*Incertas: k1/);
	});
});

describe('aprovar', () => {
	function comPedido() {
		const {raiz, deps} = preparar();
		gravarHistorico(raiz, 'x', [{tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato: artefatoDe(raiz, 'src/videos/x/tratamento.md'), por: agente}]);
		return {raiz, deps};
	}

	it('pergunta, e sem o "sim" nada é aprovado', async () => {
		const {raiz, deps} = comPedido();
		const {io, saida} = terminal([false]);
		expect(await principal(['aprovar', 'x', '5'], io, deps)).toBe(1);
		expect(saida.perguntas[0]).toMatch(/Aprovar o portão "tratamento" de x\?\n  o tratamento\n  src\/videos\/x\/tratamento.md \(/);
		expect(ler('x', raiz).some((e) => e.tipo === 'portao_aprovado')).toBe(false);
	});

	it('com o "sim", anexa portao_aprovado como humano e a fase anda', async () => {
		const {raiz, deps} = comPedido();
		const {io, saida} = terminal([true]);
		expect(await principal(['aprovar', 'x', '5'], io, deps)).toBe(0);
		expect(saida.out[0]).toContain('Pedido 5 aprovado');
		expect(ler('x', raiz).at(-1)).toMatchObject({tipo: 'portao_aprovado', pedido: 5, por: {tipo: 'humano'}});
		const e = carregar('x', raiz);
		expect(ehLegado(e) ? '' : e.fase).toBe('telas');
	});

	it('--sim dispensa a pergunta', async () => {
		const {deps} = comPedido();
		const {io, saida} = terminal();
		expect(await principal(['aprovar', 'x', '5', '--sim'], io, deps)).toBe(0);
		expect(saida.perguntas).toEqual([]);
	});

	it('pedido que não existe ou número que não é número', async () => {
		const {deps} = comPedido();
		const a = terminal();
		expect(await principal(['aprovar', 'x', '99', '--sim'], a.io, deps)).toBe(1);
		expect(a.saida.err[0]).toMatch(/Não há pedido pendente 99.*Pendentes: 5/);
		const b = terminal();
		expect(await principal(['aprovar', 'x', 'abc'], b.io, deps)).toBe(2);
	});

	it('o arquivo que mudou depois do pedido não se aprova', async () => {
		const {raiz, deps} = comPedido();
		escrever(raiz, 'src/videos/x/tratamento.md', '# outro');
		const {io, saida} = terminal();
		expect(await principal(['aprovar', 'x', '5', '--sim'], io, deps)).toBe(1);
		expect(saida.err[0]).toMatch(/mudou desde o pedido 5/);
	});
});

describe('revisar', () => {
	const registrarRevisao: Executor = async (_c, _a, {cwd, env}) => {
		const deps: Deps = {raiz: cwd, executar: executorFalso(), fetch: (async () => new Response('')) as typeof fetch, arquivoDaChave: join(cwd, 'chave.key')};
		const render = renderDoAmbiente(env ?? {});
		const autor: Autor = {tipo: 'agente', sessao: {...(revisor as Extract<Autor, {tipo: 'agente'}>).sessao, ...(render && {render})}};
		await usarFerramenta('revisao_registrar', {veredito: 'refazer', achados: [{quadro: 126, texto: 'texto cortado', gravidade: 'alta'}]}, {slug: env!.HARNESS_SLUG!, autor, deps});
		return {codigo: 0, stdout: '', stderr: ''};
	};

	function naProvaComRender(executar: Executor) {
		const raiz = raizDeTeste('x', {
			'src/videos/x/tratamento.md': '# t',
			'harness/papeis/revisor.md': readFileSync(join(RAIZ_PADRAO, 'harness', 'papeis', 'revisor.md'), 'utf8'),
			'out/x.mp4': 'mp4',
		});
		gravarHistorico(raiz, 'x', [
			...ATE_A_PROVA,
			{tipo: 'render_feito', alcance: 'prova', artefato: artefatoDe(raiz, 'out/x.mp4'), por: agente},
			{tipo: 'item_publicado', item: 'prova-10', tipoItem: 'prova', titulo: 'Render', artefatos: [], sessao: 's1', por: agente},
		]);
		const deps: Deps = {raiz, executar, fetch: (async () => new Response('')) as typeof fetch, arquivoDaChave: join(raiz, 'chave.key')};
		return {raiz, deps};
	}

	it('pede a revisão, com o modelo dito, e deixa os achados no feed para a sessão que publicou o render', async () => {
		const chamadas: string[][] = [];
		const {raiz, deps} = naProvaComRender(async (c, a, o) => (chamadas.push(a), registrarRevisao(c, a, o)));
		const {io, saida} = terminal();
		expect(await principal(['revisar', 'x', '--modelo', 'openai/gpt-5'], io, deps)).toBe(0);
		expect(saida.out[0]).toMatch(/Revisão \d+ do render 10: refazer, 1 achado.*foram para a sessão que publicou o render \(s1\)/s);
		expect(chamadas[0]![chamadas[0]!.indexOf('--model') + 1]).toBe('openai/gpt-5');
		expect(ler('x', raiz).filter((e) => e.tipo === 'comentario')).toHaveLength(1);
	});

	it('render sem item no feed: falha e sai com 1; --modelo sem valor sai com 2', async () => {
		const {deps} = naProvaComRender(executorFalso());
		gravarHistorico(deps.raiz, 'x', [{tipo: 'render_feito', alcance: 'prova', artefato: {caminho: 'out/x.mp4', hash: 'z'}, por: agente}]); // um render sem item
		const a = terminal();
		expect(await principal(['revisar', 'x'], a.io, deps)).toBe(1);
		expect(a.saida.err[0]).toMatch(/Falhou: .*não tem item no feed/);
		const b = terminal();
		expect(await principal(['revisar', 'x', '--modelo'], b.io, deps)).toBe(2);
		expect(b.saida.err[0]).toMatch(/Falta o modelo/);
	});

	it('a ajuda lista o comando', async () => {
		const {io, saida} = terminal();
		await principal([], io, preparar().deps);
		expect(saida.out[0]).toContain('revisar <slug> [--modelo p/id]');
	});
});
