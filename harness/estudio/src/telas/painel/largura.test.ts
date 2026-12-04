import {describe, expect, it} from 'vitest';
import {larguraDoArrasto, limitar, limitesDoPainel, PAINEL_MAXIMO, PAINEL_MINIMO} from './largura';

describe('largura do painel do vídeo', () => {
	it('os limites cabem na janela mínima (1280) sem tirar do chat os 560 px dele', () => {
		expect(limitesDoPainel(1280, false)).toEqual({minimo: PAINEL_MINIMO, maximo: 472}); // 1280 - 248 - 560
		expect(limitesDoPainel(1280, true)).toEqual({minimo: PAINEL_MINIMO, maximo: 664}); // lateral recolhida: 56
		expect(limitesDoPainel(1440, false).maximo).toBe(632);
		expect(limitesDoPainel(2560, false).maximo).toBe(PAINEL_MAXIMO);
		expect(limitesDoPainel(900, false).maximo).toBe(PAINEL_MINIMO); // nunca abaixo do mínimo
	});

	it('limitar prende a largura entre o mínimo e o máximo', () => {
		const l = limitesDoPainel(1440, false);
		expect(limitar(100, l)).toBe(360);
		expect(limitar(9999, l)).toBe(632);
		expect(limitar(500.4, l)).toBe(500);
	});

	it('mover o ponteiro para a esquerda alarga o painel', () => {
		expect(larguraDoArrasto(420, 1000, 900)).toBe(520);
		expect(larguraDoArrasto(420, 1000, 1100)).toBe(320);
	});
});
