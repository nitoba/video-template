// Marca, timeline e dados do vídeo (estilo "luz", src/kit/luz.tsx). Os marcos ficam em timeline.json, em tempos de
// música (beat = quadros por tempo): a imagem (Video.tsx), a trilha (trilha.mjs) e a narração (narracao.json) leem o
// mesmo arquivo. Crie os marcos que a estrutura deste vídeo pedir; não há uma sequência obrigatória.
import {BRANDS, BrandId} from '../../brands';
import {createTimeline, legendasDosTrechos, trechosDaNarracao} from '../../kit';
import narracao from './narracao.json';
import tl from './timeline.json';

export const SLUG = '__SLUG__';
export const TITULO = '__TITULO__';
export const BRAND = BRANDS['__BRAND__' as BrandId] ?? BRANDS.agrotrace;
export const T = createTimeline(tl);
export const {M, b, TOTAL} = T;
/** Quadro de um marco mais `sec` segundos. */
export const at = (mark: number, sec = 0) => b(mark) + Math.round(sec * tl.fps);
export const tela = (nome: string) => `${SLUG}/telas/${nome}.jpg`;
export const lottie = (nome: string) => `${SLUG}/lottie/${nome}.json`;
/** O que a voz lê → o que a tela mostra (siglas escritas como se falam voltam a ser siglas). */
const PARA_TELA: [RegExp, string][] = [
	[/á pê ís/g, 'APIs'],
	[/á pê í/g, 'API'],
	[/cê eme ésse/g, 'CMS'],
];
/** A legenda que acende palavra por palavra, montada das falas de narracao.json. */
export const TRECHOS = trechosDaNarracao(narracao.falas as {ini: number; fim: number; texto: string; voz?: string}[], PARA_TELA);
/** Para o `conferir`: [início, fim, texto] em segundos. */
export const LEGENDAS = legendasDosTrechos(TRECHOS);
