import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import type {Executor} from './acoes';
import {artefatoDe} from './artefatos';
import type {Autor} from './esquemas';
import {alcanceDaFase, pendentesDa, textoDoComentario, type Estado} from './estado';
import {ehLegado} from './estado';
import {RODADAS_DE_REVISAO, usarFerramenta, type Resultado} from './ferramentas';
import {agente, ATE_A_PROVA, ATE_O_COMPLETO, escrever, executorFalso, gravarHistorico, humano, limparRaizes, raizDeTeste, revisor, type Passo} from './fixtures';
import {carregar, ler, RAIZ_PADRAO} from './historico';
import {agenteDoTerminal} from './autores';
import {renderDoAmbiente} from './papel';

afterEach(limparRaizes);

/** O revisor como `rodarPapel` o abre: preso ao render vigente (seq e hash). */
const revisorDe = (m: {estado(): Estado}): Autor => {
	const e = m.estado();
	const r = e.renders[alcanceDaFase(e)]!;
	return {tipo: 'agente', sessao: {...(revisor as Extract<Autor, {tipo: 'agente'}>).sessao, render: {seq: r.seq, hash: r.artefato.hash}}};
};
const outroPapel: Autor = {tipo: 'agente', sessao: {...(revisor as Extract<Autor, {tipo: 'agente'}>).sessao, id: 'dir-1', papel: 'diretor'}};
const ARQUIVO_DO_REVISOR = readFileSync(join(RAIZ_PADRAO, 'harness', 'papeis', 'revisor.md'), 'utf8');

type Achado = {quadro?: number; em?: number; marco?: string; texto: string; gravidade: 'alta' | 'media' | 'baixa' | 'nao_verificavel'};

/** Uma raiz com o vídeo x, o papel revisor de verdade e um executor que quem chama define. Nada aqui chama o pi nem um modelo. */
function mundo(passos: Passo[], executar: Executor = executorFalso(), arquivos: Record<string, string> = {}) {
	const raiz = raizDeTeste('x', {'harness/papeis/revisor.md': ARQUIVO_DO_REVISOR, 'src/videos/x/tratamento.md': '# t', ...arquivos});
	gravarHistorico(raiz, 'x', passos);
	const deps = {raiz, executar, fetch: (async () => new Response('')) as typeof fetch, arquivoDaChave: join(raiz, 'chave.key')};
	const usar = (nome: string, entrada: unknown = {}, autor: Autor = agente, progresso?: (t: string) => void): Promise<Resultado> =>
		usarFerramenta(nome, entrada, {slug: 'x', autor, deps, progresso});
	const estado = (): Estado => {
		const e = carregar('x', raiz);
		if (ehLegado(e)) throw new Error('legado');
		return e;
	};
	return {raiz, deps, usar, estado, eventos: () => ler('x', raiz)};
}

const ok = (r: Resultado) => {
	if (!r.ok) throw new Error(`esperava ok, veio: ${r.motivo}`);
	return r;
};
const recusa = (r: Resultado) => {
	if (r.ok) throw new Error(`esperava recusa, veio: ${r.texto}`);
	return r;
};

/** Escreve o arquivo do render conforme o script chamado: o que o `bun run render` e o `bun run narrar` fariam. */
const renderFalso = () =>
	executorFalso((c, cwd) => {
		if (c.args[1] === 'render') escrever(cwd, 'out/x.mp4', 'mp4 sem voz');
		if (c.args[1] === 'narrar') escrever(cwd, 'out/x-narrado.mp4', 'mp4 narrado');
	});

/** A prova com um render feito pelo agente `s1` (seq 10) e o item dele no feed. */
async function naProvaComRender() {
	const m = mundo(ATE_A_PROVA, renderFalso());
	ok(await m.usar('render', {alcance: 'prova'}));
	return m;
}

/** A fase completo com o render narrado feito pelo agente `s1`. */
async function noCompletoComRender() {
	const m = mundo(ATE_O_COMPLETO, renderFalso());
	ok(await m.usar('render', {alcance: 'completo'}));
	return m;
}

const achadoAlto: Achado = {quadro: 126, marco: 'gancho', texto: 'texto cortado na borda direita', gravidade: 'alta'};
const achadoBaixo: Achado = {em: 12.5, texto: 'o hold final podia respirar mais', gravidade: 'baixa'};

describe('render: cada render é um item do feed', () => {
	it('prova e completo publicam um item, da sessão que renderizou, com id derivado do seq do render', async () => {
		const m = await noCompletoComRender();
		const [feito, item] = m.eventos().slice(-2);
		expect(feito).toMatchObject({tipo: 'render_feito', alcance: 'completo'});
		expect(item).toMatchObject({tipo: 'item_publicado', item: `render-${feito!.seq}`, tipoItem: 'render', sessao: 's1', artefatos: [artefatoDe(m.raiz, 'out/x-narrado.mp4')]});
		expect(m.estado().itens[`render-${feito!.seq}`]).toBeDefined();
	});

	it('item_publicar não aceita o item revisao: ele só nasce de revisao_registrar', async () => {
		const m = await naProvaComRender();
		const r = await m.usar('item_publicar', {tipoItem: 'revisao', titulo: 'revisei', artefatos: ['out/x.mp4']});
		expect(r).toMatchObject({ok: false, recusada: false, motivo: expect.stringMatching(/só nasce de revisao_registrar/)});
	});
});

describe('revisao_registrar só existe para o papel revisor', () => {
	const entrada = {veredito: 'refazer', achados: [achadoAlto]};

	it.each([
		['um agente sem papel (quem construiu)', agente, /Esta sessão não tem papel.*revisao_pedir/s],
		['um humano', humano, /só da sessão com o papel "revisor"/],
		['uma sessão com outro papel', outroPapel, /Esta sessão é "diretor"/],
	] as [string, Autor, RegExp][])('recusa %s, e nada entra no histórico além do veto do agente', async (_nome, autor, motivo) => {
		const m = await naProvaComRender();
		const antes = m.eventos().length;
		const r = recusa(await m.usar('revisao_registrar', entrada, autor));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(motivo)});
		const novos = m.eventos().slice(antes);
		expect(novos.map((e) => e.tipo)).toEqual(autor.tipo === 'agente' ? ['veto'] : []);
		expect(m.estado().renders.prova?.revisao).toBeUndefined();
		expect(m.estado().comentarios).toEqual([]);
	});

	it('o revisor registra; revisao_pedir, ao contrário, não existe numa sessão com papel', async () => {
		const m = await naProvaComRender();
		recusa(await m.usar('revisao_pedir', {}, revisor));
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'veto', ferramenta: 'revisao_pedir', motivo: expect.stringMatching(/um papel não chama outro/)});
		ok(await m.usar('revisao_registrar', entrada, revisorDe(m)));
	});
});

describe('os achados viram comentários no item do render e chegam a quem o publicou', () => {
	it('um item revisao e um comentário por achado, no item do render', async () => {
		const m = await naProvaComRender();
		const render = m.estado().renders.prova!;
		const preso = revisorDe(m);
		const r = ok(await m.usar('revisao_registrar', {veredito: 'refazer', achados: [achadoAlto, achadoBaixo]}, preso));
		expect(r.texto).toMatch(/Revisão do render \d+: refazer, 2 achados/);

		const eventos = m.eventos();
		const comentarios = eventos.filter((e) => e.tipo === 'comentario');
		expect(comentarios).toEqual([
			expect.objectContaining({item: `prova-${render.seq}`, texto: 'texto cortado na borda direita', revisao: {gravidade: 'alta', quadro: 126, marco: 'gancho'}, por: preso}),
			expect.objectContaining({item: `prova-${render.seq}`, texto: 'o hold final podia respirar mais', revisao: {gravidade: 'baixa', em: 12.5}}),
		]);
		expect(eventos.at(-1)).toMatchObject({
			tipo: 'item_publicado',
			item: `revisao-${render.seq}`,
			tipoItem: 'revisao',
			sessao: 'rev-1',
			artefatos: [render.artefato],
			revisao: {render: render.seq, veredito: 'refazer'},
			por: preso, // o autor guarda o render que a sessão julgou
		});
		expect(m.estado().renders.prova?.revisao).toEqual({seq: eventos.at(-1)!.seq, item: `revisao-${render.seq}`, veredito: 'refazer'});
	});

	it('pendentesDa entrega os comentários à sessão que publicou o render, e só a ela', async () => {
		const m = await naProvaComRender();
		ok(await m.usar('revisao_registrar', {veredito: 'refazer', achados: [achadoAlto, achadoBaixo]}, revisorDe(m)));
		const e = m.estado();
		expect(pendentesDa(e, 's1').map((c) => c.texto)).toEqual([expect.stringContaining('texto cortado'), expect.stringContaining('hold final')]);
		expect(pendentesDa(e, 'rev-1')).toEqual([]);
		expect(pendentesDa(e, 'outra')).toEqual([]);
	});

	it('a gravidade e o lugar ficam em campos do comentário, não num prefixo do texto', async () => {
		const m = await naProvaComRender();
		ok(await m.usar('revisao_registrar', {veredito: 'refazer', achados: [achadoAlto, achadoBaixo]}, revisorDe(m)));
		const abertos = m.estado().comentarios;
		expect(abertos.map((c) => c.revisao)).toEqual([{gravidade: 'alta', quadro: 126, marco: 'gancho'}, {gravidade: 'baixa', em: 12.5}]);
		expect(abertos.every((c) => !c.texto.startsWith('['))).toBe(true);
		expect(textoDoComentario(abertos[1]!)).toBe('[revisão · baixa · em 12,5 s] o hold final podia respirar mais');
		expect(textoDoComentario({texto: 'de gente'})).toBe('de gente');
	});

	it('video_estado da sessão que construiu os mostra e os marca como lidos', async () => {
		const m = await naProvaComRender();
		ok(await m.usar('revisao_registrar', {veredito: 'refazer', achados: [achadoAlto]}, revisorDe(m)));
		const r = ok(await m.usar('video_estado'));
		expect(r.texto).toMatch(/Comentários que você ainda não tinha lido.*\[revisão · alta · quadro 126, marco gancho\] texto cortado/s);
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'comentario_entregue', sessao: 's1'});
		expect(pendentesDa(m.estado(), 's1')).toEqual([]);
		const de = ok(await m.usar('video_estado'));
		expect(de.texto).not.toContain('ainda não tinha lido');
	});

	it('o veredito entregar, sem achados, é uma revisão válida', async () => {
		const m = await naProvaComRender();
		ok(await m.usar('revisao_registrar', {veredito: 'entregar', achados: []}, revisorDe(m)));
		expect(m.estado().renders.prova?.revisao?.veredito).toBe('entregar');
		expect(m.estado().comentarios).toEqual([]);
	});

	it.each([
		['entregar com um achado alto', {veredito: 'entregar', achados: [achadoAlto]}, /"entregar" não cabe com um achado de gravidade alta/],
		['achado sem lugar', {veredito: 'refazer', achados: [{texto: 'parece fraco', gravidade: 'media'}]}, /Achado 1: diga onde/],
		['quadro e segundos juntos', {veredito: 'refazer', achados: [{quadro: 3, em: 0.1, texto: 'confuso', gravidade: 'baixa'}]}, /não os dois/],
		['gravidade fora da lista', {veredito: 'refazer', achados: [{quadro: 3, texto: 'confuso', gravidade: 'grave'}]}, /gravidade/],
		['veredito que não existe', {veredito: 'talvez', achados: []}, /veredito/],
	])('recusa %s e não grava nada', async (_nome, entrada, erro) => {
		const m = await naProvaComRender();
		const antes = m.eventos().length;
		expect(recusa(await m.usar('revisao_registrar', entrada, revisorDe(m))).motivo).toMatch(erro);
		expect(m.eventos().length).toBe(antes);
	});

	it('cada render recebe uma revisão só', async () => {
		const m = await naProvaComRender();
		ok(await m.usar('revisao_registrar', {veredito: 'entregar', achados: []}, revisorDe(m)));
		expect(recusa(await m.usar('revisao_registrar', {veredito: 'entregar', achados: []}, revisorDe(m))).motivo).toMatch(/já tem a revisão/);
	});

	it('sem render, não há o que revisar; render sem item (feito antes do render publicar um) pede outro render', async () => {
		const sem = mundo(ATE_A_PROVA);
		expect(recusa(await sem.usar('revisao_registrar', {veredito: 'entregar', achados: []}, revisor)).motivo).toMatch(/Ainda não há render "prova"/);
		const antigo = mundo([...ATE_A_PROVA, {tipo: 'render_feito', alcance: 'prova', artefato: {caminho: 'out/x.mp4', hash: 'abc'}, por: agente}]);
		expect(recusa(await antigo.usar('revisao_registrar', {veredito: 'entregar', achados: []}, revisor)).motivo).toMatch(/não tem item no feed/);
	});

	it('um render novo começa sem revisão, e conferir não a apaga', async () => {
		const m = await naProvaComRender();
		ok(await m.usar('revisao_registrar', {veredito: 'refazer', achados: [achadoAlto]}, revisorDe(m)));
		expect(m.estado().renders.prova?.revisao).toBeDefined();
		ok(await m.usar('render', {alcance: 'prova'}));
		expect(m.estado().renders.prova?.revisao).toBeUndefined();
		ok(await m.usar('revisao_registrar', {veredito: 'entregar', achados: []}, revisorDe(m)));
	});
});

describe('a regra do portão completo: sem revisão do render vigente, portao_pedir("completo") é recusado', () => {
	const pedir = (m: Awaited<ReturnType<typeof noCompletoComRender>>) => m.usar('portao_pedir', {fase: 'completo', resumo: 'pronto'});

	it('sem render nenhum: diz para renderizar e pedir a revisão', async () => {
		const m = mundo(ATE_O_COMPLETO, renderFalso(), {'out/x-narrado.mp4': 'mp4'});
		expect(recusa(await pedir(m as never)).motivo).toMatch(/Ainda não há render completo.*revisao_pedir/);
	});

	it('com render e sem revisão: recusado, com o veto no histórico e o caminho para a revisão', async () => {
		const m = await noCompletoComRender();
		const r = recusa(await pedir(m));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(/revisão de quem não construiu.*Chame revisao_pedir/s)});
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'veto', ferramenta: 'portao_pedir', camada: 'ferramenta'});
		expect(m.estado().portoes.completo).toBeUndefined();
	});

	it('com a revisão do render vigente: o pedido passa', async () => {
		const m = await noCompletoComRender();
		ok(await m.usar('revisao_registrar', {veredito: 'entregar', achados: [achadoBaixo]}, revisorDe(m)));
		const r = ok(await pedir(m));
		expect(r.aviso).toBeUndefined();
		expect(m.estado().portoes.completo).toMatchObject({situacao: 'pendente'});
	});

	it('um render novo desfaz a revisão: o pedido volta a ser recusado até a revisão seguinte', async () => {
		const m = await noCompletoComRender();
		ok(await m.usar('revisao_registrar', {veredito: 'refazer', achados: [achadoAlto]}, revisorDe(m)));
		ok(await m.usar('render', {alcance: 'completo'}));
		recusa(await pedir(m));
		ok(await m.usar('revisao_registrar', {veredito: 'entregar', achados: []}, revisorDe(m)));
		ok(await pedir(m));
	});

	it('um veredito refazer não fecha o portão (a aprovação é do humano), mas o pedido leva um aviso', async () => {
		const m = await noCompletoComRender();
		ok(await m.usar('revisao_registrar', {veredito: 'refazer', achados: [achadoAlto]}, revisorDe(m)));
		const r = ok(await pedir(m));
		expect(r.aviso).toMatch(/pediu para refazer/);
	});

	it('a regra é só do completo: o portão da prova segue sem revisão, e aprovar não muda', async () => {
		const m = await naProvaComRender();
		escrever(m.raiz, 'out/x.mp4', 'mp4');
		ok(await m.usar('portao_pedir', {fase: 'prova', resumo: 'a prova'}));
	});
});

describe('revisao_pedir: roda o papel como um processo à parte', () => {
	/** O que o pi do revisor faria: cada chamada de ferramenta vira uma chamada do core, com o autor do papel que veio no ambiente. */
	function revisorFalso(roteiro: (usar: (nome: string, entrada: unknown) => Promise<Resultado>) => Promise<void>, codigo = 0): Executor & {chamadas: {args: string[]; env?: Record<string, string>; cwd: string}[]} {
		const chamadas: {args: string[]; env?: Record<string, string>; cwd: string}[] = [];
		let raiz = '';
		const executor: Executor = async (_comando, args, {cwd, env, aoEscrever}) => {
			chamadas.push({args, env, cwd});
			raiz = cwd;
			aoEscrever?.(JSON.stringify({type: 'tool_execution_start', toolName: 'folha', args: {marcos: []}}));
			const render = renderDoAmbiente(env ?? {});
			const autor: Autor = {tipo: 'agente', sessao: {...(revisor as Extract<Autor, {tipo: 'agente'}>).sessao, papel: env?.HARNESS_PAPEL, ...(render && {render})}};
			const deps = {raiz, executar: executorFalso(), fetch: (async () => new Response('')) as typeof fetch, arquivoDaChave: join(raiz, 'chave.key')};
			await roteiro((nome, entrada) => usarFerramenta(nome, entrada, {slug: env!.HARNESS_SLUG!, autor, deps}));
			return {codigo, stdout: JSON.stringify({type: 'message_end', message: {role: 'assistant', content: [{type: 'text', text: 'Pronto.'}], stopReason: 'stop'}}), stderr: codigo ? 'pi quebrou' : ''};
		};
		return Object.assign(executor, {chamadas});
	}

	const registrar = (achados: Achado[], veredito = 'refazer') => revisorFalso(async (usar) => void ok(await usar('revisao_registrar', {veredito, achados})));

	async function comRevisor(executar: Executor, fase: 'prova' | 'completo' = 'prova') {
		const m = mundo(fase === 'prova' ? ATE_A_PROVA : ATE_O_COMPLETO, renderFalso());
		ok(await m.usar('render', {alcance: fase}));
		return {...m, deps: {...m.deps, executar}, usar: (nome: string, entrada: unknown = {}, autor: Autor = agente, progresso?: (t: string) => void) => usarFerramenta(nome, entrada, {slug: 'x', autor, deps: {...m.deps, executar}, progresso})};
	}

	it('chama o pi com o papel e o vídeo, mostra o progresso e devolve os achados a quem publicou o render, já lidos', async () => {
		const executar = registrar([achadoAlto, achadoBaixo]);
		const m = await comRevisor(executar);
		const progresso: string[] = [];
		const r = ok(await m.usar('revisao_pedir', {}, agente, (t) => progresso.push(t)));

		expect(executar.chamadas).toHaveLength(1);
		const render = m.estado().renders.prova!;
		expect(executar.chamadas[0]!.env).toEqual({HARNESS_SLUG: 'x', HARNESS_PAPEL: 'revisor', HARNESS_RENDER: `${render.seq}:${render.artefato.hash}`});
		expect(executar.chamadas[0]!.cwd).toBe(m.raiz);
		expect(progresso).toContain('[revisor] folha {"marcos":[]}');
		expect(r.texto).toMatch(/Revisão \d+ do render \d+: refazer, 2 achados\.\n- #\d+: \[revisão · alta · quadro 126, marco gancho\] texto cortado.*\n- #\d+: \[revisão · baixa/);
		expect(r.texto).toMatch(/responda a cada comentário com comentario_resolver/);
		// quem publicou o render já os leu: o próximo video_estado não os repete
		expect(pendentesDa(m.estado(), 's1')).toEqual([]);
		expect(m.estado().comentarios.filter((c) => c.entregue)).toHaveLength(2);
	});

	it(`depois de ${RODADAS_DE_REVISAO} rodadas com refazer, manda levar o que sobrou à pessoa no portão, em vez de renderizar e revisar de novo`, async () => {
		const executar = registrar([achadoAlto]);
		const m = mundo(ATE_O_COMPLETO, renderFalso());
		const comRevisorDe = (nome: string) => usarFerramenta(nome, {}, {slug: 'x', autor: agente, deps: {...m.deps, executar}});
		const rodadas: string[] = [];
		for (let i = 0; i < RODADAS_DE_REVISAO; i++) {
			ok(await m.usar('render', {alcance: 'completo'}));
			rodadas.push(ok(await comRevisorDe('revisao_pedir')).texto);
		}
		expect(rodadas[0]).toMatch(/Corrija o que for ✗/);
		expect(rodadas.at(-1)).toMatch(new RegExp(`rodada ${RODADAS_DE_REVISAO} de revisão do completo, o teto. Não renderize nem peça outra revisão`));
		expect(rodadas.at(-1)).toMatch(/portao_pedir/);
		// e o portão, com a revisão (refazer) do render vigente, aceita o pedido
		ok(await m.usar('portao_pedir', {fase: 'completo', resumo: 'Ficou um achado para você decidir.'}));
	});

	it('um render novo que chega enquanto o revisor julga: o veredito é recusado e nada entra no feed', async () => {
		// O revisor vê o render A; no meio, a sessão principal renderiza B (ela pode, em paralelo); o veredito sobre A não pousa em B.
		let principal: ((nome: string, entrada: unknown) => Promise<Resultado>) | undefined;
		const executar = revisorFalso(async (usar) => {
			ok(await principal!('render', {alcance: 'prova'}));
			const r = recusa(await usar('revisao_registrar', {veredito: 'entregar', achados: []}));
			expect(r.motivo).toMatch(/Você revisou o render \d+, e o vigente agora é o \d+/);
		});
		const m = await comRevisor(executar);
		principal = (nome, entrada) => usarFerramenta(nome, entrada, {slug: 'x', autor: agente, deps: {...m.deps, executar: renderFalso()}});
		const r = recusa(await m.usar('revisao_pedir'));
		expect(r.motivo).toMatch(/Um render novo \(\d+\) chegou enquanto o revisor julgava/);
		expect(m.estado().renders.prova?.revisao).toBeUndefined();
		expect(m.estado().comentarios).toEqual([]);
	});

	it('o arquivo do render mudou no disco durante a revisão (um render em andamento): o veredito é recusado', async () => {
		const m = await naProvaComRender();
		const preso = revisorDe(m);
		escrever(m.raiz, 'out/x.mp4', 'mp4 de um render que ainda não terminou');
		expect(recusa(await m.usar('revisao_registrar', {veredito: 'entregar', achados: []}, preso)).motivo).toMatch(/out\/x\.mp4 mudou desde que a revisão começou/);
		expect(m.estado().renders.prova?.revisao).toBeUndefined();
	});

	it('uma sessão de revisor que não foi aberta presa a um render não registra veredito', async () => {
		const m = await naProvaComRender();
		expect(recusa(await m.usar('revisao_registrar', {veredito: 'entregar', achados: []}, revisor)).motivo).toMatch(/não está presa a um render/);
	});

	it('o modelo pedido chega ao pi', async () => {
		const executar = registrar([]);
		const m = await comRevisor(executar);
		ok(await m.usar('revisao_pedir', {modelo: 'openai/gpt-5'}));
		expect(executar.chamadas[0]!.args[executar.chamadas[0]!.args.indexOf('--model') + 1]).toBe('openai/gpt-5');
	});

	it('de fora da sessão que construiu (a linha de comando), os achados ficam no feed para ela, ainda não lidos', async () => {
		const executar = registrar([achadoAlto]);
		const m = await comRevisor(executar);
		const r = ok(await m.usar('revisao_pedir', {}, agenteDoTerminal()));
		expect(r.texto).toMatch(/foram para a sessão que publicou o render \(s1\)/);
		expect(pendentesDa(m.estado(), 's1')).toHaveLength(1);
	});

	it('no completo, a revisão que ela registra abre o portão', async () => {
		const m = await comRevisor(registrar([achadoBaixo], 'entregar'), 'completo');
		recusa(await m.usar('portao_pedir', {fase: 'completo', resumo: 'pronto'}));
		ok(await m.usar('revisao_pedir', {}));
		ok(await m.usar('portao_pedir', {fase: 'completo', resumo: 'pronto'}));
	});

	it('uma sessão que terminou sem registrar nada é uma falha, com o que ela disse, e o portão segue fechado', async () => {
		const m = await comRevisor(revisorFalso(async () => {}), 'completo');
		const r = await m.usar('revisao_pedir', {});
		expect(r).toMatchObject({ok: false, recusada: false, motivo: expect.stringMatching(/terminou sem registrar a revisão.*Ela disse: Pronto\./s)});
		expect(m.estado().renders.completo?.revisao).toBeUndefined();
	});

	it('um pi que sai com erro é uma falha, com a cauda do stderr, e nada é registrado', async () => {
		const m = await comRevisor(revisorFalso(async () => {}, 1));
		const antes = m.eventos().length;
		expect(recusa(await m.usar('revisao_pedir', {})).motivo).toMatch(/saiu com código 1:\npi quebrou/);
		expect(m.eventos().length).toBe(antes);
	});

	it('exige um render com item e sem revisão, e só roda nas fases prova e completo', async () => {
		const executar = registrar([]);
		const semRender = mundo(ATE_A_PROVA, executar);
		expect(recusa(await semRender.usar('revisao_pedir')).motivo).toMatch(/Ainda não há render "prova"/);
		const jaRevisado = await comRevisor(executar);
		ok(await jaRevisado.usar('revisao_pedir', {}));
		expect(recusa(await jaRevisado.usar('revisao_pedir', {})).motivo).toMatch(/já tem a revisão.*render\('prova'\) de novo/);
		expect(executar.chamadas).toHaveLength(1);
		const cedo = mundo([...ATE_A_PROVA.slice(0, 4)], executar);
		expect(recusa(await cedo.usar('revisao_pedir')).motivo).toMatch(/só existe nas fases prova, completo/);
	});
});
