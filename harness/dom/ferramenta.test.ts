// A ferramenta `elemento_no_ponto` e o que a conferência ampliada muda em `conferir` e em `video_estado`, com um provedor de quadros falso.
import {afterEach, describe, expect, it} from 'vitest';
import {artefatoDe} from '../core/artefatos';
import type {Evento} from '../core/esquemas';
import type {Estado} from '../core/estado';
import {usarFerramenta, type Resultado} from '../core/ferramentas';
import {fasesDa} from '../core/fases';
import {agente, ATE_A_PROVA, ATE_O_TRATAMENTO, escrever, executorFalso, gravarHistorico, limparRaizes, raizDeTeste} from '../core/fixtures';
import {carregar, ler} from '../core/historico';
import {resolverPonto, type PontoDaPagina, type ProvedorDeQuadros} from './ponto';

afterEach(limparRaizes);

const TRATAMENTO = 'src/videos/x/tratamento.md';

function quadrosFalso(ponto: PontoDaPagina = {tag: 'div', desenho: null, vazio: false, cadeia: [{src: 'src/videos/x/Video.tsx:142:7', componente: 'CardValidacao'}]}) {
	const chamadas: unknown[][] = [];
	const provedor: ProvedorDeQuadros = {
		async elementoNoPonto(slug, quadro, x, y) {
			chamadas.push([slug, quadro, x, y]);
			if (quadro > 9000) throw new Error('quadro fora do vídeo');
			return resolverPonto(ponto, slug, {x, y});
		},
		async medirMarcos() {
			throw new Error('não é desta ferramenta');
		},
		async fechar() {},
	};
	return {provedor, chamadas};
}

function mundo(emProva: boolean) {
	const raiz = raizDeTeste('x', {[TRATAMENTO]: 't'});
	if (emProva) {
		gravarHistorico(raiz, 'x', [
			...ATE_O_TRATAMENTO,
			{tipo: 'portao_pedido', fase: 'tratamento', resumo: 't', artefato: artefatoDe(raiz, TRATAMENTO), por: agente},
			{tipo: 'portao_aprovado', pedido: 5},
			{tipo: 'portao_pedido', fase: 'telas', resumo: 'no ar?', por: agente},
			{tipo: 'portao_aprovado', pedido: 7},
			{tipo: 'fase_concluida', fase: 'telas'},
		]);
	} else gravarHistorico(raiz, 'x', ATE_O_TRATAMENTO);
	const q = quadrosFalso();
	const executar = executorFalso();
	const deps = {raiz, executar, fetch: globalThis.fetch, arquivoDaChave: `${raiz}/chave.key`, quadros: q.provedor};
	const usar = (nome: string, entrada: unknown = {}, depsExtras = {}): Promise<Resultado> => usarFerramenta(nome, entrada, {slug: 'x', autor: agente, deps: {...deps, ...depsExtras}});
	return {raiz, usar, q, eventos: (): Evento[] => ler('x', raiz), estado: () => carregar('x', raiz) as Estado};
}

describe('elemento_no_ponto', () => {
	it('vale nas fases prova e completo, e só nelas', () => {
		expect(fasesDa('elemento_no_ponto')).toEqual(['prova', 'completo']);
	});

	it('na prova devolve o arquivo, a linha e o componente, e passa o vídeo, o quadro e o ponto ao provedor', async () => {
		const m = mundo(true);
		const r = await m.usar('elemento_no_ponto', {quadro: 126, x: 960, y: 540});
		if (!r.ok) throw new Error(r.motivo);
		expect(r.texto).toContain('No quadro 126, o ponto (960, 540) é Video.tsx:142, `<CardValidacao>` em src/videos/x/Video.tsx:142:7.');
		expect(r.dados).toMatchObject({quadro: 126, elemento: {arquivo: 'src/videos/x/Video.tsx', linha: 142, coluna: 7, componente: 'CardValidacao'}});
		expect(m.q.chamadas).toEqual([['x', 126, 960, 540]]);
	});

	it('numa fase em que não existe (tratamento) é recusada, deixa um veto e nem chama o navegador', async () => {
		const m = mundo(false);
		const r = await m.usar('elemento_no_ponto', {quadro: 126, x: 960, y: 540});
		expect(r).toMatchObject({ok: false, recusada: true});
		expect(m.q.chamadas).toEqual([]);
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'veto', ferramenta: 'elemento_no_ponto', camada: 'ferramenta'});
	});

	it('uma falha do navegador é falha comum (sem veto), com a mensagem', async () => {
		const m = mundo(true);
		const antes = m.eventos().length;
		const r = await m.usar('elemento_no_ponto', {quadro: 9999, x: 1, y: 1});
		expect(r).toMatchObject({ok: false, recusada: false, motivo: 'quadro fora do vídeo'});
		expect(m.eventos()).toHaveLength(antes);
	});

	it('valida os parâmetros: quadro inteiro e não negativo, x e y números', async () => {
		const m = mundo(true);
		expect(await m.usar('elemento_no_ponto', {quadro: -1, x: 1, y: 1})).toMatchObject({ok: false, recusada: false});
		expect(await m.usar('elemento_no_ponto', {quadro: 1.5, x: 1, y: 1})).toMatchObject({ok: false});
		expect(await m.usar('elemento_no_ponto', {quadro: 1, x: 'a', y: 1})).toMatchObject({ok: false});
		expect(m.q.chamadas).toEqual([]);
	});

	it('um ponto sem JSX do projeto diz que não achou, sem inventar elemento', async () => {
		const m = mundo(true);
		const vazio = quadrosFalso({tag: 'body', desenho: null, vazio: true, cadeia: []});
		const r = await m.usar('elemento_no_ponto', {quadro: 1, x: 5, y: 5}, {quadros: vazio.provedor});
		if (!r.ok) throw new Error(r.motivo);
		expect(r.texto).toMatch(/não há nada desenhado/);
		expect(r.dados).toMatchObject({elemento: null});
	});
});

describe('o comentário chega com o elemento', () => {
	it('video_estado mostra "Video.tsx:142, `<CardValidacao>`, quadro 126, marco painel" ao lado do comentário', async () => {
		const m = mundo(true);
		escrever(m.raiz, 'out/x.mp4', 'mp4');
		await m.usar('item_publicar', {tipoItem: 'prova', titulo: 'p', artefatos: ['out/x.mp4'], item: 'prova-1'});
		gravarHistorico(m.raiz, 'x', [
			{tipo: 'comentario', item: 'prova-1', texto: 'o card corta', alvo: {quadro: 126, x: 0.4, y: 0.4, marco: 'painel', elemento: {arquivo: 'src/videos/x/Video.tsx', linha: 142, coluna: 7, componente: 'CardValidacao'}}},
			{tipo: 'comentario', item: 'prova-1', texto: 'sem elemento', alvo: {quadro: 30, x: 0.1, y: 0.1, marco: 'abre'}},
		]);
		const r = await m.usar('video_estado');
		if (!r.ok) throw new Error(r.motivo);
		expect(r.texto).toMatch(/- #\d+ em prova-1 \[Video\.tsx:142, `<CardValidacao>`, quadro 126, marco painel\]: o card corta/);
		expect(r.texto).toMatch(/- #\d+ em prova-1 \[quadro 30, marco abre\]: sem elemento/);
	});
});

describe('conferir com a medida do DOM', () => {
	const mp4 = {arquivo: 'out/x.mp4', imagem: {largura: 1920, altura: 1080, fps: 30, quadros: 400, duracao: 13.3, quadrosDaTimeline: 400}, som: null, parados: {total: 0, segundos: 0, porcento: 0}};
	const audio = {trilha: 't', duracao: 13, duracaoDoVideo: 13, bpm: 90, beat: 20, curva: [], marcos: [], somAtrasado: [], semSom: [], achados: []};
	const doDom = {id: 'texto_cortado@3.67@Video.tsx:42:3', origem: 'conferir', tipo: 'texto_cortado', em: 3.667, quadro: 110, marco: 'meio', texto: '"Olá" fica cortado.', elemento: {arquivo: 'src/videos/x/Video.tsx', linha: 42, coluna: 3, componente: 'div'}};

	async function conferirCom(relatorio: object) {
		const m = mundo(true);
		const executar = executorFalso((c, cwd) => {
			if (c.args[1] === 'render') escrever(cwd, 'out/x.mp4', 'mp4');
			if (c.args[1] === 'conferir') return {stdout: JSON.stringify(relatorio)};
			if (c.args[1] === 'audio') return {stdout: JSON.stringify(audio)};
		});
		const usar = (n: string, e: unknown = {}) => usarFerramenta(n, e, {slug: 'x', autor: agente, deps: {raiz: m.raiz, executar, fetch: globalThis.fetch, arquivoDaChave: `${m.raiz}/k`}});
		await usar('render', {alcance: 'prova'});
		return {m, r: await usar('conferir')};
	}

	it('os achados do DOM entram no evento conferencia_feita com quadro, marco e elemento, e o texto os mostra', async () => {
		const {m, r} = await conferirCom({...mp4, achados: [], dom: {ok: true, quadros: 6, marcos: 3, ms: 900}});
		expect(r).toMatchObject({ok: true});
		const {m: m2, r: r2} = await conferirCom({...mp4, achados: [doDom], dom: {ok: true, quadros: 6, marcos: 3, ms: 900}});
		if (!r2.ok) throw new Error(r2.motivo);
		expect(r2.texto).toContain('`texto_cortado@3.67@Video.tsx:42:3` (conferir, perto de meio, quadro 110, Video.tsx:42, `<div>`)');
		expect(m2.eventos().at(-1)).toMatchObject({tipo: 'conferencia_feita', achados: [doDom]});
		expect(m2.estado().renders.prova?.conferencia?.pendentes.map((a) => a.id)).toEqual([doDom.id]);
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'conferencia_feita', achados: []});
	});

	it('se o DOM não pôde rodar, os achados do MP4 valem e o agente é avisado do motivo', async () => {
		const {r} = await conferirCom({...mp4, achados: [], dom: {ok: false, quadros: 0, marcos: 0, ms: 0, erro: 'o pacote não gerou'}});
		if (!r.ok) throw new Error(r.motivo);
		expect(r.texto).toContain('A medida no DOM (texto cortado, contraste, área segura) não rodou: o pacote não gerou.');
		expect(r.aviso).toMatch(/não rodou: o pacote não gerou/);
	});

	it('um relatório de antes da medida (sem `dom`) continua valendo', async () => {
		const {r} = await conferirCom({...mp4, achados: []});
		expect(r).toMatchObject({ok: true});
	});
});
