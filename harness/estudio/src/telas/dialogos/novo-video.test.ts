import {describe, expect, it} from 'vitest';
import type {Resposta} from '../../ponte/contrato';
import {criarNestaAbertura} from './novo-video';

describe('novo vídeo: a resposta da criação vale para a abertura que a pediu', () => {
	it('fechar e abrir de novo enquanto cria: a resposta atrasada não fecha nem põe erro no diálogo novo', async () => {
		let abertura = 1;
		let responder: (r: Resposta) => void = () => {};
		const aplicadas: Resposta[] = [];
		const pedido = criarNestaAbertura(() => abertura, () => new Promise<Resposta>((ok) => (responder = ok)), (r) => aplicadas.push(r));
		abertura = 2; // a pessoa fechou e abriu de novo
		responder({ok: false, erro: 'src/videos/x já existe.'});
		await pedido;
		expect(aplicadas).toEqual([]);
	});

	it('na mesma abertura, a resposta fecha (ou mostra o erro) como sempre', async () => {
		const aplicadas: Resposta[] = [];
		await criarNestaAbertura(() => 1, async () => ({ok: true, slug: 'x'}), (r) => aplicadas.push(r));
		expect(aplicadas).toEqual([{ok: true, slug: 'x'}]);
	});
});
