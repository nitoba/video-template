import {basename} from 'node:path';
import type {Achado, Alvo, ElementoDoJsx} from '../core/esquemas';

/** Onde, no código, um elemento foi escrito: o que o `data-src` do plugin diz, mais o nome do componente ou da tag. */
export type Elemento = ElementoDoJsx;

/** O que a página devolve para um ponto: o elemento que o `elementFromPoint` achou e os JSX que o desenharam, do mais fundo ao mais alto. */
export type PontoDaPagina = {
	tag: string;
	/** `canvas`, `video`, `img` ou `svg` quando o ponto cai em conteúdo que não é DOM de texto. */
	desenho: string | null;
	/** `html` ou `body`: o ponto não caiu em nada desenhado. */
	vazio: boolean;
	cadeia: {src: string; componente: string | null}[];
};

export type PontoResolvido = {
	/** O JSX que o agente deve editar: o mais fundo dentro de `src/videos/<slug>/`; sem ele, o mais fundo de todos. */
	elemento: Elemento | null;
	/** O mais fundo de todos (o primeiro `data-src` subindo do ponto), que pode estar no kit. */
	maisFundo: Elemento | null;
	/** Toda a cadeia de JSX, do mais fundo ao mais alto. */
	cadeia: Elemento[];
	tag: string;
	desenho: string | null;
	/** O ponto caiu em `html` ou `body`: não há nada desenhado ali. */
	vazio: boolean;
	/** O ponto em pixels da composição, já convertido quando veio como fração. */
	pixel: {x: number; y: number};
};

/** `src/videos/x/Video.tsx:142:7` + `CardValidacao` viram um `Elemento`. Devolve `null` se o texto não é um `data-src`. */
export function lerFonte(src: string, componente: string | null): Elemento | null {
	const m = /^(.+):(\d+):(\d+)$/.exec(src);
	if (!m) return null;
	return {arquivo: m[1] ?? '', linha: Number(m[2]), coluna: Number(m[3]), componente: componente ?? '?'};
}

/** A página diz o ponto; o core escolhe o elemento. O que o vídeo tem de seu (`src/videos/<slug>/`) vence o kit: é lá que o agente mexe. */
export function resolverPonto(ponto: PontoDaPagina, slug: string, pixel = {x: 0, y: 0}): PontoResolvido {
	const cadeia = ponto.cadeia.map((c) => lerFonte(c.src, c.componente)).filter((e): e is Elemento => e !== null);
	const doVideo = cadeia.find((e) => e.arquivo.startsWith(`src/videos/${slug}/`));
	return {elemento: doVideo ?? cadeia[0] ?? null, maisFundo: cadeia[0] ?? null, cadeia, tag: ponto.tag, desenho: ponto.desenho, vazio: ponto.vazio, pixel};
}

/** `Video.tsx:142, <CardValidacao>`. */
export function descreverElemento(e: Elemento): string {
	return `${basename(e.arquivo)}:${e.linha}, \`<${e.componente}>\``;
}

/** O alvo de um comentário como o agente o lê: `Video.tsx:142, <CardValidacao>, quadro 126, marco clock7` (sem o elemento, só o quadro e o marco). */
export function descreverAlvo(alvo: Alvo): string {
	return [alvo.elemento && descreverElemento(alvo.elemento), `quadro ${alvo.quadro}`, alvo.marco && `marco ${alvo.marco}`].filter(Boolean).join(', ');
}

/** Para o agente: onde o ponto cai, sem o ruído de quem chamou. A cadeia sai com no máximo 6 níveis. */
export function textoDoPonto(r: PontoResolvido, quadro: number): string {
	const ponto = `o ponto (${Math.round(r.pixel.x)}, ${Math.round(r.pixel.y)})`;
	if (!r.elemento) {
		const o = r.desenho ? ` (${r.desenho})` : '';
		return `No quadro ${quadro}, ${ponto} cai em <${r.tag}>${o} sem nenhum JSX do projeto por trás: ${r.vazio ? 'não há nada desenhado ali.' : 'veio de uma biblioteca.'}`;
	}
	const fundo = r.maisFundo && r.maisFundo !== r.elemento ? `\nO JSX mais fundo é ${descreverElemento(r.maisFundo)} em ${r.maisFundo.arquivo}:${r.maisFundo.linha}:${r.maisFundo.coluna}.` : '';
	const canvas = r.desenho === 'canvas' ? `\nO ponto cai num <canvas>: o conteúdo não é DOM; o componente que o segura é ${descreverElemento(r.elemento)}.` : '';
	const niveis = r.cadeia.slice(0, 6).map((e) => `${basename(e.arquivo)}:${e.linha} <${e.componente}>`).join(' > ');
	const cadeia = r.cadeia.length > 1 ? `\nCadeia (do mais fundo ao mais alto): ${niveis}${r.cadeia.length > 6 ? ' > ...' : ''}` : '';
	return `No quadro ${quadro}, ${ponto} é ${descreverElemento(r.elemento)} em ${r.elemento.arquivo}:${r.elemento.linha}:${r.elemento.coluna}.${fundo}${canvas}${cadeia}`;
}

// A fronteira que as ferramentas e a ponte do Estúdio usam. A implementação real abre o Chrome (`sessao.ts`); os testes passam um falso.

/** Um achado do DOM é um `Achado` com o quadro e o JSX preenchidos. */
export type AchadoDoDom = Achado & {quadro: number};

export type MedidasDoDom = {
	ok: true;
	quadros: number[];
	marcos: number;
	ms: number;
	achados: AchadoDoDom[];
};

export type OpcoesDeMedida = {
	/** Margem da área segura, em fração de cada lado. Padrão 0,03. */
	margem?: number;
};

export type ProvedorDeQuadros = {
	/** `x` e `y` em pixels da composição, ou, se os dois forem de 0 a 1, em fração da largura e da altura (como o Estúdio grava o alvo de um comentário). */
	elementoNoPonto(slug: string, quadro: number, x: number, y: number): Promise<PontoResolvido>;
	medirMarcos(slug: string, opcoes?: OpcoesDeMedida): Promise<MedidasDoDom>;
	fechar(): Promise<void>;
};
