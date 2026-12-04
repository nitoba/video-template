import {afterEach, describe, expect, it} from 'vitest';
import {anexar, ler, type Evento} from '../../../core';
import {ATE_O_TRATAMENTO, gravarHistorico, humano, limparRaizes, raizDeTeste} from '../../../core/fixtures';
import {criarVigia} from './vigia';

afterEach(limparRaizes);

const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

describe('vigia', () => {
	it('entrega uma vez, em ordem, só o que veio depois de `desde`, também o que outro processo grava', async () => {
		const raiz = raizDeTeste('x');
		gravarHistorico(raiz, 'x', ATE_O_TRATAMENTO);
		const vistos: Evento[] = [];
		const v = criarVigia({slug: 'x', raiz, desde: 2, intervaloMs: 50, aoEvento: (e) => vistos.push(e)});
		v.verificarAgora();
		expect(vistos.map((e) => e.seq)).toEqual([3, 4]);
		anexar('x', {tipo: 'decisao', por: humano, texto: 'a'}, {raiz});
		await espera(300); // o fs.watch ou o relógio de reserva percebem
		expect(vistos.map((e) => e.seq)).toEqual([3, 4, 5]);
		v.verificarAgora();
		expect(vistos).toHaveLength(3);
		expect(v.ultimoSeq).toBe(ler('x', raiz).at(-1)!.seq);
		v.parar();
		anexar('x', {tipo: 'decisao', por: humano, texto: 'b'}, {raiz});
		await espera(150);
		expect(vistos).toHaveLength(3);
	});

	it('uma linha pela metade (escrita em curso) não derruba nem adianta o seq: a rodada seguinte lê inteiro', async () => {
		const raiz = raizDeTeste('x');
		gravarHistorico(raiz, 'x', ATE_O_TRATAMENTO);
		const {appendFileSync} = await import('node:fs');
		const {caminhoDoHistorico} = await import('../../../core');
		const vistos: number[] = [];
		const v = criarVigia({slug: 'x', raiz, desde: 4, intervaloMs: 10_000, aoEvento: (e) => vistos.push(e.seq)});
		appendFileSync(caminhoDoHistorico('x', raiz), '{"tipo":"decisao","seq":5');
		v.verificarAgora();
		expect(vistos).toEqual([]);
		v.parar();
	});
});
