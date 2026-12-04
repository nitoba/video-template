// A conferência ampliada: nos quadros de cada marco do `timeline.json`, no DOM do pacote com `data-src`, mede texto cortado,
// contraste baixo (WCAG) e texto fora da área segura. Aqui fica a parte pura (que quadros, como o achado volta); o Chrome é da `sessao.ts`.
import {basename} from 'node:path';
import type {Timeline} from '../core/esquemas';
import {marcoDoQuadro} from '../core/marcos';
import {resolverPonto, type AchadoDoDom, type Elemento} from './ponto';

/** O que a página devolve por achado (`pagina/medir.js`). */
export type AchadoBruto = {
	tipo: 'texto_cortado' | 'contraste_baixo' | 'fora_da_area_segura';
	texto: string;
	cadeia: {src: string; componente: string | null}[];
};

/** Quadros a medir: o do marco (entrada) e o fim do hold (dois quadros antes do marco seguinte), como a folha `--marcos`. Em ordem, sem repetir, dentro do vídeo. */
export function quadrosDosMarcos(timeline: Timeline): number[] {
	const marcos = Object.values(timeline.marks ?? {})
		.map((tempo) => Math.round(tempo * timeline.beat))
		.sort((a, b) => a - b);
	const fim = (timeline.scenes ?? []).reduce((soma, c) => soma + c.duration, 0);
	const quadros = new Set<number>();
	marcos.forEach((de, i) => {
		const ate = marcos[i + 1] ?? fim;
		quadros.add(de);
		if (ate - 2 > de + 2) quadros.add(ate - 2);
	});
	return [...quadros].filter((q) => q >= 0 && (fim === 0 || q < fim)).sort((a, b) => a - b);
}

/** Contraste e área segura em tela de produto dão dezenas de textos no mesmo arquivo: viram um achado por arquivo, com os exemplos. Texto cortado é raro e sempre fica por elemento. */
const AGRUPA_POR_ARQUIVO = new Set<AchadoBruto['tipo']>(['contraste_baixo', 'fora_da_area_segura']);

type Ocorrencia = {quadro: number; marco?: string; texto: string; elemento?: Elemento};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * Um achado por problema: o mesmo problema no mesmo JSX, em vários quadros, conta uma vez (o primeiro quadro, e em quantos mais apareceu);
 * contraste e área segura juntam os elementos do mesmo arquivo. O id é `tipo@segundos@Arquivo.tsx:linha:coluna` (ou só o arquivo, no agrupado) e
 * não muda enquanto o código e o vídeo forem os mesmos.
 */
export function achadosDoDom(brutos: {quadro: number; achados: AchadoBruto[]}[], timeline: Timeline, slug: string): AchadoDoDom[] {
	const grupos = new Map<string, {tipo: AchadoBruto['tipo']; arquivo?: string; ocorrencias: Ocorrencia[]}>();
	for (const {quadro, achados} of brutos) {
		const marco = marcoDoQuadro(timeline, quadro)?.marco;
		for (const b of achados) {
			const e = resolverPonto({tag: '', desenho: null, vazio: false, cadeia: b.cadeia}, slug).elemento ?? undefined;
			const chave = AGRUPA_POR_ARQUIVO.has(b.tipo) && e ? `${b.tipo}|${e.arquivo}` : `${b.tipo}|${e ? `${e.arquivo}:${e.linha}:${e.coluna}` : b.texto}`;
			const g = grupos.get(chave) ?? {tipo: b.tipo, arquivo: AGRUPA_POR_ARQUIVO.has(b.tipo) ? e?.arquivo : undefined, ocorrencias: []};
			g.ocorrencias.push({quadro, ...(marco && {marco}), texto: b.texto, ...(e && {elemento: e})});
			grupos.set(chave, g);
		}
	}

	return [...grupos.values()].map((g) => {
		const primeira = g.ocorrencias[0] as Ocorrencia;
		const e = primeira.elemento;
		const em = Number((primeira.quadro / (timeline.fps || 30)).toFixed(3));
		const onde = g.arquivo ? basename(g.arquivo) : e ? `${basename(e.arquivo)}:${e.linha}:${e.coluna}` : '';
		const id = `${g.tipo}@${em.toFixed(2)}${onde ? `@${onde}` : ''}`;

		const quadros = new Set(g.ocorrencias.map((o) => o.quadro));
		const elementos = new Map<string, Ocorrencia>();
		for (const o of g.ocorrencias) elementos.set(o.elemento ? `${o.elemento.linha}:${o.elemento.coluna}` : o.texto, elementos.get(o.elemento ? `${o.elemento.linha}:${o.elemento.coluna}` : o.texto) ?? o);
		const outros = [...elementos.values()].slice(1);
		const marcos = [...new Set(g.ocorrencias.map((o) => o.marco).filter((m): m is string => !!m && m !== primeira.marco))];

		let texto = primeira.texto;
		if (g.arquivo && outros.length) {
			const exemplos = outros.slice(0, 3).map((o) => `${o.elemento ? `linha ${o.elemento.linha}: ` : ''}${o.texto.replace(/\.$/, '')}`);
			texto += ` Mais ${plural(outros.length, 'texto', 'textos')} em ${g.arquivo} com o mesmo problema${outros.length > 3 ? ` (3 exemplos: ${exemplos.join(' | ')})` : `: ${exemplos.join(' | ')}`}.`;
		}
		if (quadros.size > 1) texto += ` Aparece em ${plural(quadros.size, 'quadro medido', 'quadros medidos')}${marcos.length ? ` (marcos ${marcos.slice(0, 4).join(', ')}${marcos.length > 4 ? '...' : ''})` : ''}.`;
		return {id, origem: 'conferir', tipo: g.tipo, em, quadro: primeira.quadro, ...(primeira.marco && {marco: primeira.marco}), texto, ...(e && {elemento: e})};
	});
}
