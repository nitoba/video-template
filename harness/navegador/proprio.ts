/**
 * O navegador próprio do terminal: quando o pi não foi aberto pelo Estúdio (sem `HARNESS_NAVEGADOR`), a ferramenta sobe um
 * processo Bun (`bun/processo-proprio.ts`) com um Chrome headless, o mesmo bloqueio de escrita e o mesmo perfil persistente.
 * O pi roda em Node e o `Bun.WebView` só existe no Bun, por isso um processo à parte, que fala o protocolo de `servidor.ts`.
 *
 * O processo escreve uma linha JSON (`{endereco, token}`) assim que escuta, e sai quando o stdin fecha: se o pi morrer, ele vai junto.
 */
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ClienteDoNavegador} from './cliente';
import {ErroDoNavegadorDeCaptura, type NavegadorDeCaptura} from './protocolo';

const PROCESSO = fileURLToPath(new URL('./bun/processo-proprio.ts', import.meta.url));

export type NavegadorProprio = {navegador: NavegadorDeCaptura; pid: number | undefined; fechar(): Promise<void>};

export type OpcoesDoProprio = {
	raiz: string;
	sinal?: AbortSignal;
	/** O comando do Bun. Padrão: o próprio executável, se este processo é Bun; senão `bun` do PATH. */
	bun?: string;
	/** Variáveis a mais para o processo (o perfil e o Chrome, nos testes). */
	env?: Record<string, string>;
	/** Quanto esperar o processo escutar. */
	esperaMs?: number;
	/** Um script no lugar de `bun/processo-proprio.ts` (testes). */
	script?: string;
};

export async function abrirNavegadorProprio(o: OpcoesDoProprio): Promise<NavegadorProprio> {
	const comando = o.bun ?? (process.versions.bun ? process.execPath : 'bun');
	const script = o.script ?? PROCESSO;
	if (!existsSync(script)) throw new ErroDoNavegadorDeCaptura('erro', `Não achei ${script}.`);
	const filho = spawn(comando, [script], {cwd: o.raiz, stdio: ['pipe', 'pipe', 'pipe'], env: {...process.env, ...o.env}});

	let erroDoProcesso = '';
	filho.stderr.on('data', (b: Buffer) => {
		erroDoProcesso = (erroDoProcesso + b).slice(-1500);
	});
	filho.stdin.on('error', () => {});
	const saiu = new Promise<number | null>((resolver) => {
		if (filho.exitCode !== null) return resolver(filho.exitCode);
		filho.once('exit', (codigo) => resolver(codigo));
	});

	const encerrarProcesso = async (): Promise<void> => {
		if (filho.exitCode !== null || filho.signalCode !== null) return;
		try {
			filho.stdin.end();
		} catch {}
		const terminou = (ms: number) => Promise.race([saiu.then(() => true), new Promise<false>((r) => setTimeout(() => r(false), ms))]);
		if (await terminou(10_000)) return; // dá tempo de o Chrome gravar o perfil (Browser.close) antes de sair
		filho.kill('SIGTERM');
		if (await terminou(3000)) return;
		filho.kill('SIGKILL');
		await saiu;
	};

	const linha = await new Promise<string>((resolver, rejeitar) => {
		let acumulado = '';
		const prazo = setTimeout(() => rejeitar(new ErroDoNavegadorDeCaptura('erro', `O navegador próprio não respondeu em ${(o.esperaMs ?? 20_000) / 1000} s.`)), o.esperaMs ?? 20_000);
		filho.stdout.on('data', (b: Buffer) => {
			acumulado += b;
			const fim = acumulado.indexOf('\n');
			if (fim >= 0) {
				clearTimeout(prazo);
				resolver(acumulado.slice(0, fim));
			}
		});
		void saiu.then((codigo) => {
			clearTimeout(prazo);
			rejeitar(new ErroDoNavegadorDeCaptura('erro', `O navegador próprio saiu (código ${codigo})${erroDoProcesso.trim() ? `: ${erroDoProcesso.trim()}` : ''}.`));
		});
		filho.once('error', (erro) => {
			clearTimeout(prazo);
			rejeitar(new ErroDoNavegadorDeCaptura('erro', `Não consegui iniciar o ${comando}: ${erro.message}`));
		});
	}).catch(async (erro) => {
		await encerrarProcesso();
		throw erro;
	});

	let anuncio: {endereco: string; token: string};
	try {
		anuncio = JSON.parse(linha) as {endereco: string; token: string};
	} catch {
		await encerrarProcesso();
		throw new ErroDoNavegadorDeCaptura('erro', `O navegador próprio disse algo ilegível: ${linha.slice(0, 200)}`);
	}
	const cliente = new ClienteDoNavegador(anuncio.endereco, anuncio.token, {sinal: o.sinal});
	return {
		navegador: cliente,
		pid: filho.pid,
		async fechar() {
			// O processo fecha o Chrome pelo `Browser.close` (guarda cookie e localStorage) quando recebe `encerrar` ou o fim do stdin.
			await cliente.encerrar().catch(() => {});
			await encerrarProcesso();
		},
	};
}

/** Onde o processo próprio mora (o teste de integração o usa). */
export const CAMINHO_DO_PROCESSO_PROPRIO = join(PROCESSO);
