import {appendFileSync, closeSync, existsSync, openSync, readFileSync, rmSync, statSync, writeSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ErroEsquema, interpretarEvento, type Evento, type EventoNovo} from './esquemas';
import {reduzir, type Legado, type VideoEstado} from './estado';
import {ErroRegra, podeAnexar} from './regras';

/** A raiz do repositório (este arquivo está em harness/core). Os testes passam outra. */
export const RAIZ_PADRAO = fileURLToPath(new URL('../../', import.meta.url));

export type Opcoes = {
	raiz?: string;
	/** Relógio, para os testes. */
	agora?: () => Date;
	/** Quanto esperar a trava de outro processo antes de desistir. */
	esperaMs?: number;
};

export class ErroTrava extends Error {
	override name = 'ErroTrava';
}

const SLUG = /^[A-Za-z0-9_][A-Za-z0-9_-]*$/;

function pastaDoVideo(slug: string, raiz: string): string {
	if (!SLUG.test(slug)) throw new Error(`slug inválido: "${slug}" (use letras, números, "-" e "_")`);
	return join(raiz, 'src', 'videos', slug);
}

export function caminhoDoHistorico(slug: string, raiz = RAIZ_PADRAO): string {
	return join(pastaDoVideo(slug, raiz), 'historico.jsonl');
}

export function temHistorico(slug: string, raiz = RAIZ_PADRAO): boolean {
	return existsSync(caminhoDoHistorico(slug, raiz));
}

/** Lê o histórico. Sem arquivo: `[]` (veja `temHistorico` e `carregar`). Linha ruim: erro que diz qual. */
export function ler(slug: string, raiz = RAIZ_PADRAO): Evento[] {
	const arquivo = caminhoDoHistorico(slug, raiz);
	if (!existsSync(arquivo)) return [];
	const linhas = readFileSync(arquivo, 'utf8').split('\n');
	const eventos: Evento[] = [];
	linhas.forEach((linha, i) => {
		if (linha.trim() === '') return;
		const onde = `${arquivo}:${i + 1}`;
		let json: unknown;
		try {
			json = JSON.parse(linha);
		} catch {
			throw new ErroEsquema(`${onde}: a linha não é JSON (uma escrita interrompida deixa a última linha pela metade)`);
		}
		eventos.push(interpretarEvento(json, onde));
	});
	return eventos;
}

/** O estado do vídeo, ou `Legado` quando ele não tem histórico. */
export function carregar(slug: string, raiz = RAIZ_PADRAO): VideoEstado {
	if (!temHistorico(slug, raiz)) return {legado: true, slug} satisfies Legado;
	return reduzir(ler(slug, raiz), slug);
}

// Trava

type Trava = {liberar(): void};

function vivo(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (erro) {
		return (erro as NodeJS.ErrnoException).code === 'EPERM'; // existe, mas é de outro usuário
	}
}

function dorme(ms: number): void {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

const IDADE_MINIMA_SEM_PID_MS = 1000;

function mtimeOuAgora(arquivo: string): number {
	try {
		return statSync(arquivo).mtimeMs;
	} catch {
		return Date.now();
	}
}

function pidDaTrava(arquivo: string): number | undefined {
	try {
		const pid = Number.parseInt(readFileSync(arquivo, 'utf8'), 10);
		return Number.isInteger(pid) && pid > 0 ? pid : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Cria `.trava` com o pid (criação exclusiva). Uma trava de pid morto é de um processo que caiu: é recolhida.
 * Recolher confere de novo o pid antes de apagar, mas dois processos recolhendo ao mesmo tempo ainda podem se pisar:
 * a trava vale entre o Estúdio e o terminal, não contra um adversário.
 */
export function travar(slug: string, {raiz = RAIZ_PADRAO, esperaMs = 2000}: Opcoes = {}): Trava {
	const arquivo = join(pastaDoVideo(slug, raiz), '.trava');
	const limite = Date.now() + esperaMs;
	for (;;) {
		try {
			const fd = openSync(arquivo, 'wx');
			writeSync(fd, String(process.pid));
			closeSync(fd);
			return {
				liberar() {
					if (pidDaTrava(arquivo) === process.pid) rmSync(arquivo, {force: true});
				},
			};
		} catch (erro) {
			const codigo = (erro as NodeJS.ErrnoException).code;
			if (codigo === 'ENOENT') throw new Error(`a pasta do vídeo não existe: ${pastaDoVideo(slug, raiz)}`);
			if (codigo !== 'EEXIST') throw erro;
		}
		const dono = pidDaTrava(arquivo);
		// Sem pid legível: ou o dono acabou de criar e ainda não escreveu, ou caiu no meio. Dá um instante antes de recolher.
		const recente = dono === undefined && Date.now() - mtimeOuAgora(arquivo) < IDADE_MINIMA_SEM_PID_MS;
		if (!recente && (dono === undefined || !vivo(dono))) {
			if (pidDaTrava(arquivo) === dono) rmSync(arquivo, {force: true}); // trava de quem caiu
			continue;
		}
		if (Date.now() >= limite) {
			throw new ErroTrava(`o vídeo ${slug} está aberto em outro processo${dono ? ` (pid ${dono})` : ''}; feche-o ou espere.`);
		}
		dorme(25);
	}
}

/**
 * O único jeito de escrever no histórico. Atribui `seq` (o seguinte ao último do arquivo) e `em`, recusa o que a regra
 * recusa (`portao_aprovado` de agente) e o que deixaria o histórico impossível, e anexa uma linha. Devolve o evento.
 */
export function anexar(slug: string, entrada: EventoNovo, opcoes: Opcoes = {}): Evento {
	const raiz = opcoes.raiz ?? RAIZ_PADRAO;
	const veredito = podeAnexar(entrada);
	if (!veredito.ok) throw new ErroRegra(veredito.motivo);

	const trava = travar(slug, opcoes);
	try {
		const anteriores = ler(slug, raiz);
		const seq = (anteriores[anteriores.length - 1]?.seq ?? 0) + 1;
		const em = (opcoes.agora?.() ?? new Date()).toISOString();
		const evento = interpretarEvento({...entrada, seq, em}, `evento ${entrada.tipo}`);
		reduzir([...anteriores, evento], slug); // lança ErroHistorico se o evento não cabe neste histórico
		appendFileSync(caminhoDoHistorico(slug, raiz), `${JSON.stringify(evento)}\n`);
		return evento;
	} finally {
		trava.liberar();
	}
}
