import {createHash} from 'node:crypto';
import type {Custo, Narracao} from './esquemas';

/** O preço e a voz vêm de config, não do código. A voz entra aqui porque a chave de cada geração depende dela. */
export type PrecoNarracao = {
	creditosPorCaractere: number;
	vozId: string;
	modeloId: string;
	ajustes: Record<string, unknown>;
};

export type GeracaoElevenlabs = {
	servico: 'elevenlabs';
	texto: string;
	vozId: string;
	modeloId: string;
	ajustes: object;
	/** Fala e tomada a/b são gerações distintas do mesmo texto: 1, 2... */
	tomada: number;
};

/** JSON com as chaves em ordem alfabética em todos os níveis, para que a mesma coisa dê sempre o mesmo texto. */
function canonico(valor: unknown): string {
	if (Array.isArray(valor)) return `[${valor.map((v) => canonico(v ?? null)).join(',')}]`;
	if (typeof valor === 'object' && valor !== null) {
		const pares = Object.entries(valor)
			.filter(([, v]) => v !== undefined)
			.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
			.map(([k, v]) => `${JSON.stringify(k)}:${canonico(v)}`);
		return `{${pares.join(',')}}`;
	}
	return JSON.stringify(valor);
}

/** A identidade de uma geração: o mesmo pedido dá a mesma chave, em qualquer ordem de campos. */
export function chaveGeracao(g: GeracaoElevenlabs): string {
	return createHash('sha256').update(canonico(g)).digest('hex');
}

export type EstimativaNarracao = Custo & {falas: {n: number; tomada: number; chave: string; creditos: number}[]};

/** Quanto custa gerar a narração: cada fala, em `tomadas` tomadas, cobrada pelos caracteres do texto enviado (as marcas `[serious]` contam). Não gasta nada. */
export function estimarNarracao(n: Narracao, p: PrecoNarracao, tomadas: number): EstimativaNarracao {
	const falas = n.falas.flatMap((fala) =>
		Array.from({length: tomadas}, (_, i) => ({
			n: fala.n,
			tomada: i + 1,
			chave: chaveGeracao({servico: 'elevenlabs', texto: fala.texto, vozId: p.vozId, modeloId: p.modeloId, ajustes: p.ajustes, tomada: i + 1}),
			creditos: fala.texto.length * p.creditosPorCaractere,
		})),
	);
	return {servico: 'elevenlabs', creditos: falas.reduce((soma, f) => soma + f.creditos, 0), falas};
}
