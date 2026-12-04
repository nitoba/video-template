import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {interpretar, Timeline} from './esquemas';
import {RAIZ_PADRAO} from './historico';
import {marcoDoQuadro} from './marcos';

const lerTimeline = (relativo: string) => {
	const caminho = join(RAIZ_PADRAO, relativo);
	return interpretar(Timeline, JSON.parse(readFileSync(caminho, 'utf8')), caminho);
};
const exemplo = lerTimeline('src/videos/exemplo-validacao/timeline.json'); // beat 23, 5428 quadros

describe('marcoDoQuadro (exemplo-validacao)', () => {
	it('o quadro cai no marco cujo tempo o precede: quadro = marco * beat', () => {
		expect(marcoDoQuadro(exemplo, 23)).toEqual({marco: 'ping', de: 23, ate: 57.5}); // ping=1, count=2.5
		expect(marcoDoQuadro(exemplo, 40)).toEqual({marco: 'ping', de: 23, ate: 57.5});
		expect(marcoDoQuadro(exemplo, 57)).toMatchObject({marco: 'ping'});
		expect(marcoDoQuadro(exemplo, 58)).toMatchObject({marco: 'count', de: 57.5, ate: 7.5 * 23});
	});

	it('o limite é fechado em cima e aberto embaixo: [de, ate)', () => {
		const m = marcoDoQuadro(exemplo, 1000)!;
		expect(m.de).toBeLessThanOrEqual(1000);
		expect(marcoDoQuadro(exemplo, Math.ceil(m.ate))?.marco).not.toBe(m.marco);
		expect(marcoDoQuadro(exemplo, Math.ceil(m.de) - 1)?.marco).not.toBe(m.marco);
	});

	it('antes do primeiro marco e depois do fim das cenas não há marco', () => {
		expect(marcoDoQuadro(exemplo, 0)).toBeNull();
		expect(marcoDoQuadro(exemplo, 22)).toBeNull();
		expect(marcoDoQuadro(exemplo, 5427)).toEqual({marco: 'logo', de: 224 * 23, ate: 5428}); // o último marco (end) começa no fim
		expect(marcoDoQuadro(exemplo, 5428)).toBeNull();
		expect(marcoDoQuadro(exemplo, 9999)).toBeNull();
	});

	it('marcos fora de ordem no arquivo valem pelo tempo, não pela posição', () => {
		// compara 105.2, comparaTopo 108.3, comparaFim 111.4 vêm depois de "end" no arquivo
		expect(marcoDoQuadro(exemplo, Math.ceil(105.2 * 23))?.marco).toBe('compara');
		expect(marcoDoQuadro(exemplo, Math.ceil(108.3 * 23))?.marco).toBe('comparaTopo');
		expect(marcoDoQuadro(exemplo, Math.ceil(111.4 * 23))?.marco).toBe('comparaFim');
		expect(marcoDoQuadro(exemplo, 112 * 23 - 1)).toMatchObject({marco: 'comparaFim', ate: 112 * 23}); // dispensar=112 vem logo depois
		expect(marcoDoQuadro(exemplo, 112 * 23)).toMatchObject({marco: 'dispensar'});
	});

	it('dois marcos no mesmo tempo: o quadro vê o que vem depois no arquivo', () => {
		expect(marcoDoQuadro(exemplo, 145 * 23)).toMatchObject({marco: 'rima', de: 145 * 23, ate: 154 * 23}); // appEnd e rima em 145
	});

	it('todo quadro das cenas depois do primeiro marco cai em exatamente um marco, e os marcos se encadeiam', () => {
		let anterior = marcoDoQuadro(exemplo, 23)!;
		for (let q = 23; q < 5428; q++) {
			const m = marcoDoQuadro(exemplo, q);
			expect(m, `quadro ${q}`).not.toBeNull();
			expect(m!.de <= q && q < m!.ate, `quadro ${q} em [${m!.de}, ${m!.ate})`).toBe(true);
			if (m!.marco !== anterior.marco) {
				expect(m!.de).toBeGreaterThanOrEqual(anterior.ate); // sem sobreposição
				anterior = m!;
			}
		}
	});
});

describe('marcoDoQuadro (molde)', () => {
	it('lê o molde: início em 0.5 tempo e fecho em 11 tempos', () => {
		const molde = lerTimeline('src/videos/_modelo/timeline.json'); // beat 20, 300 quadros
		expect(marcoDoQuadro(molde, 9)).toBeNull();
		expect(marcoDoQuadro(molde, 10)).toEqual({marco: 'inicio', de: 10, ate: 220});
		expect(marcoDoQuadro(molde, 220)).toEqual({marco: 'fecho', de: 220, ate: 300});
	});
});

describe('marcoDoQuadro (timeline mínima)', () => {
	it('sem marcos não há marco, em vez de erro', () => {
		expect(marcoDoQuadro(lerTimeline('src/videos/piloto-remocn/timeline.json'), 10)).toBeNull();
	});
});
