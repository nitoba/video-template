import {expect, it} from 'vitest';
import {Fila} from './fila';

it('`depois` entra no fim, `agora` fura a fila, `limpar` esvazia', () => {
	const f = new Fila();
	f.depois('b');
	f.depois('c');
	f.agora('a');
	expect(f.tamanho).toBe(3);
	expect([f.proxima(), f.proxima(), f.proxima(), f.proxima()]).toEqual(['a', 'b', 'c', undefined]);
	f.depois('x');
	f.limpar();
	expect(f.proxima()).toBeUndefined();
});
