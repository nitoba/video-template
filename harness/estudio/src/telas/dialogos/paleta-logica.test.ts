import {describe, expect, it} from 'vitest';
import {montarCenario} from '../../dados/telas';
import {destacar, filtrarPaleta, itensDaPaleta, moverSelecao} from './paleta-logica';

describe('paleta', () => {
	it('lista recentes e comandos; o Aprovar diz o pedido quando há parada e fica apagado quando não há', async () => {
		const c = await montarCenario('padrao');
		const itens = itensDaPaleta(c.modelo, c.slug);
		const aprovar = itens.find((i) => i.id === 'cmd:aprovar')!;
		expect(aprovar).toMatchObject({titulo: 'Aprovar a prova', desabilitado: undefined});
		expect(aprovar.detalhe).toMatch(/^pedido \d+ · \/aprovar$/);
		expect(filtrarPaleta(itens, '').map((i) => i.grupo)).toEqual(['recentes', 'recentes', 'recentes', 'comandos', 'comandos', 'comandos', 'comandos', 'comandos', 'comandos']);
		const legado = await montarCenario('legado');
		const sem = itensDaPaleta(legado.modelo, legado.slug);
		expect(sem.find((i) => i.id === 'cmd:aprovar')?.desabilitado).toBe('nenhuma parada pendente');
		expect(sem.find((i) => i.id === 'cmd:revisar')?.desabilitado).toBe('só nas fases prova e completo');
	});

	it('filtra por texto sem ligar para acento nem caixa, e acha vídeos legados', async () => {
		const c = await montarCenario('padrao');
		const itens = itensDaPaleta(c.modelo, c.slug);
		expect(filtrarPaleta(itens, 'apro').map((i) => i.titulo)).toEqual(['Aprovar a prova']);
		expect(filtrarPaleta(itens, 'EXPORTACAO').map((i) => i.titulo)).toContain('Exportação em lote');
		expect(filtrarPaleta(itens, 'prova-direcao')).toMatchObject([{grupo: 'videos', etiqueta: 'legado'}]);
		expect(filtrarPaleta(itens, 'exportacao csv')).toEqual([]);
	});

	it('destaca o trecho que bate e pula os apagados nas setas', () => {
		expect(destacar('Aprovar a prova', 'apro')).toEqual({antes: '', bate: 'Apro', depois: 'var a prova'});
		expect(destacar('Aprovação de cadastros', 'ção')).toEqual({antes: 'Aprova', bate: 'ção', depois: ' de cadastros'});
		const itens = [{id: 'a', grupo: 'comandos', titulo: 'a', icone: 'x'}, {id: 'b', grupo: 'comandos', titulo: 'b', icone: 'x', desabilitado: 'não'}, {id: 'c', grupo: 'comandos', titulo: 'c', icone: 'x'}] as const;
		expect(moverSelecao(itens, 0, 1)).toBe(2);
		expect(moverSelecao(itens, 2, 1)).toBe(0);
		expect(moverSelecao(itens, 0, -1)).toBe(2);
	});
});
