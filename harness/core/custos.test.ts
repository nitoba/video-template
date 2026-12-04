import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {chaveGeracao, estimarNarracao, formatarDolares, precoDoAudio, textoDoCusto, valorDoCusto, type GeracaoGemini, type PrecoNarracao} from './custos';
import {interpretar, Narracao} from './esquemas';
import {RAIZ_PADRAO} from './historico';
import {CONFIG_DA_NARRACAO} from './narracao';

/** Preços de brinquedo: US$ 1 por segundo de áudio e US$ 1 por caractere enviado, para a conta caber de cabeça. */
const FACIL = {tokensDeAudioPorSegundo: 1, audioPorMilhaoAte: {ate: '2026-12-31', dolares: 1e6}, audioPorMilhaoDepois: 2e6, textoPorMilhao: 4e6, caracteresPorToken: 4};
const preco: PrecoNarracao = {modeloId: 'gemini-teste', vozes: {R: 'voz-r', M: 'voz-m'}, vozPadrao: 'M', estiloPadrao: '', precos: FACIL};
const geracao: GeracaoGemini = {servico: 'gemini', texto: 'Olá', vozId: 'voz-m', modeloId: 'gemini-teste', estilo: 'tom de conversa', tomada: 1};
const ANTES = new Date('2026-12-04T12:00:00Z');
const DEPOIS = new Date('2027-01-02T12:00:00Z');

describe('chaveGeracao', () => {
	it('é um sha256 e dá a mesma chave para o mesmo pedido, em qualquer ordem de campos', () => {
		const embaralhada = {tomada: 1, estilo: 'tom de conversa', modeloId: 'gemini-teste', vozId: 'voz-m', texto: 'Olá', servico: 'gemini'} as const;
		expect(chaveGeracao(geracao)).toMatch(/^[0-9a-f]{64}$/);
		expect(chaveGeracao(embaralhada)).toBe(chaveGeracao(geracao));
		expect(chaveGeracao({...geracao})).toBe(chaveGeracao(geracao));
	});

	it('muda com qualquer coisa que muda o áudio: texto, voz, modelo, estilo e tomada', () => {
		const base = chaveGeracao(geracao);
		const outras = [
			{...geracao, texto: 'Olá!'},
			{...geracao, vozId: 'voz-r'},
			{...geracao, modeloId: 'gemini-outro'},
			{...geracao, estilo: 'sério'},
			{...geracao, tomada: 2},
		].map(chaveGeracao);
		expect(new Set([base, ...outras]).size).toBe(outras.length + 1);
	});
});

describe('precoDoAudio', () => {
	it('o dólar do áudio dobra em 01/01/2027, e 31/12/2026 ainda é o preço velho', () => {
		const real = CONFIG_DA_NARRACAO.precos;
		expect(precoDoAudio(real, new Date('2026-12-31T23:00:00Z'))).toBe(9);
		expect(precoDoAudio(real, new Date('2027-01-01T00:00:00Z'))).toBe(18);
	});
});

describe('estimarNarracao', () => {
	const narracao = {
		beatBase: 21,
		falas: [
			{n: 1, ini: 1, fim: 4, texto: '[serious] Olá, mundo.', voz: 'R'}, // 3 s; envia "Olá, mundo." (11) e o estilo "serious" (7)
			{n: 2, ini: 4, fim: 4.2, texto: 'Segunda fala.'}, // 0,2 s sobe para 1 s; voz padrão (M); envia 13 caracteres
		],
	};

	it('cobra segundos da janela (mínimo 1 s) e caracteres enviados, vezes as tomadas, e soma', () => {
		const e = estimarNarracao(narracao, preco, 2, ANTES);
		expect(e.servico).toBe('gemini');
		expect(e.falas.map((f) => [f.n, f.tomada, f.dolares])).toEqual([[1, 1, 21], [1, 2, 21], [2, 1, 14], [2, 2, 14]]);
		expect(e.dolares).toBe(70);
	});

	it('usa os preços do dia: depois de 01/01/2027 o áudio custa o dobro, o texto não muda', () => {
		const e = estimarNarracao(narracao, preco, 1, DEPOIS);
		expect(e.falas.map((f) => f.dolares)).toEqual([3 * 2 + 18, 1 * 2 + 13]);
	});

	it('com os preços reais: 10 s de áudio a 25 tokens por segundo a US$ 9 por milhão, mais o texto a US$ 0,50 por milhão', () => {
		const real = {...CONFIG_DA_NARRACAO, estiloPadrao: ''};
		const uma = {beatBase: 1, falas: [{n: 1, ini: 0, fim: 10, texto: 'a'}]};
		expect(estimarNarracao(uma, real, 1, ANTES).dolares).toBe(0.00225); // 250 tokens × 9e-6 = 0,00225; o texto (≈ 1,25e-7) some nas 6 casas
		expect(estimarNarracao(uma, real, 1, DEPOIS).dolares).toBe(0.0045);
	});

	it('a voz vem da letra da fala: o `vozes` do narracao.json se sobrepõe ao da config, e a padrão vale sem `voz`', () => {
		const e = estimarNarracao({...narracao, vozes: {R: 'voz-nova'}}, preco, 1, ANTES);
		expect(e.falas.map((f) => f.voz)).toEqual(['voz-nova', 'voz-m']);
		expect(() => estimarNarracao({...narracao, falas: [{n: 3, ini: 0, fim: 2, texto: 'x', voz: 'Z'}]}, preco, 1, ANTES)).toThrow(/Não há voz "Z" \(fala 3\)/);
	});

	it('cada tomada tem a sua chave, e a chave é a de chaveGeracao com o texto traduzido e o estilo (a que a geração vai gravar)', () => {
		const e = estimarNarracao(narracao, preco, 2, ANTES);
		expect(new Set(e.falas.map((f) => f.chave)).size).toBe(4);
		expect(e.falas[0]?.chave).toBe(chaveGeracao({servico: 'gemini', texto: 'Olá, mundo.', vozId: 'voz-r', modeloId: 'gemini-teste', estilo: 'serious', tomada: 1}));
		expect(estimarNarracao(narracao, preco, 2, ANTES)).toEqual(e); // estável
	});

	it('narração sem falas custa zero; trocar a voz ou o estilo troca as chaves mas não o custo', () => {
		expect(estimarNarracao({beatBase: 21, falas: []}, preco, 2, ANTES)).toEqual({servico: 'gemini', dolares: 0, falas: []});
		const a = estimarNarracao(narracao, preco, 1, ANTES);
		const outraVoz = estimarNarracao(narracao, {...preco, vozes: {R: 'outra', M: 'voz-m'}}, 1, ANTES);
		expect(outraVoz.dolares).toBe(a.dolares);
		expect(outraVoz.falas[0]?.chave).not.toBe(a.falas[0]?.chave);
		expect(outraVoz.falas[1]?.chave).toBe(a.falas[1]?.chave);
	});

	it('na narração real do exemplo: uma estimativa por fala e tomada, em dólares positivos', () => {
		const real = interpretar(Narracao, JSON.parse(readFileSync(join(RAIZ_PADRAO, 'src/videos/exemplo-validacao/narracao.json'), 'utf8')), 'narracao.json');
		const e = estimarNarracao(real, CONFIG_DA_NARRACAO, 2, ANTES);
		expect(real.falas.length).toBeGreaterThan(10);
		expect(e.falas).toHaveLength(real.falas.length * 2);
		expect(e.dolares).toBeGreaterThan(0);
		expect(e.dolares).toBeCloseTo(e.falas.reduce((s, f) => s + f.dolares, 0), 6);
	});
});

describe('como o custo aparece', () => {
	it('valorDoCusto é o que o estado soma: dólares na voz, créditos no Lottie', () => {
		expect(valorDoCusto({servico: 'gemini', dolares: 0.43})).toBe(0.43);
		expect(valorDoCusto({servico: 'lottie', creditos: 120})).toBe(120);
	});

	it('dólares com vírgula: três casas abaixo de dez centavos, duas daí em diante', () => {
		expect([0, 0.043, 0.43, 1.2, 12.4].map(formatarDolares)).toEqual(['US$ 0', 'US$ 0,043', 'US$ 0,43', 'US$ 1,20', 'US$ 12,40']);
		expect(textoDoCusto({servico: 'gemini', dolares: 0.43})).toBe('US$ 0,43 (Gemini)');
		expect(textoDoCusto({servico: 'lottie', creditos: 120})).toBe('120 créditos (Lottie)');
	});
});
