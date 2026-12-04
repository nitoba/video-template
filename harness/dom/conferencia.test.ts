import {describe, expect, it} from 'vitest';
import type {Timeline} from '../core/esquemas';
import {achadosDoDom, quadrosDosMarcos, type AchadoBruto} from './conferencia';

const timeline: Timeline = {fps: 30, width: 1920, height: 1080, beat: 20, scenes: [{id: 'a', duration: 400}], marks: {abre: 1, meio: 5, fecho: 15}};

describe('quadrosDosMarcos', () => {
	it('o quadro de cada marco (tempo × beat) e o fim do hold, dois quadros antes do marco seguinte', () => {
		// marcos em 20, 100, 300; fim 400
		expect(quadrosDosMarcos(timeline)).toEqual([20, 98, 100, 298, 300, 398]);
	});
	it('um marco colado no seguinte não repete quadro, e marco fora do vídeo é descartado', () => {
		const t: Timeline = {...timeline, marks: {a: 1, b: 1.1, c: 30}};
		expect(quadrosDosMarcos(t)).toEqual([20, 22]);
	});
	it('marco fracionário arredonda para o quadro; sem marcos não há o que medir', () => {
		expect(quadrosDosMarcos({...timeline, marks: {a: 2.5}})).toEqual([50, 398]);
		expect(quadrosDosMarcos({fps: 30, width: 1, height: 1, beat: 1})).toEqual([]);
	});
});

const bruto = (tipo: AchadoBruto['tipo'], linha: number, texto: string, arquivo = 'src/videos/x/Video.tsx'): AchadoBruto => ({tipo, texto, cadeia: [{src: `${arquivo}:${linha}:3`, componente: 'div'}]});

describe('achadosDoDom: um achado por problema, com quadro, marco e data-src', () => {
	it('cada achado traz o quadro, o marco do quadro e o JSX, e o id nomeia o tipo, o tempo e o lugar', () => {
		const [a] = achadosDoDom([{quadro: 110, achados: [bruto('texto_cortado', 42, '"Olá" fica cortado.')]}], timeline, 'x');
		expect(a).toEqual({
			id: 'texto_cortado@3.67@Video.tsx:42:3',
			origem: 'conferir',
			tipo: 'texto_cortado',
			em: 3.667,
			quadro: 110,
			marco: 'meio',
			texto: '"Olá" fica cortado.',
			elemento: {arquivo: 'src/videos/x/Video.tsx', linha: 42, coluna: 3, componente: 'div'},
		});
	});

	it('o mesmo JSX com o mesmo problema em vários quadros é um achado só, no primeiro quadro, dizendo em quantos mais', () => {
		const r = achadosDoDom(
			[
				{quadro: 20, achados: [bruto('texto_cortado', 5, 'cortado')]},
				{quadro: 98, achados: [bruto('texto_cortado', 5, 'cortado')]},
				{quadro: 300, achados: [bruto('texto_cortado', 5, 'cortado')]},
			],
			timeline,
			'x',
		);
		expect(r).toHaveLength(1);
		expect(r[0]).toMatchObject({quadro: 20, marco: 'abre'});
		expect(r[0]?.texto).toContain('Aparece em 3 quadros medidos (marcos fecho)');
	});

	it('contraste e área segura juntam os textos do mesmo arquivo num achado (três exemplos, no máximo); texto cortado não junta', () => {
		const r = achadosDoDom(
			[
				{
					quadro: 100,
					achados: [bruto('contraste_baixo', 10, 'um'), bruto('contraste_baixo', 11, 'dois'), bruto('contraste_baixo', 12, 'três'), bruto('contraste_baixo', 13, 'quatro'), bruto('contraste_baixo', 14, 'cinco.'), bruto('contraste_baixo', 9, 'outro arquivo', 'src/videos/x/Outro.tsx'), bruto('texto_cortado', 20, 'a'), bruto('texto_cortado', 21, 'b')],
				},
			],
			timeline,
			'x',
		);
		const contraste = r.filter((a) => a.tipo === 'contraste_baixo');
		expect(contraste.map((a) => a.id)).toEqual(['contraste_baixo@3.33@Video.tsx', 'contraste_baixo@3.33@Outro.tsx']);
		expect(contraste[0]?.texto).toContain('Mais 4 textos em src/videos/x/Video.tsx com o mesmo problema (3 exemplos: linha 11: dois | linha 12: três | linha 13: quatro).');
		expect(r.filter((a) => a.tipo === 'texto_cortado')).toHaveLength(2);
	});

	it('prefere o JSX do vídeo ao do kit; sem JSX nenhum, o achado sai sem elemento mas continua com quadro e marco', () => {
		const comKit: AchadoBruto = {tipo: 'texto_cortado', texto: 't', cadeia: [{src: 'src/kit/Card.tsx:1:1', componente: 'div'}, {src: 'src/videos/x/Video.tsx:9:9', componente: 'Card'}]};
		expect(achadosDoDom([{quadro: 20, achados: [comKit]}], timeline, 'x')[0]?.elemento).toMatchObject({arquivo: 'src/videos/x/Video.tsx', linha: 9});
		const semJsx = achadosDoDom([{quadro: 20, achados: [{tipo: 'contraste_baixo', texto: 'sem dono', cadeia: []}]}], timeline, 'x');
		expect(semJsx[0]).toMatchObject({quadro: 20, marco: 'abre', id: 'contraste_baixo@0.67'});
		expect(semJsx[0]).not.toHaveProperty('elemento');
	});

	it('o id não muda entre duas execuções com as mesmas medidas', () => {
		const entrada = [{quadro: 100, achados: [bruto('fora_da_area_segura', 30, 'na borda')]}];
		expect(achadosDoDom(entrada, timeline, 'x')[0]?.id).toBe(achadosDoDom(entrada, timeline, 'x')[0]?.id);
	});
});
