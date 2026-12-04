// O comentário preso num ponto do quadro ganha o JSX que o desenhou (`elemento_no_ponto`) antes de ser gravado; sem resposta em
// `esperaDoElementoMs`, ou com erro, é gravado sem o elemento.
import {afterEach, describe, expect, it} from 'vitest';
import {ler, type Evento} from '../../../core';
import {agente, ATE_O_TRATAMENTO, gravarHistorico, humano, limparRaizes, raizDeTeste, type Passo} from '../../../core/fixtures';
import {resolverPonto, type PontoResolvido, type ProvedorDeQuadros} from '../../../dom/ponto';
import {criarAdaptadorFalso} from './adaptador-falso';
import {pastasDeTeste} from './apoio-de-teste';
import type {Ponte} from './contrato';
import {criarPonteReal} from './ponte-real';

const abertas: Ponte[] = [];
afterEach(async () => {
	await Promise.all(abertas.splice(0).map((p) => p.fechar()));
	limparRaizes();
});

const ITENS: Passo[] = [
	...ATE_O_TRATAMENTO,
	{tipo: 'item_publicado', item: 'prova-5', tipoItem: 'prova', titulo: 'a prova', artefatos: [], sessao: 's1', por: agente},
	{tipo: 'item_publicado', item: 'tela-6', tipoItem: 'tela', titulo: 'a tela', artefatos: [], sessao: 's1', por: agente},
];
const ALVO = {quadro: 126, x: 0.5, y: 0.25, marco: 'painel'};
const ponto = (): PontoResolvido => resolverPonto({tag: 'div', desenho: null, vazio: false, cadeia: [{src: 'src/videos/x/Video.tsx:142:7', componente: 'CardValidacao'}]}, 'x', {x: 960, y: 270});

function mundo(elementoNoPonto: ProvedorDeQuadros['elementoNoPonto'], esperaDoElementoMs = 2000) {
	const raiz = raizDeTeste('x');
	gravarHistorico(raiz, 'x', ITENS);
	const chamadas: unknown[][] = [];
	const quadros: ProvedorDeQuadros = {
		elementoNoPonto: (...a) => (chamadas.push(a), elementoNoPonto(...a)),
		medirMarcos: async () => {
			throw new Error('não usado');
		},
		fechar: async () => {},
	};
	const ponte = criarPonteReal({raiz, criarAdaptador: criarAdaptadorFalso(['s1']).criar, humano, quadros, esperaDoElementoMs, pastas: pastasDeTeste()});
	abertas.push(ponte);
	const comentario = () => ler('x', raiz).filter((e): e is Extract<Evento, {tipo: 'comentario'}> => e.tipo === 'comentario').at(-1);
	return {ponte, chamadas, comentario};
}

describe('comentar com o elemento do ponto', () => {
	it('grava o alvo com o elemento, passando o vídeo, o quadro e o ponto como a tela mandou', async () => {
		const m = mundo(async () => ponto());
		expect(await m.ponte.enviar({tipo: 'comentar', slug: 'x', item: 'prova-5', texto: 'corta', alvo: ALVO})).toEqual({ok: true, slug: 'x'});
		expect(m.chamadas).toEqual([['x', 126, 0.5, 0.25]]);
		expect(m.comentario()?.alvo).toEqual({...ALVO, elemento: {arquivo: 'src/videos/x/Video.tsx', linha: 142, coluna: 7, componente: 'CardValidacao'}});
	});

	it('sem resposta no tempo, grava sem o elemento (e sem esperar o navegador)', async () => {
		const m = mundo(() => new Promise(() => {}), 30);
		const t0 = Date.now();
		await m.ponte.enviar({tipo: 'comentar', slug: 'x', item: 'prova-5', texto: 'corta', alvo: ALVO});
		expect(Date.now() - t0).toBeLessThan(1000);
		expect(m.comentario()?.alvo).toEqual(ALVO);
	});

	it('um erro do navegador também grava sem o elemento', async () => {
		const m = mundo(async () => {
			throw new Error('sem chrome');
		});
		expect(await m.ponte.enviar({tipo: 'comentar', slug: 'x', item: 'prova-5', texto: 'corta', alvo: ALVO})).toEqual({ok: true, slug: 'x'});
		expect(m.comentario()?.alvo).toEqual(ALVO);
	});

	it('um ponto sem JSX do projeto grava o alvo como veio', async () => {
		const m = mundo(async () => resolverPonto({tag: 'body', desenho: null, vazio: true, cadeia: []}, 'x'));
		await m.ponte.enviar({tipo: 'comentar', slug: 'x', item: 'prova-5', texto: 'corta', alvo: ALVO});
		expect(m.comentario()?.alvo).toEqual(ALVO);
	});

	it('item que não é um quadro do vídeo (tela) e comentário sem alvo não chamam o navegador', async () => {
		const m = mundo(async () => ponto());
		await m.ponte.enviar({tipo: 'comentar', slug: 'x', item: 'tela-6', texto: 'a', alvo: ALVO});
		await m.ponte.enviar({tipo: 'comentar', slug: 'x', item: 'prova-5', texto: 'b'});
		expect(m.chamadas).toEqual([]);
	});

	it('um alvo que já traz o elemento não é refeito', async () => {
		const m = mundo(async () => ponto());
		const alvo = {...ALVO, elemento: {arquivo: 'a.tsx', linha: 1, coluna: 1, componente: 'A'}};
		await m.ponte.enviar({tipo: 'comentar', slug: 'x', item: 'prova-5', texto: 'c', alvo});
		expect(m.chamadas).toEqual([]);
		expect(m.comentario()?.alvo).toEqual(alvo);
	});

	it('quadros: false desliga, e uma raiz sem remotion.config.ts não tenta abrir o Chrome', async () => {
		const raiz = raizDeTeste('x');
		gravarHistorico(raiz, 'x', ITENS);
		const ponte = criarPonteReal({raiz, criarAdaptador: criarAdaptadorFalso(['s1']).criar, humano, quadros: false, pastas: pastasDeTeste()});
		abertas.push(ponte);
		const sem = criarPonteReal({raiz, criarAdaptador: criarAdaptadorFalso(['s1']).criar, humano, pastas: pastasDeTeste()});
		abertas.push(sem);
		for (const p of [ponte, sem]) expect(await p.enviar({tipo: 'comentar', slug: 'x', item: 'prova-5', texto: 'x', alvo: ALVO})).toEqual({ok: true, slug: 'x'});
		expect(ler('x', raiz).filter((e) => e.tipo === 'comentario' && e.alvo?.elemento)).toEqual([]);
	});
});
