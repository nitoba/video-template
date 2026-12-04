import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {chaveGeracao, estimarNarracao, type GeracaoElevenlabs, type PrecoNarracao} from './custos';
import {interpretar, Narracao} from './esquemas';
import {RAIZ_PADRAO} from './historico';

const preco: PrecoNarracao = {creditosPorCaractere: 1, vozId: 'voz-1', modeloId: 'eleven_v3', ajustes: {stability: 0.5, similarity: {a: 1, b: 2}}};
const geracao: GeracaoElevenlabs = {servico: 'elevenlabs', texto: 'Olá', vozId: 'voz-1', modeloId: 'eleven_v3', ajustes: {stability: 0.5, similarity: {a: 1, b: 2}}, tomada: 1};

describe('chaveGeracao', () => {
	it('é um sha256 e dá a mesma chave para o mesmo pedido, em qualquer ordem de campos', () => {
		const embaralhada = {tomada: 1, ajustes: {similarity: {b: 2, a: 1}, stability: 0.5}, modeloId: 'eleven_v3', vozId: 'voz-1', texto: 'Olá', servico: 'elevenlabs'} as const;
		expect(chaveGeracao(geracao)).toMatch(/^[0-9a-f]{64}$/);
		expect(chaveGeracao(embaralhada)).toBe(chaveGeracao(geracao));
		expect(chaveGeracao({...geracao})).toBe(chaveGeracao(geracao));
	});

	it('muda com qualquer coisa que muda o áudio: texto, voz, modelo, ajuste (mesmo aninhado) e tomada', () => {
		const base = chaveGeracao(geracao);
		const outras = [
			{...geracao, texto: 'Olá!'},
			{...geracao, vozId: 'voz-2'},
			{...geracao, modeloId: 'eleven_v2'},
			{...geracao, ajustes: {...geracao.ajustes, stability: 0.6}},
			{...geracao, ajustes: {stability: 0.5, similarity: {a: 1, b: 3}}},
			{...geracao, tomada: 2},
		].map(chaveGeracao);
		expect(new Set([base, ...outras]).size).toBe(outras.length + 1);
	});

	it('não confunde campo ausente com null, nem a ordem de uma lista', () => {
		const com = (ajustes: object) => chaveGeracao({...geracao, ajustes});
		expect(com({x: undefined})).toBe(com({})); // undefined some, como no JSON
		expect(com({x: null})).not.toBe(com({}));
		expect(com({l: [1, 2]})).not.toBe(com({l: [2, 1]}));
	});
});

describe('estimarNarracao', () => {
	const narracao = {
		beatBase: 21,
		falas: [
			{n: 1, ini: 1, fim: 3, texto: 'Dez letras'}, // 10
			{n: 2, ini: 4, fim: 6, texto: '[serious] Cinco'}, // 15: a marca também é enviada
		],
	};

	it('cobra os caracteres de cada fala vezes o preço e as tomadas, e soma', () => {
		const e = estimarNarracao(narracao, {...preco, creditosPorCaractere: 0.5}, 2);
		expect(e.servico).toBe('elevenlabs');
		expect(e.falas.map((f) => [f.n, f.tomada, f.creditos])).toEqual([[1, 1, 5], [1, 2, 5], [2, 1, 7.5], [2, 2, 7.5]]);
		expect(e.creditos).toBe(25);
	});

	it('cada tomada tem a sua chave, e a chave é a de chaveGeracao (a que a geração vai gravar)', () => {
		const e = estimarNarracao(narracao, preco, 2);
		expect(new Set(e.falas.map((f) => f.chave)).size).toBe(4);
		expect(e.falas[0]?.chave).toBe(chaveGeracao({servico: 'elevenlabs', texto: 'Dez letras', vozId: 'voz-1', modeloId: 'eleven_v3', ajustes: preco.ajustes, tomada: 1}));
		expect(estimarNarracao(narracao, preco, 2)).toEqual(e); // estável
	});

	it('narração sem falas custa zero; a voz trocada troca as chaves mas não o custo', () => {
		expect(estimarNarracao({beatBase: 21, falas: []}, preco, 2)).toEqual({servico: 'elevenlabs', creditos: 0, falas: []});
		const a = estimarNarracao(narracao, preco, 1);
		const b = estimarNarracao(narracao, {...preco, vozId: 'outra'}, 1);
		expect(b.creditos).toBe(a.creditos);
		expect(b.falas[0]?.chave).not.toBe(a.falas[0]?.chave);
	});

	it('na narração real do exemplo: o total é o de caracteres x preço x tomadas', () => {
		const real = interpretar(Narracao, JSON.parse(readFileSync(join(RAIZ_PADRAO, 'src/videos/exemplo-validacao/narracao.json'), 'utf8')), 'narracao.json');
		const caracteres = real.falas.reduce((s, f) => s + f.texto.length, 0);
		const e = estimarNarracao(real, preco, 2);
		expect(real.falas.length).toBeGreaterThan(10);
		expect(e.creditos).toBe(caracteres * 2);
		expect(e.falas).toHaveLength(real.falas.length * 2);
	});
});
