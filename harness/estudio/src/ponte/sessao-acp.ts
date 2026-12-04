/**
 * Um processo do adaptador pi-acp: uma sessão. O adaptador mata o turno de uma sessão quando se abre outra no mesmo
 * processo (experimento em harness/experimentos/pi-acp), então cada sessão do Estúdio tem o seu processo, e fechá-la
 * fecha o processo (e o pi que ele abriu).
 *
 * `CriarAdaptador` é a costura: a ponte só conhece `ProcessoAcp`, e os testes injetam um adaptador falso.
 */
import {client, methods, ndJsonStream, PROTOCOL_VERSION} from '@agentclientprotocol/sdk';
import {spawn, spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname, join} from 'node:path';
import {Readable, Writable} from 'node:stream';
import {fileURLToPath} from 'node:url';
import type {Modelo} from '../../../core';
import {VARIAVEL_DA_ORIGEM} from '../../../core/papel';
import {NIVEL_DO_PI} from './contrato';
import type {AtualizacaoAcp} from './normalizar';

export type ParadaAcp = 'end_turn' | 'cancelled' | 'max_tokens' | 'max_turn_requests' | 'refusal';

export interface ProcessoAcp {
	/** O id da sessão do ACP: o mesmo id que a extensão do pi grava como `sessao` nos eventos. */
	readonly id: string;
	/** Quando o turno fecha. Rejeita se o adaptador ou o pi morrem no meio. */
	prompt(texto: string): Promise<ParadaAcp>;
	cancelar(): Promise<void>;
	trocarModelo(modelo: Modelo): Promise<void>;
	/** O modelo que a sessão usa (o do pi, depois do `session/new` e de cada troca). */
	modelo(): Modelo | undefined;
	/** Encerra o adaptador e o pi dele, sem deixar processo. */
	fechar(): Promise<void>;
}

export type PedidoDeAdaptador = {
	cwd: string;
	/** O ambiente do processo do adaptador (o pi herda dele): já sem a chave da Gemini API. */
	env: Record<string, string>;
	modelo?: Modelo;
	/** O raciocínio da sessão (`thought_level` do pi-acp): baixo, médio ou alto. Se o modelo não o tem, a sessão fica como o pi a deixou. */
	raciocinio?: Raciocinio;
	/** O vídeo da sessão: o adaptador o grava na sessão do pi, que é de onde a extensão o lê. */
	slug?: string;
	aoAtualizar(u: AtualizacaoAcp): void;
	/** O adaptador saiu sem ser pedido. */
	aoSair(motivo: string): void;
};

export type Raciocinio = keyof typeof NIVEL_DO_PI;

export type CriarAdaptador = (pedido: PedidoDeAdaptador) => Promise<ProcessoAcp>;

export class ErroDoAdaptador extends Error {
	override name = 'ErroDoAdaptador';
}

// O ambiente

/** Variáveis que carregam credencial de serviço pago do Estúdio e não podem chegar ao pi. */
const SEGREDO_DO_ESTUDIO = /gemini|^GOOGLE_API_KEY$/i;

/** O ambiente do pi: o do Estúdio sem a chave da Gemini API (a geração de voz roda no Estúdio, nunca no processo do agente). */
export function ambienteDoPi(base: Record<string, string | undefined>, extras: Record<string, string> = {}): Record<string, string> {
	const env: Record<string, string> = {};
	for (const [nome, valor] of Object.entries(base)) if (valor !== undefined && !SEGREDO_DO_ESTUDIO.test(nome)) env[nome] = valor;
	for (const [nome, valor] of Object.entries(extras)) if (!SEGREDO_DO_ESTUDIO.test(nome)) env[nome] = valor;
	return env;
}

// O processo

const AQUI = dirname(fileURLToPath(import.meta.url));
/** O `pi` que carrega a extensão do harness (`HARNESS_EXTENSAO`) além do que o pi do usuário já carrega. */
export const PI_DO_ESTUDIO = join(AQUI, 'pi-do-estudio.sh');
export const VARIAVEL_DA_EXTENSAO = 'HARNESS_EXTENSAO';
export const VARIAVEL_DO_PI = 'PI_BIN';
export const VARIAVEL_DA_SESSAO = 'HARNESS_SESSAO_PI';
const TIPO_DA_ENTRADA = 'video-harness';

/**
 * A extensão do pi guarda o vídeo da sessão numa entrada `video-harness` e a lê em `session_start`; o jeito de escolher um vídeo
 * é o comando `/video continuar`, que o pi-acp não fecha (o turno fica aberto para sempre). Então a ponte escreve a sessão do pi
 * já com a entrada: um arquivo com o cabeçalho e essa entrada, que o `pi-do-estudio.sh` entrega ao pi em `--session`.
 */
export function semearSessao({slug, cwd, pasta}: {slug: string; cwd: string; pasta: string}): {arquivo: string; id: string} {
	const id = randomUUID();
	const agora = new Date().toISOString();
	mkdirSync(pasta, {recursive: true});
	const arquivo = join(pasta, `${agora.replace(/[:.]/g, '-')}_${id}.jsonl`);
	const linhas = [
		{type: 'session', version: 3, id, timestamp: agora, cwd},
		{type: 'custom', customType: TIPO_DA_ENTRADA, data: {slug}, id: id.slice(0, 8), parentId: null, timestamp: agora},
	];
	writeFileSync(arquivo, `${linhas.map((l) => JSON.stringify(l)).join('\n')}\n`);
	return {arquivo, id};
}

export const pastaPadraoDasSessoes = (): string => join(process.env.XDG_STATE_HOME ?? join(homedir(), '.local', 'state'), 'estudio', 'sessoes');

/** O arquivo de entrada do pi-acp instalado (o pacote não tem `exports`, então `dist/index.js` resolve direto). */
export function entradaDoPiAcp(): string {
	const caminho = join(AQUI, '..', '..', 'node_modules', 'pi-acp', 'dist', 'index.js');
	if (!existsSync(caminho)) throw new ErroDoAdaptador(`pi-acp não está instalado (${caminho}); rode \`bun install\` em harness/estudio.`);
	return caminho;
}

const vivo = (pid: number) => existsSync(`/proc/${pid}`) && !readFileSync(`/proc/${pid}/stat`, 'utf8').includes(') Z');

export function descendentes(pid: number): number[] {
	const r = spawnSync('pgrep', ['-P', String(pid)], {encoding: 'utf8'});
	return r.stdout
		.split('\n')
		.filter(Boolean)
		.map(Number)
		.flatMap((f) => [f, ...descendentes(f)]);
}

const modeloDeTexto = (id: string): Modelo => {
	const i = id.indexOf('/');
	return i < 0 ? {provedor: 'desconhecido', id} : {provedor: id.slice(0, i), id: id.slice(i + 1)};
};
const textoDoModelo = (m: Modelo) => `${m.provedor}/${m.id}`;

export type OpcoesDoAdaptadorReal = {
	/** O comando do adaptador. Sem ele, o pi-acp deste pacote, no mesmo runtime (Bun ou Node) do Estúdio. */
	comando?: string[];
	/** A extensão do harness (`harness/pi/index.ts`), que o `pi-do-estudio.sh` carrega com `-e`. */
	extensao: string;
	/** Variáveis a mais para o adaptador e o pi (nos testes: o diretório de agente e o provedor falso). */
	extras?: Record<string, string>;
	/** Onde guardar as sessões do pi que a ponte semeia. */
	pastaDasSessoes?: string;
	/** Quanto esperar o `initialize` e o `session/new` (o pi sobe a cada sessão). */
	esperaMs?: number;
};

/** O que interessa de `configOptions` do pi-acp: o id de cada opção e os valores que ela aceita. */
type OpcoesDeConfiguracao = {id: string; options?: {value: string}[]}[];

const dorme = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

const comEspera = <T>(p: Promise<T>, ms: number, onde: string): Promise<T> => {
	let timer: ReturnType<typeof setTimeout>;
	return Promise.race([p, new Promise<never>((_, rej) => (timer = setTimeout(() => rej(new ErroDoAdaptador(`tempo esgotado (${ms} ms) em ${onde}`)), ms)))]).finally(() => clearTimeout(timer));
};

/** O adaptador de verdade: `pi-acp` como processo filho, falando ACP por stdin/stdout. */
export function adaptadorReal(opcoes: OpcoesDoAdaptadorReal): CriarAdaptador {
	const {extensao, extras = {}, esperaMs = 60_000} = opcoes;
	return async (pedido) => {
		const comando = opcoes.comando ?? [process.execPath, entradaDoPiAcp()];
		const semente = pedido.slug ? semearSessao({slug: pedido.slug, cwd: pedido.cwd, pasta: opcoes.pastaDasSessoes ?? pastaPadraoDasSessoes()}) : undefined;
		const env = ambienteDoPi(pedido.env, {PI_ACP_PI_COMMAND: PI_DO_ESTUDIO, [VARIAVEL_DA_EXTENSAO]: extensao, [VARIAVEL_DA_ORIGEM]: 'estudio', ...(semente && {[VARIAVEL_DA_SESSAO]: semente.arquivo}), ...extras});
		const filho = spawn(comando[0]!, comando.slice(1), {cwd: pedido.cwd, env, stdio: ['pipe', 'pipe', 'pipe']});
		const saiu = new Promise<number | null>((resolver) => {
			if (filho.exitCode !== null || filho.signalCode !== null) return resolver(filho.exitCode);
			filho.once('exit', (codigo) => resolver(codigo));
		});
		let erroDoAdaptador = '';
		filho.stderr.on('data', (b: Buffer) => {
			erroDoAdaptador = (erroDoAdaptador + b).slice(-2000);
		});
		filho.stdin.on('error', () => {}); // escrever num adaptador que já saiu: o `aoSair` conta

		let fechando = false;
		void saiu.then((codigo) => {
			if (!fechando) pedido.aoSair(`o adaptador saiu (código ${codigo})${erroDoAdaptador.trim() ? `: ${erroDoAdaptador.trim()}` : ''}`);
		});
		const falhouAoSubir = new Promise<never>((_, rejeitar) => filho.once('error', (erro) => rejeitar(new ErroDoAdaptador(`não consegui iniciar o adaptador: ${erro.message}`))));
		falhouAoSubir.catch(() => {});

		const stream = ndJsonStream(Writable.toWeb(filho.stdin) as WritableStream<Uint8Array>, Readable.toWeb(filho.stdout) as ReadableStream<Uint8Array>);

		let sessionId = '';
		const app = client({name: 'estudio'})
			.onNotification(methods.client.session.update, ({params}) => {
				if (sessionId && params.sessionId !== sessionId) return;
				pedido.aoAtualizar(params.update as unknown as AtualizacaoAcp);
			})
			// O pi-acp não pede permissão para as ferramentas (a barreira é o gancho da extensão); um pedido que chegue é de uma
			// janela da extensão (`confirm`, `select`) e fica sem resposta humana: cancela.
			.onRequest(methods.client.session.requestPermission, () => ({outcome: {outcome: 'cancelled' as const}}));
		const conexao = app.connect(stream);
		const ag = conexao.agent;
		let modelo: Modelo | undefined;
		/** As opções de configuração que o pi-acp disse por último: os níveis de raciocínio dependem do modelo. */
		let opcoesDoPi: OpcoesDeConfiguracao | undefined;

		const encerrar = async () => {
			fechando = true;
			const filhos = filho.pid ? descendentes(filho.pid) : [];
			try {
				conexao.close();
			} catch {}
			try {
				filho.stdin.end();
			} catch {}
			const terminou = (ms: number) => Promise.race([saiu.then(() => true), dorme(ms).then(() => false)]);
			if (!(await terminou(4000))) {
				filho.kill('SIGTERM');
				if (!(await terminou(4000))) {
					filho.kill('SIGKILL');
					await saiu;
				}
			}
			await dorme(300);
			for (const f of filhos) if (vivo(f)) process.kill(f, 'SIGKILL'); // o pi que o adaptador abriu e não fechou
		};

		try {
			await comEspera(
				Promise.race([ag.request(methods.agent.initialize, {protocolVersion: PROTOCOL_VERSION, clientCapabilities: {}, clientInfo: {name: 'estudio', version: '0.1.0'}}), falhouAoSubir]),
				esperaMs,
				'initialize',
			);
			const nova = (await comEspera(ag.request(methods.agent.session.new, {cwd: pedido.cwd, mcpServers: []}), esperaMs, 'session/new')) as {
				sessionId: string;
				models?: {currentModelId?: string};
				configOptions?: OpcoesDeConfiguracao;
			};
			sessionId = nova.sessionId;
			opcoesDoPi = nova.configOptions;
			if (nova.models?.currentModelId) modelo = modeloDeTexto(nova.models.currentModelId);
		} catch (erro) {
			await encerrar();
			const msg = erro instanceof Error ? erro.message : String(erro);
			throw new ErroDoAdaptador(`não abriu a sessão do pi: ${msg}${erroDoAdaptador.trim() ? ` (${erroDoAdaptador.trim()})` : ''}`);
		}

		const configurar = async (configId: string, value: string) => {
			const r = (await ag.request(methods.agent.session.setConfigOption, {sessionId, configId, value} as never)) as {configOptions?: OpcoesDeConfiguracao} | null;
			if (r?.configOptions) opcoesDoPi = r.configOptions;
		};
		const trocar = async (m: Modelo) => {
			await configurar('model', textoDoModelo(m));
			modelo = m;
		};
		if (pedido.modelo) {
			try {
				await trocar(pedido.modelo);
			} catch (erro) {
				await encerrar();
				throw new ErroDoAdaptador(`o pi não aceitou o modelo ${textoDoModelo(pedido.modelo)}: ${erro instanceof Error ? erro.message : String(erro)}`);
			}
		}
		// O raciocínio vem depois do modelo: os níveis que existem são os do modelo. Um modelo sem aquele nível (um que não raciocina) fica como está.
		if (pedido.raciocinio) {
			const nivel = NIVEL_DO_PI[pedido.raciocinio];
			const existe = opcoesDoPi?.find((o) => o.id === 'thought_level')?.options?.some((o) => o.value === nivel);
			if (existe) {
				try {
					await configurar('thought_level', nivel);
				} catch (erro) {
					await encerrar();
					throw new ErroDoAdaptador(`o pi não aceitou o raciocínio ${nivel}: ${erro instanceof Error ? erro.message : String(erro)}`);
				}
			}
		}

		return {
			id: sessionId,
			async prompt(texto) {
				const r = (await ag.request(methods.agent.session.prompt, {sessionId, prompt: [{type: 'text', text: texto}]})) as {stopReason: ParadaAcp};
				return r.stopReason;
			},
			async cancelar() {
				await ag.notify(methods.agent.session.cancel, {sessionId});
			},
			trocarModelo: trocar,
			modelo: () => modelo,
			fechar: encerrar,
		};
	};
}
