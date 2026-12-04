// A largura do painel do vídeo, que o humano arrasta. Os limites vêm da janela: a lateral e o chat (560, `layout.chat`) têm
// de caber ao lado. Em 1280 px com a lateral aberta o painel vai de 360 a 472; em 1440, de 360 a 632; nunca passa de 720.
import {layout} from '../../tema/tokens';

export const PAINEL_MINIMO = 360;
export const PAINEL_MAXIMO = 720;

/** A largura que o painel tem sem ninguém ter arrastado (o desenho): 420 no vídeo, 560 no produto, 48 recolhido. */
export const LARGURA_PADRAO = {video: layout.painel[0], produto: layout.painel[1], recolhido: 48} as const;

export function limitesDoPainel(larguraDaJanela: number, lateralRecolhida: boolean): {minimo: number; maximo: number} {
	const lateral = lateralRecolhida ? layout.lateralRecolhida : layout.lateral;
	const sobra = larguraDaJanela - lateral - layout.chat[0];
	return {minimo: PAINEL_MINIMO, maximo: Math.max(PAINEL_MINIMO, Math.min(PAINEL_MAXIMO, Math.floor(sobra)))};
}

export const limitar = (largura: number, {minimo, maximo}: {minimo: number; maximo: number}): number => Math.round(Math.min(maximo, Math.max(minimo, largura)));

/** A largura de um arrasto: o painel está à direita, então mover o ponteiro para a esquerda alarga. */
export const larguraDoArrasto = (larguraNoInicio: number, xNoInicio: number, xAgora: number): number => larguraNoInicio + (xNoInicio - xAgora);
