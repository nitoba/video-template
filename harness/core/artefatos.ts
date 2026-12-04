import {createHash} from 'node:crypto';
import {closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import type {Artefato, Fase} from './esquemas';
import type {Estado, PortaoEstado} from './estado';

/** sha256 do arquivo, lido em blocos (os MP4 são grandes). Lança se o arquivo não existe. */
export function hashArquivo(caminho: string): string {
	const hash = createHash('sha256');
	const bloco = Buffer.allocUnsafe(1 << 20);
	const fd = openSync(caminho, 'r');
	try {
		for (let n = readSync(fd, bloco, 0, bloco.length, null); n > 0; n = readSync(fd, bloco, 0, bloco.length, null)) {
			hash.update(bloco.subarray(0, n));
		}
	} finally {
		closeSync(fd);
	}
	return hash.digest('hex');
}

export const AUSENTE = 'ausente';

/** O hash de um caminho relativo à raiz do repositório; arquivo que sumiu vira `ausente` (também é uma mudança). */
export function hasherDoDisco(raiz: string): (caminho: string) => string {
	return (caminho) => {
		try {
			return hashArquivo(join(raiz, caminho));
		} catch (erro) {
			if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return AUSENTE;
			throw erro;
		}
	};
}

export function artefatoDe(raiz: string, caminho: string): Artefato {
	return {caminho, hash: hasherDoDisco(raiz)(caminho)};
}

/**
 * Marca como `vencido` o portão aprovado cujo artefato mudou desde a aprovação. É um aviso: nada é bloqueado.
 * Um `vencido` cujo arquivo voltou a ser o aprovado volta a `aprovado`.
 */
export function verificar(estado: Estado, hash: (caminho: string) => string): Estado {
	const portoes: Estado['portoes'] = {};
	for (const [fase, portao] of Object.entries(estado.portoes) as [Fase, PortaoEstado][]) {
		portoes[fase] = reverificar(portao, hash);
	}
	return {...estado, portoes};
}

function reverificar(portao: PortaoEstado, hash: (caminho: string) => string): PortaoEstado {
	const aprovado = portao.situacao === 'aprovado' ? portao.artefato : portao.situacao === 'vencido' ? portao.aprovado : undefined;
	if (!aprovado) return portao;
	const atual = hash(aprovado.caminho);
	return atual === aprovado.hash
		? {situacao: 'aprovado', pedido: portao.pedido, artefato: aprovado}
		: {situacao: 'vencido', pedido: portao.pedido, aprovado, atual};
}

// O que cada aprovação viu

/** Dentro de `src/videos/<slug>/`: uma cópia por hash aprovado, para "Ver diferença" mostrar o antes. Só o core escreve (`ARQUIVOS_DO_CORE`). */
export const PASTA_DOS_APROVADOS = '.aprovados';
/** Acima disto, ou em formato binário (MP4, imagem), não há cópia: o hash basta e a diferença de linhas não diria nada. */
const COPIA_MAXIMA_DO_APROVADO = 2 << 20;
const BINARIO = /\.(mp4|mov|webm|mkv|wav|mp3|m4a|png|jpe?g|webp|gif|zip|ttf|woff2?)$/i;

const caminhoDoAprovado = (raiz: string, slug: string, hash: string) => join(raiz, 'src', 'videos', slug, PASTA_DOS_APROVADOS, hash);

/** Guarda o conteúdo que acabou de ser aprovado, se for texto de tamanho razoável. Devolve se guardou (ou se já estava guardado). */
export function guardarAprovado(raiz: string, slug: string, artefato: Artefato): boolean {
	if (!/^[0-9a-f]{64}$/.test(artefato.hash) || BINARIO.test(artefato.caminho)) return false;
	const destino = caminhoDoAprovado(raiz, slug, artefato.hash);
	if (existsSync(destino)) return true;
	const origem = join(raiz, artefato.caminho);
	if (statSync(origem).size > COPIA_MAXIMA_DO_APROVADO) return false;
	const dados = readFileSync(origem);
	if (createHash('sha256').update(dados).digest('hex') !== artefato.hash) return false; // mudou entre o pedido e agora: não guardo o que ninguém viu
	mkdirSync(join(raiz, 'src', 'videos', slug, PASTA_DOS_APROVADOS), {recursive: true});
	writeFileSync(destino, dados);
	return true;
}

/** O texto que tinha o hash aprovado, ou `undefined` se não foi guardado (aprovação anterior a esta cópia, binário, grande). Confere o hash ao ler. */
export function lerAprovado(raiz: string, slug: string, hash: string): string | undefined {
	if (!/^[0-9a-f]{64}$/.test(hash)) return undefined;
	try {
		const dados = readFileSync(caminhoDoAprovado(raiz, slug, hash));
		return createHash('sha256').update(dados).digest('hex') === hash ? dados.toString('utf8') : undefined;
	} catch {
		return undefined;
	}
}
