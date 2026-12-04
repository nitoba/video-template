import {createServer, type Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {afterEach, describe, expect, it} from 'vitest';
import {ClienteDoNavegador, clienteDoAmbiente} from './cliente';
import {ErroDoNavegadorDeCaptura, VARIAVEL_DO_NAVEGADOR, VARIAVEL_DO_TOKEN_DO_NAVEGADOR, type EstadoDoNavegador, type NavegadorDeCaptura} from './protocolo';
import {servirNavegador, type ServidorDeNavegador} from './servidor';

const ESTADO: EstadoDoNavegador = {aberto: true, url: 'http://localhost:4200/', titulo: 'Produto', loginPendente: false, modoCaptura: true, origem: 'estudio', tamanho: {largura: 1440, altura: 900}, escala: 2, bloqueios: 0};

/** Um navegador falso que grava o que recebeu e pode demorar, para provar a fila. */
function navegadorFalso() {
	const recebido: string[] = [];
	let emVoo = 0;
	let maxEmVoo = 0;
	const lento = async <T>(valor: T): Promise<T> => {
		emVoo++;
		maxEmVoo = Math.max(maxEmVoo, emVoo);
		await new Promise((r) => setTimeout(r, 15));
		emVoo--;
		return valor;
	};
	const nav: NavegadorDeCaptura = {
		estado: () => lento(ESTADO),
		abrir: async (url) => (recebido.push(`abrir ${url}`), lento(ESTADO)),
		modoCaptura: async (ligado) => (recebido.push(`captura ${ligado}`), lento({...ESTADO, modoCaptura: ligado})),
		entrar: async (url, certificadora) => (recebido.push(`entrar ${url ?? '(página)'}${certificadora ? ` [${certificadora}]` : ''}`), lento({entrou: true, url: 'http://localhost:4200/#/dashboard'})),
		esperar: async (alvo, ms) => (recebido.push(`esperar ${JSON.stringify(alvo)} ${ms}`), lento(true)),
		clicar: async (alvo) => {
			if (alvo.texto === 'Salvar') throw new ErroDoNavegadorDeCaptura('acao-que-grava', 'Não cliquei em "Salvar".');
			return lento({x: 10, y: 20, rotulo: 'Aba'});
		},
		abreviar: async (pares) => lento({trocas: pares.length, sobrou: []}),
		medir: async (alvos) => lento(alvos.map((a) => ({nome: a.nome, caixa: {x: 0, y: 0, largura: 10, altura: 10}, ponto: {x: 5, y: 5}, dentro: true}))),
		capturar: async (pedido) => lento({png: Buffer.from([137, 80, 78, 71, 0, 255, 128]), tamanho: pedido.tamanho ?? {largura: 1440, altura: 900}, escala: 2, url: 'http://localhost:4200/', trocas: 3}),
		veu: async (v) => void recebido.push(`veu ${JSON.stringify(v)}`),
		encerrar: async () => void recebido.push('encerrar'),
	};
	return {nav, recebido, maximoEmVoo: () => maxEmVoo};
}

const abertos: ServidorDeNavegador[] = [];
const falsos: Server[] = [];
afterEach(async () => {
	await Promise.all(abertos.splice(0).map((s) => s.parar()));
	await Promise.all(falsos.splice(0).map((s) => new Promise<void>((r) => (s.closeAllConnections(), s.close(() => r())))));
});

async function subir(nav: NavegadorDeCaptura) {
	const s = await servirNavegador(nav);
	abertos.push(s);
	return {s, cliente: new ClienteDoNavegador(s.endereco, s.token)};
}

describe('o servidor e o cliente do navegador de captura', () => {
	it('escuta só em 127.0.0.1, numa porta livre, com um token aleatório de cada vez', async () => {
		const {s} = await subir(navegadorFalso().nav);
		const outro = await servirNavegador(navegadorFalso().nav);
		abertos.push(outro);
		expect(s.endereco).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
		expect(s.token).toMatch(/^[0-9a-f]{48}$/);
		expect(outro.token).not.toBe(s.token);
		expect(outro.endereco).not.toBe(s.endereco);
	});

	it('cada operação chega à implementação e a resposta volta (incluindo o PNG, binário)', async () => {
		const f = navegadorFalso();
		const {cliente} = await subir(f.nav);
		expect(await cliente.estado()).toEqual(ESTADO);
		await cliente.abrir('localhost:4200/#/x');
		expect((await cliente.modoCaptura(false)).modoCaptura).toBe(false);
		expect(await cliente.entrar('localhost:4200')).toEqual({entrou: true, url: 'http://localhost:4200/#/dashboard'});
		expect(await cliente.entrar()).toMatchObject({entrou: true});
		expect(await cliente.entrar('localhost:4200', 'ATER - JBS')).toMatchObject({entrou: true});
		expect(await cliente.esperar({seletor: '#a'}, 500)).toBe(true);
		expect(await cliente.clicar({texto: 'Aba'})).toEqual({x: 10, y: 20, rotulo: 'Aba'});
		expect(await cliente.abreviar([{de: 'a', para: 'b'}])).toEqual({trocas: 1, sobrou: []});
		expect(await cliente.medir([{nome: 'x', alvo: {seletor: '#x'}}])).toMatchObject([{nome: 'x', ponto: {x: 5, y: 5}}]);
		const captura = await cliente.capturar({pares: [], tamanho: {largura: 1680, altura: 1050}});
		expect(captura.png).toEqual(Buffer.from([137, 80, 78, 71, 0, 255, 128]));
		expect(captura).toMatchObject({tamanho: {largura: 1680, altura: 1050}, escala: 2, trocas: 3});
		await cliente.veu({atual: 3, total: 6, nome: 'lista'});
		await cliente.veu(null);
		await cliente.encerrar();
		expect(f.recebido).toEqual(['abrir localhost:4200/#/x', 'captura false', 'entrar localhost:4200', 'entrar (página)', 'entrar localhost:4200 [ATER - JBS]', 'esperar {"seletor":"#a"} 500', 'veu {"atual":3,"total":6,"nome":"lista"}', 'veu null', 'encerrar']);
	});

	it('o erro da implementação chega com o mesmo código', async () => {
		const {cliente} = await subir(navegadorFalso().nav);
		const erro = await cliente.clicar({texto: 'Salvar'}).catch((e: unknown) => e);
		expect(erro).toBeInstanceOf(ErroDoNavegadorDeCaptura);
		expect(erro).toMatchObject({codigo: 'acao-que-grava', message: 'Não cliquei em "Salvar".'});
	});

	it('um erro comum vira código "erro", com a mensagem', async () => {
		const f = navegadorFalso();
		f.nav.estado = async () => {
			throw new Error('o Chrome caiu');
		};
		const {cliente} = await subir(f.nav);
		await expect(cliente.estado()).rejects.toMatchObject({codigo: 'erro', message: 'o Chrome caiu'});
	});

	it('pedidos simultâneos rodam um de cada vez: a página é uma só', async () => {
		const f = navegadorFalso();
		const {cliente} = await subir(f.nav);
		await Promise.all([cliente.estado(), cliente.estado(), cliente.abreviar([]), cliente.medir([])]);
		expect(f.maximoEmVoo()).toBe(1);
	});

	it('sem o token certo, nada roda', async () => {
		const f = navegadorFalso();
		const {s} = await subir(f.nav);
		const errado = new ClienteDoNavegador(s.endereco, 'token-errado');
		await expect(errado.abrir('localhost')).rejects.toMatchObject({codigo: 'nao-autorizado'});
		const sem = await fetch(`${s.endereco}/op/abrir`, {method: 'POST', body: '{"url":"x"}'});
		expect(sem.status).toBe(401);
		expect(f.recebido).toEqual([]);
	});

	it('um pedido que vem de uma página web (com Origin) é recusado, mesmo com o token', async () => {
		const f = navegadorFalso();
		const {s} = await subir(f.nav);
		const r = await fetch(`${s.endereco}/op/abrir`, {method: 'POST', headers: {authorization: `Bearer ${s.token}`, origin: 'https://site-mal-intencionado.example', 'content-type': 'application/json'}, body: '{"url":"x"}'});
		expect(r.status).toBe(401);
		expect(f.recebido).toEqual([]);
	});

	it('um Host que não é o local (rebind de DNS) é recusado', async () => {
		const f = navegadorFalso();
		const {s} = await subir(f.nav);
		const porta = new URL(s.endereco).port;
		const r = await new Promise<number>((resolver, rejeitar) => {
			import('node:http').then(({request}) => {
				const req = request({host: '127.0.0.1', port: Number(porta), path: '/op/estado', method: 'POST', headers: {host: 'atacante.example', authorization: `Bearer ${s.token}`}}, (res) => {
					res.resume();
					resolver(res.statusCode ?? 0);
				});
				req.on('error', rejeitar);
				req.end('{}');
			});
		});
		expect(r).toBe(401);
		expect(f.recebido).toEqual([]);
	});

	it('operação desconhecida e corpo que não é JSON não derrubam o servidor', async () => {
		const {s, cliente} = await subir(navegadorFalso().nav);
		const cabecalhos = {authorization: `Bearer ${s.token}`, 'content-type': 'application/json'};
		expect((await fetch(`${s.endereco}/op/apagarTudo`, {method: 'POST', headers: cabecalhos, body: '{}'})).status).toBe(404);
		expect((await fetch(`${s.endereco}/op/estado`, {method: 'POST', headers: cabecalhos, body: '{não é json'})).status).toBe(400);
		expect((await fetch(`${s.endereco}/op/estado`, {method: 'GET', headers: cabecalhos})).status).toBe(404);
		expect(await cliente.estado()).toEqual(ESTADO);
	});

	it('depois de parar, o cliente fala em "sem-navegador"', async () => {
		const {s, cliente} = await subir(navegadorFalso().nav);
		await s.parar();
		await expect(cliente.estado()).rejects.toMatchObject({codigo: 'sem-navegador'});
	});
});

describe('o cliente contra um servidor falso', () => {
	async function falso(responder: (corpo: string, url: string, auth: string | undefined) => {status?: number; corpo: string}): Promise<{endereco: string; pedidos: {url: string; corpo: string}[]}> {
		const pedidos: {url: string; corpo: string}[] = [];
		const servidor = createServer((req, res) => {
			let corpo = '';
			req.on('data', (b) => (corpo += b));
			req.on('end', () => {
				pedidos.push({url: req.url ?? '', corpo});
				const r = responder(corpo, req.url ?? '', req.headers.authorization);
				res.writeHead(r.status ?? 200, {'content-type': 'application/json'});
				res.end(r.corpo);
			});
		});
		falsos.push(servidor);
		await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', () => r()));
		return {endereco: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`, pedidos};
	}

	it('manda POST /op/<nome> com o token e o JSON dos argumentos', async () => {
		const f = await falso(() => ({corpo: JSON.stringify({ok: true, resultado: {achou: true}})}));
		const c = new ClienteDoNavegador(f.endereco, 'segredo');
		expect(await c.esperar({texto: 'Validação'}, 1000)).toBe(true);
		expect(f.pedidos).toEqual([{url: '/op/esperar', corpo: JSON.stringify({alvo: {texto: 'Validação'}, ms: 1000})}]);
	});

	it('uma resposta ilegível é um erro claro, não um travamento', async () => {
		const f = await falso(() => ({status: 502, corpo: '<html>bad gateway</html>'}));
		await expect(new ClienteDoNavegador(f.endereco, 't').estado()).rejects.toMatchObject({codigo: 'erro', message: expect.stringMatching(/ilegível.*502/)});
	});

	it('um servidor que demora além do prazo é "sem-navegador"', async () => {
		const lento = createServer(() => {});
		falsos.push(lento);
		await new Promise<void>((r) => lento.listen(0, '127.0.0.1', () => r()));
		const c = new ClienteDoNavegador(`http://127.0.0.1:${(lento.address() as AddressInfo).port}`, 't', {esperaMs: 80});
		await expect(c.estado()).rejects.toMatchObject({codigo: 'sem-navegador'});
	});

	it('o sinal do turno interrompe o que está em voo', async () => {
		const lento = createServer(() => {});
		falsos.push(lento);
		await new Promise<void>((r) => lento.listen(0, '127.0.0.1', () => r()));
		const controle = new AbortController();
		const c = new ClienteDoNavegador(`http://127.0.0.1:${(lento.address() as AddressInfo).port}`, 't', {sinal: controle.signal});
		const emVoo = c.estado();
		setTimeout(() => controle.abort(), 30);
		await expect(emVoo).rejects.toMatchObject({message: 'A captura foi interrompida.'});
	});
});

describe('o cliente do ambiente', () => {
	it('sem HARNESS_NAVEGADOR não há cliente (o terminal sobe o navegador próprio)', () => {
		expect(clienteDoAmbiente({})).toBeUndefined();
	});

	it('com o endereço e o token, há; o endereço sem o token é recusado', () => {
		expect(clienteDoAmbiente({[VARIAVEL_DO_NAVEGADOR]: 'http://127.0.0.1:1', [VARIAVEL_DO_TOKEN_DO_NAVEGADOR]: 't'})).toBeInstanceOf(ClienteDoNavegador);
		expect(() => clienteDoAmbiente({[VARIAVEL_DO_NAVEGADOR]: 'http://127.0.0.1:1'})).toThrow(/sem HARNESS_NAVEGADOR_TOKEN/);
	});
});
