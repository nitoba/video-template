import type {PrecoNarracao} from './custos';
import type {Fala, Narracao} from './esquemas';

/**
 * As marcações do texto viram o jeito de falar do Gemini: um `[curioso]` no começo vira o estilo da fala
 * (`speech_metadata.style`, junto do estilo padrão) e qualquer outro `[pausa curta]` vira `<pausa curta>` no meio do texto.
 */
export function traduzirMarcacoes(texto: string, estiloPadrao: string): {texto: string; estilo: string} {
	let estilo = estiloPadrao;
	let resto = texto.trim();
	const inicial = /^\[([^\]]+)\]\s*/.exec(resto);
	if (inicial) {
		estilo = [inicial[1], estiloPadrao].filter(Boolean).join(', ');
		resto = resto.slice(inicial[0].length);
	}
	return {texto: resto.replace(/\[([^\]]+)\]/g, (_, marca: string) => `<${marca}>`), estilo};
}

/** O que a API recebe por fala. É daqui que saem a chave de idempotência, o custo e a chamada, para os três nunca divergirem. */
export type PedidoDaFala = {texto: string; estilo: string; vozId: string};

/** A voz da fala: a letra dela (ou a padrão) procurada em `narracao.vozes` e, depois, nas vozes da config. */
export function pedidoDaFala(narracao: Narracao, fala: Fala, config: Pick<PrecoNarracao, 'vozes' | 'vozPadrao' | 'estiloPadrao'>): PedidoDaFala {
	const letra = fala.voz ?? config.vozPadrao;
	const vozId = narracao.vozes?.[letra] ?? config.vozes[letra];
	if (!vozId) throw new Error(`Não há voz "${letra}" (fala ${fala.n}). Declare-a em "vozes" no narracao.json, por exemplo {"${letra}": "pt-br-podcaster-7"}.`);
	return {...traduzirMarcacoes(fala.texto, config.estiloPadrao), vozId};
}
