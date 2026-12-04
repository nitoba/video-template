import {describe, expect, it} from 'vitest';
import {buscarCodigo, codigoDoTexto, idsDaCaixa, mailpitLocal} from './codigo-por-email';

const EMAIL = 'ana@exemplo.com';
type Msg = {ID: string; Created: string; Text: string};

function caixa(mensagens: Msg[]) {
	const pedidos: string[] = [];
	const busca = (async (entrada: URL | string) => {
		const url = new URL(String(entrada));
		pedidos.push(`${url.pathname}${url.search}`);
		if (url.pathname === '/api/v1/search') return Response.json({messages: mensagens.map(({ID, Created}) => ({ID, Created}))});
		const m = mensagens.find((x) => x.ID === decodeURIComponent(url.pathname.split('/').pop()!));
		return m ? Response.json({Text: m.Text}) : new Response('', {status: 404});
	}) as typeof globalThis.fetch;
	return {busca, pedidos};
}

const agora = Date.now();
const iso = (deslocamentoMs: number) => new Date(agora + deslocamentoMs).toISOString();

describe('mailpitLocal', () => {
	it('aceita só http em localhost e 127.0.0.1', () => {
		expect(mailpitLocal('http://localhost:8025')?.origin).toBe('http://localhost:8025');
		expect(mailpitLocal('http://127.0.0.1:8025')?.origin).toBe('http://127.0.0.1:8025');
	});

	it.each(['https://localhost:8025', 'http://mailpit.local:8025', 'http://localhost.evil.com', 'http://evil.com@localhost.evil.com', 'http://user:senha@localhost:8025', 'http://192.168.0.2:8025', 'ftp://localhost', '', 'localhost:8025'])('recusa %s', (endereco) => {
		expect(mailpitLocal(endereco)).toBeUndefined();
	});
});

describe('codigoDoTexto', () => {
	it('prefere a linha que só tem o código, e ignora números maiores ou menores', () => {
		expect(codigoDoTexto('Pedido 12345678\n\n482915\n\nSe não foi você, 1234567')).toBe('482915');
		expect(codigoDoTexto('Seu código é 482915.')).toBe('482915');
		expect(codigoDoTexto('Sem código: 12345 e 1234567')).toBeUndefined();
	});
});

describe('buscarCodigo', () => {
	it('pega o código da mensagem nova para o e-mail de captura, não o da antiga', async () => {
		const c = caixa([
			{ID: 'nova', Created: iso(500), Text: '\n482915\n'},
			{ID: 'velha', Created: iso(-3_600_000), Text: '\n111111\n'},
		]);
		const idsAntes = new Set(['velha']);
		expect(await buscarCodigo({mailpit: 'http://localhost:8025', email: EMAIL, idsAntes, enviadoEm: agora, busca: c.busca})).toEqual({ok: true, codigo: '482915'});
		expect(c.pedidos[0]).toContain(`query=to%3A${encodeURIComponent(EMAIL)}`);
	});

	it('uma mensagem que já estava na caixa não vale, mesmo que seja a mais nova', async () => {
		const c = caixa([{ID: 'velha', Created: iso(1000), Text: '\n111111\n'}]);
		const r = await buscarCodigo({mailpit: 'http://localhost:8025', email: EMAIL, idsAntes: new Set(['velha']), enviadoEm: agora, busca: c.busca, esperaMs: 200, intervaloMs: 50});
		expect(r).toEqual({ok: false, motivo: expect.stringMatching(/não chegou/)});
	});

	it('uma mensagem criada antes do envio (sem o id nos "antes") também não vale', async () => {
		const c = caixa([{ID: 'outra', Created: iso(-600_000), Text: '\n222222\n'}]);
		const r = await buscarCodigo({mailpit: 'http://localhost:8025', email: EMAIL, idsAntes: new Set(), enviadoEm: agora, busca: c.busca, esperaMs: 200, intervaloMs: 50});
		expect(r.ok).toBe(false);
	});

	it('espera o e-mail chegar (uma busca por intervalo, sem reenviar nada)', async () => {
		const mensagens: Msg[] = [];
		const c = caixa(mensagens);
		setTimeout(() => mensagens.push({ID: 'n', Created: new Date().toISOString(), Text: '\n333444\n'}), 150);
		const r = await buscarCodigo({mailpit: 'http://localhost:8025', email: EMAIL, idsAntes: new Set(), enviadoEm: agora, busca: c.busca, intervaloMs: 40});
		expect(r).toEqual({ok: true, codigo: '333444'});
		expect(c.pedidos.every((p) => p.startsWith('/api/v1/'))).toBe(true);
	});

	it('um Mailpit que não é local nunca é consultado', async () => {
		const c = caixa([{ID: 'n', Created: iso(0), Text: '\n333444\n'}]);
		const r = await buscarCodigo({mailpit: 'http://mailpit.exemplo.com', email: EMAIL, idsAntes: new Set(), enviadoEm: agora, busca: c.busca});
		expect(r).toEqual({ok: false, motivo: expect.stringMatching(/não é local/)});
		expect(c.pedidos).toEqual([]);
		expect(await idsDaCaixa('http://mailpit.exemplo.com', EMAIL, c.busca)).toEqual(new Set());
		expect(c.pedidos).toEqual([]);
	});

	it('os motivos de erro não carregam o e-mail nem o código', async () => {
		const falha = (async () => {
			throw new Error(`falhou para ${EMAIL} com 482915`);
		}) as unknown as typeof globalThis.fetch;
		const r = await buscarCodigo({mailpit: 'http://localhost:8025', email: EMAIL, idsAntes: new Set(), enviadoEm: agora, busca: falha, esperaMs: 100, intervaloMs: 30});
		expect(r.ok).toBe(false);
		expect(JSON.stringify(r)).not.toContain(EMAIL);
		expect(JSON.stringify(r)).not.toContain('482915');
	});

	it('idsDaCaixa lista o que já está lá', async () => {
		const c = caixa([
			{ID: 'a', Created: iso(-5), Text: ''},
			{ID: 'b', Created: iso(-4), Text: ''},
		]);
		expect(await idsDaCaixa('http://localhost:8025', EMAIL, c.busca)).toEqual(new Set(['a', 'b']));
	});
});
