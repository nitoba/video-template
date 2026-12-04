import {createHash} from 'node:crypto';
import type {Custo, Narracao} from './esquemas';
import {pedidoDaFala} from './voz';

/** Os preços do Gemini TTS em dólares. Mudaram uma vez, em 01/01/2027: este é o único lugar que os guarda. */
export type PrecosDoGemini = {
	/** O áudio de saída conta 25 tokens por segundo. */
	tokensDeAudioPorSegundo: number;
	/** US$ por 1 milhão de tokens de áudio, até o dia `ate` (AAAA-MM-DD, inclusive). */
	audioPorMilhaoAte: {ate: string; dolares: number};
	/** US$ por 1 milhão de tokens de áudio depois desse dia. */
	audioPorMilhaoDepois: number;
	/** US$ por 1 milhão de tokens de texto de entrada. */
	textoPorMilhao: number;
	/** Um token de texto tem cerca de 4 caracteres. */
	caracteresPorToken: number;
};

/** O preço, o modelo e as vozes vêm de config, não do código. Voz, modelo e estilo entram aqui porque a chave de cada geração depende deles. */
export type PrecoNarracao = {
	modeloId: string;
	/** Letra da voz → id da voz do Gemini. O `vozes` do narracao.json se sobrepõe a este. */
	vozes: Readonly<Record<string, string>>;
	/** A letra de quem fala quando a fala não diz `voz`. */
	vozPadrao: string;
	/** O jeito de falar de toda fala; um `[marcação]` no começo do texto se junta a ele. */
	estiloPadrao: string;
	precos: PrecosDoGemini;
};

/** O pedido que importa: mudar o texto, a voz, o modelo, o estilo ou a tomada é pedir outra geração. */
export type GeracaoGemini = {
	servico: 'gemini';
	/** O texto já com as marcações traduzidas, como a API o recebe. */
	texto: string;
	vozId: string;
	modeloId: string;
	estilo: string;
	/** A mesma fala em duas tomadas são gerações distintas do mesmo texto: 1, 2... */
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
export function chaveGeracao(g: GeracaoGemini): string {
	return createHash('sha256').update(canonico(g)).digest('hex');
}

/** Dólares com 6 casas, para a soma de várias falas não acumular ruído de ponto flutuante. */
const arredondar = (n: number): number => Math.round(n * 1e6) / 1e6;

/** O preço do milhão de tokens de áudio no dia `hoje`. */
export function precoDoAudio(precos: PrecosDoGemini, hoje: Date): number {
	return hoje.toISOString().slice(0, 10) <= precos.audioPorMilhaoAte.ate ? precos.audioPorMilhaoAte.dolares : precos.audioPorMilhaoDepois;
}

/** O custo de uma fala em uma tomada: o áudio pela duração da janela dela (no mínimo 1 s) e o texto enviado (texto e estilo). */
export function dolaresDaFala(segundos: number, caracteres: number, precos: PrecosDoGemini, hoje: Date): number {
	const audio = (Math.max(1, segundos) * precos.tokensDeAudioPorSegundo * precoDoAudio(precos, hoje)) / 1e6;
	const texto = (caracteres / precos.caracteresPorToken) * (precos.textoPorMilhao / 1e6);
	return arredondar(audio + texto);
}

export type EstimativaNarracao = Extract<Custo, {servico: 'gemini'}> & {falas: {n: number; tomada: number; voz: string; chave: string; dolares: number}[]};

/**
 * Quanto custa gerar a narração: cada fala, em `tomadas` tomadas, cobrada pelos segundos da janela dela (`fim - ini`) e pelo texto
 * enviado. É uma estimativa antes da chamada; o Gemini cobra pelos tokens que de fato saem. Não gasta nada.
 */
export function estimarNarracao(n: Narracao, p: PrecoNarracao, tomadas: number, hoje: Date = new Date()): EstimativaNarracao {
	const falas = n.falas.flatMap((fala) => {
		const pedido = pedidoDaFala(n, fala, p);
		const dolares = dolaresDaFala(fala.fim - fala.ini, pedido.texto.length + pedido.estilo.length, p.precos, hoje);
		return Array.from({length: tomadas}, (_, i) => ({
			n: fala.n,
			tomada: i + 1,
			voz: pedido.vozId,
			chave: chaveGeracao({servico: 'gemini', texto: pedido.texto, vozId: pedido.vozId, modeloId: p.modeloId, estilo: pedido.estilo, tomada: i + 1}),
			dolares,
		}));
	});
	return {servico: 'gemini', dolares: arredondar(falas.reduce((soma, f) => soma + f.dolares, 0)), falas};
}

// Como cada serviço cobra e como o custo aparece para quem aprova

/** A soma de dois valores de custo, sem o ruído de ponto flutuante (0,1 + 0,2 não vira 0,30000000000000004). */
export const somarCustos = (a: number, b: number): number => arredondar(a + b);

/** O número que o estado soma em `custos.aprovado` e `custos.gasto`: dólares na voz, créditos no Lottie. */
export const valorDoCusto = (c: Custo): number => (c.servico === 'gemini' ? c.dolares : c.creditos);

/** `US$ 0`, `US$ 0,043`; a partir de dez centavos, duas casas (`US$ 0,43`, `US$ 12,40`). Sem ICU, como os formatos do Estúdio. */
export function formatarDolares(n: number): string {
	if (n === 0) return 'US$ 0';
	return `US$ ${n.toFixed(n < 0.1 ? 3 : 2).replace('.', ',')}`;
}

/** O custo em palavras, para o terminal, o ANDAMENTO.md e as respostas das ferramentas: `US$ 0,043 (Gemini)`, `120 créditos (Lottie)`. */
export function textoDoCusto(c: Custo): string {
	return c.servico === 'gemini' ? `${formatarDolares(c.dolares)} (Gemini)` : `${c.creditos} créditos (Lottie)`;
}
