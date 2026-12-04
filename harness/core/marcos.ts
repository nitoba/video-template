import type {Timeline} from './esquemas';

export type MarcoDoQuadro = {marco: string; de: number; ate: number};

/**
 * O marco em que o quadro cai. Os marcos da timeline estão em tempos (batidas): quadro = marco * beat.
 * Um marco vai do seu quadro até o do próximo marco, `[de, ate)`; o último vai até o fim das cenas.
 * Dois marcos no mesmo tempo: o que vem depois no arquivo é o que o quadro enxerga (o outro fica com faixa vazia).
 * Devolve `null` antes do primeiro marco, depois do fim e quando a timeline não tem marcos. Os quadros podem ser fracionários (marco 2.5 * beat 23).
 */
export function marcoDoQuadro(timeline: Timeline, quadro: number): MarcoDoQuadro | null {
	const marcos = Object.entries(timeline.marks ?? {})
		.map(([marco, tempo]) => ({marco, de: tempo * timeline.beat}))
		.sort((a, b) => a.de - b.de); // estável: empates ficam na ordem do arquivo
	const fim = (timeline.scenes ?? []).reduce((soma, c) => soma + c.duration, 0);

	let i = -1;
	marcos.forEach((m, k) => {
		if (m.de <= quadro) i = k;
	});
	const atual = marcos[i];
	if (!atual) return null;
	const ate = marcos[i + 1]?.de ?? fim;
	return quadro < ate ? {marco: atual.marco, de: atual.de, ate} : null;
}
