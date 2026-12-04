import {describe, expect, it} from 'vitest';
import {escolherPasta} from './escolher-pasta';

describe('escolherPasta', () => {
	it('pede só pastas, uma de cada vez, com o rótulo do botão de confirmar, e devolve a escolhida', async () => {
		const pedidos: unknown[] = [];
		const r = {promptForPaths: async (o?: unknown) => (pedidos.push(o), ['/home/x/video-template'])};
		expect(await escolherPasta(r, 'Usar como template')).toBe('/home/x/video-template');
		expect(pedidos).toEqual([{directories: true, files: false, multiple: false, prompt: 'Usar como template'}]);
	});

	it('cancelar devolve undefined, e sem seletor (modo terminal) também, sem erro', async () => {
		expect(await escolherPasta({promptForPaths: async () => null})).toBeUndefined();
		expect(await escolherPasta({promptForPaths: async () => []})).toBeUndefined();
		expect(await escolherPasta({})).toBeUndefined();
		expect(await escolherPasta(null)).toBeUndefined();
	});
});
