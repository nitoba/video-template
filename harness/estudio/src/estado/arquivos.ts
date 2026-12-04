// Os arquivos que as telas mostram: o render do player, as imagens do feed, o texto do tratamento. Uma interface
// pequena para a ponte de roteiro poder entregar arquivos de exemplo sem tocar no disco do vídeo, e a real, do disco.
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {isAbsolute, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {lerAprovado} from '../../../core/artefatos';
import type {Abreviacao} from '../dados/moldura';
import {interpretar, Timeline} from '../../../core/esquemas';
import type {DadosDoVideo, MarcaDoVideo} from '../componentes/midia/tipos';

/** A raiz do repositório do template (onde ficam `src/videos/` e `out/`). */
export const RAIZ_DO_REPOSITORIO = fileURLToPath(new URL('../../../../', import.meta.url));

export interface Arquivos {
	existe(caminho: string): boolean;
	texto(caminho: string): string | undefined;
	/** Caminho absoluto de uma imagem que o `<img>` abre, ou `undefined`. */
	imagem(caminho: string): string | undefined;
	/** Caminho absoluto de um MP4 que o player abre. */
	video(caminho: string): string | undefined;
	/** Uma miniatura do quadro `quadro` do render (o feed e os achados). */
	quadro(slug: string, quadro: number): string | undefined;
	marcas(slug: string): MarcaDoVideo[];
	/** O fps e o total de quadros do vídeo, da `timeline.json` dele (a mesma conta do `conferir`); `undefined` sem timeline legível. */
	dadosDoVideo(slug: string): DadosDoVideo | undefined;
	abreviacoes(item: string): Abreviacao[];
	/** O texto que o arquivo tinha quando o hash era `hash` (para a diferença de uma aprovação vencida); o Estúdio só o tem se a ponte souber. */
	antes(caminho: string, hash: string): string | undefined;
	/** Os ids das marcas do template (`src/brands/index.ts`), para o diálogo de novo vídeo. */
	idsDeMarca?(): string[];
}

const absoluto = (raiz: string, caminho: string) => (isAbsolute(caminho) ? caminho : join(raiz, caminho));
const EXTENSAO_DE_IMAGEM = /\.(png|jpe?g|webp)$/i;

export function arquivosDoDisco(raiz: string = RAIZ_DO_REPOSITORIO): Arquivos {
	return {
		existe: (c) => existsSync(absoluto(raiz, c)),
		texto(c) {
			const a = absoluto(raiz, c);
			return existsSync(a) ? readFileSync(a, 'utf8') : undefined;
		},
		imagem: (c) => (EXTENSAO_DE_IMAGEM.test(c) && existsSync(absoluto(raiz, c)) ? absoluto(raiz, c) : undefined),
		video: (c) => (/\.mp4$/i.test(c) && existsSync(absoluto(raiz, c)) ? absoluto(raiz, c) : undefined),
		quadro: () => undefined,
		marcas: (slug) => marcasDaTimeline(raiz, slug),
		dadosDoVideo: (slug) => dadosDaTimeline(raiz, slug),
		abreviacoes: () => [],
		antes: (caminho, hash) => antesDoAprovado(raiz, caminho, hash),
		idsDeMarca: () => marcasDoTemplate(raiz),
	};
}

/** A timeline do vídeo, ou `undefined` se não existe ou não passa no esquema (o player segue sem marcos nem duração). */
function timelineLegivel(raiz: string, slug: string) {
	try {
		const arquivo = join(raiz, 'src', 'videos', slug, 'timeline.json');
		return existsSync(arquivo) ? interpretar(Timeline, JSON.parse(readFileSync(arquivo, 'utf8')), `${slug}/timeline.json`) : undefined;
	} catch {
		return undefined;
	}
}

/** Os marcos da timeline, em segundos: o tempo do marco é em batidas, `quadro = marco * beat`. */
function marcasDaTimeline(raiz: string, slug: string): MarcaDoVideo[] {
	const t = timelineLegivel(raiz, slug);
	return Object.entries(t?.marks ?? {}).map(([id, batida]) => ({id, rotulo: id, tempo: (batida * t!.beat) / t!.fps}));
}

function dadosDaTimeline(raiz: string, slug: string): DadosDoVideo | undefined {
	const t = timelineLegivel(raiz, slug);
	const quadros = (t?.scenes ?? []).reduce((soma, c) => soma + c.duration, 0);
	return t && quadros > 0 ? {fps: t.fps, quadros} : undefined;
}

/** O que a aprovação viu: o core guarda uma cópia por hash em `src/videos/<slug>/.aprovados/`. O vídeo vem do caminho; sem ele, procura em todos. */
function antesDoAprovado(raiz: string, caminho: string, hash: string): string | undefined {
	const doCaminho = /^src\/videos\/([^/]+)\//.exec(caminho)?.[1];
	if (doCaminho) {
		const achado = lerAprovado(raiz, doCaminho, hash);
		if (achado !== undefined) return achado;
	}
	try {
		for (const slug of readdirSync(join(raiz, 'src', 'videos'))) {
			const achado = lerAprovado(raiz, slug, hash);
			if (achado !== undefined) return achado;
		}
	} catch {
		// sem src/videos
	}
	return undefined;
}

/** Os ids de `BRANDS = {agrotrace, pectrace}` em `src/brands/index.ts`, como o `bun run novo` os lê. */
export function marcasDoTemplate(raiz: string = RAIZ_DO_REPOSITORIO): string[] {
	try {
		const texto = readFileSync(join(raiz, 'src', 'brands', 'index.ts'), 'utf8');
		return (/BRANDS = \{([^}]*)\}/.exec(texto)?.[1] ?? '').split(',').map((x) => x.trim().split(':')[0]!.trim()).filter((x) => /^[a-z][\w-]*$/i.test(x));
	} catch {
		return [];
	}
}

/** O disco, com arquivos de exemplo por cima: o que está em `virtuais` vale no lugar do disco. */
export function arquivosComExemplos(base: Arquivos, virtuais: Partial<Arquivos> & {textos?: Record<string, string>; videos?: Record<string, string>; imagens?: Record<string, string>}): Arquivos {
	const {textos = {}, videos = {}, imagens = {}, ...funcoes} = virtuais;
	return {
		...base,
		existe: (c) => c in textos || c in videos || c in imagens || base.existe(c),
		texto: (c) => textos[c] ?? base.texto(c),
		imagem: (c) => imagens[c] ?? base.imagem(c),
		video: (c) => videos[c] ?? base.video(c),
		...funcoes,
	};
}

/** Sem nada: nenhum arquivo existe. A galeria de estados de erro usa. */
export const semArquivos: Arquivos = {existe: () => false, texto: () => undefined, imagem: () => undefined, video: () => undefined, quadro: () => undefined, marcas: () => [], dadosDoVideo: () => undefined, abreviacoes: () => [], antes: () => undefined};
