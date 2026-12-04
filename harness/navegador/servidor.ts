/**
 * O servidor local que expõe um navegador de captura ao pi. Só escuta em 127.0.0.1, numa porta livre; todo pedido leva o token
 * (`Authorization: Bearer`), e um pedido vindo de uma página web (com `Origin`) ou para outro `Host` é recusado, para que um site
 * aberto no navegador do usuário não controle o navegador de captura. Um pedido de cada vez: é uma página só.
 */
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {ErroDoNavegadorDeCaptura, OPERACOES, type CodigoDeErro, type NavegadorDeCaptura, type Operacao} from './protocolo';

export type ServidorDeNavegador = {
	/** `http://127.0.0.1:porta`. */
	endereco: string;
	token: string;
	parar(): Promise<void>;
};

export type RespostaDoServidor = {ok: true; resultado: unknown} | {ok: false; codigo: CodigoDeErro; erro: string};

const LIMITE_DO_CORPO = 512 * 1024;

const mesmoToken = (a: string, b: string): boolean => {
	const x = Buffer.from(a);
	const y = Buffer.from(b);
	return x.length === y.length && timingSafeEqual(x, y);
};

function lerCorpo(req: import('node:http').IncomingMessage): Promise<unknown> {
	return new Promise((resolver, rejeitar) => {
		let total = 0;
		const partes: Buffer[] = [];
		req.on('data', (b: Buffer) => {
			total += b.length;
			if (total > LIMITE_DO_CORPO) {
				rejeitar(new ErroDoNavegadorDeCaptura('invalido', 'Pedido grande demais.'));
				req.destroy();
				return;
			}
			partes.push(b);
		});
		req.on('end', () => {
			try {
				resolver(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {});
			} catch {
				rejeitar(new ErroDoNavegadorDeCaptura('invalido', 'O corpo do pedido não é JSON.'));
			}
		});
		req.on('error', rejeitar);
	});
}

type Args = Record<string, unknown>;

/** Cada operação recebe o corpo e chama o método; o que o método devolve vira o `resultado`. Os métodos validam o que importa. */
function despachar(nav: NavegadorDeCaptura, op: Operacao, a: Args): Promise<unknown> | unknown {
	switch (op) {
		case 'estado':
			return nav.estado();
		case 'abrir':
			return nav.abrir(String(a.url ?? ''));
		case 'modoCaptura':
			return nav.modoCaptura(a.ligado === true);
		case 'entrar':
			return nav.entrar(typeof a.url === 'string' && a.url !== '' ? a.url : undefined, typeof a.certificadora === 'string' && a.certificadora.trim() !== '' ? a.certificadora : undefined);
		case 'esperar':
			return nav.esperar((a.alvo ?? {}) as never, typeof a.ms === 'number' ? a.ms : undefined).then((achou) => ({achou}));
		case 'clicar':
			return nav.clicar((a.alvo ?? {}) as never);
		case 'abreviar':
			return nav.abreviar(Array.isArray(a.pares) ? (a.pares as never) : []);
		case 'medir':
			return nav.medir(Array.isArray(a.alvos) ? (a.alvos as never) : []);
		case 'capturar':
			return nav.capturar((a.pedido ?? {pares: []}) as never).then((c) => ({...c, png: c.png.toString('base64')}));
		case 'veu':
			return nav.veu((a.veu ?? null) as never).then(() => ({}));
		case 'encerrar':
			return nav.encerrar().then(() => ({}));
	}
}

function resposta(erro: unknown): RespostaDoServidor {
	if (erro instanceof ErroDoNavegadorDeCaptura) return {ok: false, codigo: erro.codigo, erro: erro.message};
	return {ok: false, codigo: 'erro', erro: erro instanceof Error ? erro.message : String(erro)};
}

export async function servirNavegador(nav: NavegadorDeCaptura, opcoes: {token?: string; porta?: number} = {}): Promise<ServidorDeNavegador> {
	const token = opcoes.token ?? randomBytes(24).toString('hex');
	let fila: Promise<unknown> = Promise.resolve();
	let porta = 0;

	const servidor = createServer((req, res) => {
		const responder = (status: number, corpo: RespostaDoServidor) => {
			res.writeHead(status, {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'});
			res.end(JSON.stringify(corpo));
		};
		const hostValido = req.headers.host === `127.0.0.1:${porta}` || req.headers.host === `localhost:${porta}`;
		const autorizado = mesmoToken(req.headers.authorization ?? '', `Bearer ${token}`);
		if (!hostValido || req.headers.origin !== undefined || !autorizado) {
			return responder(401, {ok: false, codigo: 'nao-autorizado', erro: 'Pedido não autorizado.'});
		}
		const op = /^\/op\/([A-Za-z]+)$/.exec(req.url ?? '')?.[1] as Operacao | undefined;
		if (req.method !== 'POST' || !op || !OPERACOES.includes(op)) return responder(404, {ok: false, codigo: 'invalido', erro: 'Operação desconhecida.'});

		lerCorpo(req).then(
			(corpo) => {
				const rodar = fila.then(() => despachar(nav, op, (typeof corpo === 'object' && corpo !== null ? corpo : {}) as Args));
				fila = rodar.catch(() => {});
				rodar.then(
					(resultado) => responder(200, {ok: true, resultado}),
					(erro) => responder(200, resposta(erro)),
				);
			},
			(erro) => responder(400, resposta(erro)),
		);
	});

	await new Promise<void>((resolver, rejeitar) => {
		servidor.once('error', rejeitar);
		servidor.listen(opcoes.porta ?? 0, '127.0.0.1', () => resolver());
	});
	porta = (servidor.address() as AddressInfo).port;
	servidor.unref(); // quem o abriu o fecha; ele sozinho não segura o processo

	return {
		endereco: `http://127.0.0.1:${porta}`,
		token,
		parar: () =>
			new Promise<void>((resolver) => {
				servidor.close(() => resolver());
				servidor.closeAllConnections();
			}),
	};
}
