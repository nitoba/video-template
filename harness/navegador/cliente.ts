/**
 * O lado da ferramenta: fala com um `servidor.ts` por HTTP e se apresenta como um `NavegadorDeCaptura`. Roda em Node (o pi) e em Bun.
 * Um erro do servidor volta como `ErroDoNavegadorDeCaptura` com o mesmo código; um servidor que não responde é `sem-navegador`.
 */
import {
	ErroDoNavegadorDeCaptura,
	VARIAVEL_DO_NAVEGADOR,
	VARIAVEL_DO_TOKEN_DO_NAVEGADOR,
	type AlvoNaPagina,
	type Captura,
	type EstadoDoNavegador,
	type Medida,
	type NavegadorDeCaptura,
	type Operacao,
	type Par,
	type PedidoDeCaptura,
	type ResultadoDoLogin,
	type ResultadoDaAbreviacao,
	type Veu,
} from './protocolo';
import type {RespostaDoServidor} from './servidor';

export type OpcoesDoCliente = {
	fetch?: typeof globalThis.fetch;
	/** Cancela o que estiver em voo (o `sinal` do turno do pi). */
	sinal?: AbortSignal;
	/** Quanto esperar uma resposta, em ms. A espera de um elemento (`esperar`) soma o seu próprio prazo. Padrão 60 s. */
	esperaMs?: number;
};

export class ClienteDoNavegador implements NavegadorDeCaptura {
	private readonly buscar: typeof globalThis.fetch;

	constructor(
		private readonly endereco: string,
		private readonly token: string,
		private readonly o: OpcoesDoCliente = {},
	) {
		this.buscar = o.fetch ?? globalThis.fetch;
	}

	private async chamar<T>(op: Operacao, args: Record<string, unknown> = {}, extraMs = 0): Promise<T> {
		const prazo = AbortSignal.timeout((this.o.esperaMs ?? 60_000) + extraMs);
		const sinal = this.o.sinal ? AbortSignal.any([prazo, this.o.sinal]) : prazo;
		let r: Response;
		try {
			r = await this.buscar(`${this.endereco}/op/${op}`, {method: 'POST', headers: {authorization: `Bearer ${this.token}`, 'content-type': 'application/json'}, body: JSON.stringify(args), signal: sinal});
		} catch (erro) {
			if (this.o.sinal?.aborted) throw new ErroDoNavegadorDeCaptura('erro', 'A captura foi interrompida.');
			const motivo = erro instanceof Error ? erro.message : String(erro);
			throw new ErroDoNavegadorDeCaptura('sem-navegador', `O navegador de captura não respondeu (${motivo}). No Estúdio, confira se ele ainda está aberto.`);
		}
		let corpo: RespostaDoServidor;
		try {
			corpo = (await r.json()) as RespostaDoServidor;
		} catch {
			throw new ErroDoNavegadorDeCaptura('erro', `Resposta ilegível do navegador de captura (HTTP ${r.status}).`);
		}
		if (!corpo.ok) throw new ErroDoNavegadorDeCaptura(corpo.codigo, corpo.erro);
		return corpo.resultado as T;
	}

	estado = () => this.chamar<EstadoDoNavegador>('estado');
	abrir = (url: string) => this.chamar<EstadoDoNavegador>('abrir', {url});
	modoCaptura = (ligado: boolean) => this.chamar<EstadoDoNavegador>('modoCaptura', {ligado});
	/** O login digita, escolhe a certificadora e espera o código chegar por e-mail: soma esse prazo ao da chamada. */
	entrar = (url?: string, certificadora?: string) => this.chamar<ResultadoDoLogin>('entrar', {url, certificadora}, 90_000);
	esperar = async (alvo: AlvoNaPagina, ms?: number) => (await this.chamar<{achou: boolean}>('esperar', {alvo, ms}, ms ?? 8000)).achou;
	clicar = (alvo: AlvoNaPagina) => this.chamar<{x: number; y: number; rotulo: string}>('clicar', {alvo});
	abreviar = (pares: Par[]) => this.chamar<ResultadoDaAbreviacao>('abreviar', {pares});
	medir = (alvos: {nome: string; alvo: AlvoNaPagina}[]) => this.chamar<Medida[]>('medir', {alvos});
	capturar = async (pedido: PedidoDeCaptura): Promise<Captura> => {
		const c = await this.chamar<Omit<Captura, 'png'> & {png: string}>('capturar', {pedido});
		return {...c, png: Buffer.from(c.png, 'base64')};
	};
	veu = async (veu: Veu | null) => void (await this.chamar('veu', {veu}));
	encerrar = async () => void (await this.chamar('encerrar'));
}

/** O cliente do navegador que o Estúdio expôs, se este processo foi aberto por ele (`HARNESS_NAVEGADOR`). */
export function clienteDoAmbiente(env: Record<string, string | undefined> = process.env, o: OpcoesDoCliente = {}): ClienteDoNavegador | undefined {
	const endereco = env[VARIAVEL_DO_NAVEGADOR];
	const token = env[VARIAVEL_DO_TOKEN_DO_NAVEGADOR];
	if (!endereco) return undefined;
	if (!token) throw new ErroDoNavegadorDeCaptura('nao-autorizado', `${VARIAVEL_DO_NAVEGADOR} está definida sem ${VARIAVEL_DO_TOKEN_DO_NAVEGADOR}.`);
	return new ClienteDoNavegador(endereco, token, o);
}
