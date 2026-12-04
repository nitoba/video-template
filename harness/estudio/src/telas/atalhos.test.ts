import {describe, expect, it} from 'vitest';
import {ATALHOS, atalhoDe, comandoDaTecla} from './atalhos';

const tecla = (key: string, ctrl = true) => ({key, modifiers: {ctrl}}) as never;

describe('atalhos', () => {
	it('cada tecla de atalho pede o seu comando, com Ctrl ou Cmd, e sem o modificador não é atalho', () => {
		for (const a of ATALHOS) expect(comandoDaTecla(tecla(a.tecla))).toBe(a.comando);
		expect(comandoDaTecla({key: 'b', modifiers: {cmd: true}} as never)).toBe('lateral');
		expect(comandoDaTecla(tecla('b', false))).toBeUndefined();
		expect(comandoDaTecla(tecla('x'))).toBeUndefined();
	});

	it('nenhuma tecla se repete, e o rótulo mostra a tecla', () => {
		expect(new Set(ATALHOS.map((a) => a.tecla)).size).toBe(ATALHOS.length);
		expect(atalhoDe('configuracoes')).toBe('Ctrl ,');
		expect(atalhoDe('painel')).toBe('Ctrl \\');
	});
});
