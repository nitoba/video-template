import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {estimarNarracao, type EstimativaNarracao, type PrecoNarracao} from './custos';
import {interpretar, Narracao} from './esquemas';
import {pedidoDaFala} from './voz';

/** O modelo, as vozes do dueto e os preços do Gemini TTS: mudam aqui, num lugar só. As vozes são as aprovadas no teste de 04/12. */
export const CONFIG_DA_NARRACAO: PrecoNarracao & {tomadas: number} = {
	modeloId: 'gemini-3.8-flash-tts',
	vozes: {R: 'pt-br-training-12', M: 'pt-br-podcaster-7'},
	vozPadrao: 'M',
	estiloPadrao: 'português do Brasil, tom de conversa natural, explicando para colegas de trabalho',
	precos: {
		tokensDeAudioPorSegundo: 25,
		audioPorMilhaoAte: {ate: '2026-12-31', dolares: 9},
		audioPorMilhaoDepois: 18,
		textoPorMilhao: 0.5,
		caracteresPorToken: 4,
	},
	tomadas: 2,
};

const ENDERECO_DA_API = 'https://generativelanguage.googleapis.com/v1beta/interactions';

const LETRAS = 'abcdefghij';
export const letraDaTomada = (tomada: number): string => LETRAS[tomada - 1] ?? String(tomada);

export function lerNarracao(raiz: string, slug: string): Narracao {
	const arquivo = join(raiz, 'src', 'videos', slug, 'narracao.json');
	if (!existsSync(arquivo)) throw new Error(`Não achei src/videos/${slug}/narracao.json. Escreva as falas antes de estimar (skill narracao, passo 1).`);
	const narracao = interpretar(Narracao, JSON.parse(readFileSync(arquivo, 'utf8')), `src/videos/${slug}/narracao.json`);
	if (!narracao.falas.length) throw new Error(`src/videos/${slug}/narracao.json não tem falas.`);
	return narracao;
}

export function estimarDoDisco(raiz: string, slug: string, config = CONFIG_DA_NARRACAO): EstimativaNarracao {
	return estimarNarracao(lerNarracao(raiz, slug), config, config.tomadas);
}

/** Caminho (relativo à raiz do repositório) onde a skill espera a tomada: `public/<slug>/voz/raw/NN-a.wav`. É a única fonte dele. */
export function arquivoDaTomada(slug: string, n: number, tomada: number): string {
	return `public/${slug}/voz/raw/${String(n).padStart(2, '0')}-${letraDaTomada(tomada)}.wav`;
}

/** Lê a chave na hora de gerar. Nunca vem de variável de ambiente, e o texto dela nunca entra numa mensagem. */
export function lerChave(arquivo: string): string {
	if (!existsSync(arquivo)) {
		throw new Error(`Sem chave da Gemini API. Guarde-a (só a chave, numa linha) em ${arquivo} e tente de novo.`);
	}
	const chave = readFileSync(arquivo, 'utf8').trim();
	if (!chave) throw new Error(`${arquivo} está vazio.`);
	return chave;
}

export type Gerada = {chave: string; arquivo: string; dolares: number};

export type PedidoDeGeracao = {
	raiz: string;
	slug: string;
	/** As falas e tomadas a gerar: já sem as que têm geração registrada. */
	falas: EstimativaNarracao['falas'];
	narracao: Narracao;
	chaveDaApi: string;
	fetch: typeof globalThis.fetch;
	sinal?: AbortSignal;
	config?: typeof CONFIG_DA_NARRACAO;
	/** Chamado antes de cada chamada paga: o core grava a reserva no histórico, para uma queda no meio não virar uma segunda cobrança. */
	aoReservar(reserva: Gerada): void;
	/** Chamado depois de cada arquivo gravado, antes da próxima chamada: o core registra o gasto fala a fala. */
	aoGerar(gerada: Gerada): void;
	/** O serviço recusou a chamada (HTTP de erro, ou um `error` na resposta): nada foi gerado e a reserva se desfaz. */
	aoRecusar(chave: string, motivo: string): void;
	progresso?(texto: string): void;
};

type ErroDaApi = {error?: {status?: string; message?: string}};

/** A mensagem do erro da API (`{error: {status, message}}`), ou o começo do corpo quando não é JSON. A chave nunca sai daqui, nem que a API a repita. */
function motivoDoErro(corpo: string, chave: string): string {
	let motivo = corpo.slice(0, 300);
	try {
		const {error} = JSON.parse(corpo) as ErroDaApi;
		if (error) motivo = [error.status, error.message].filter(Boolean).join(': ');
	} catch {
		// não é JSON: vale o texto
	}
	return motivo.replaceAll(chave, '***');
}

/** O áudio (WAV em base64) do primeiro passo `model_output` da resposta da Interactions API. */
function audioDaResposta(resposta: unknown): string | undefined {
	const passos = (resposta as {steps?: {type?: string; content?: {type?: string; data?: string}[]}[]}).steps ?? [];
	return passos
		.filter((passo) => passo.type === 'model_output')
		.flatMap((passo) => passo.content ?? [])
		.find((parte) => parte.type === 'audio')?.data;
}

/**
 * Chama o text-to-speech do Gemini (Interactions API), uma fala e uma tomada por vez, e grava o WAV (24 kHz, mono, 16 bits).
 * Nenhuma chamada se repete: se uma falha, a função para e o que já foi gerado fica registrado (cada chamada cobra). Cada tomada é
 * reservada antes da chamada; se a chamada cai sem resposta, ou a resposta chega e não vira arquivo, a reserva fica (a tomada é incerta).
 */
export async function gerarNoGemini(p: PedidoDeGeracao): Promise<Gerada[]> {
	const config = p.config ?? CONFIG_DA_NARRACAO;
	const geradas: Gerada[] = [];
	for (const fala of p.falas) {
		p.sinal?.throwIfAborted();
		const original = p.narracao.falas.find((f) => f.n === fala.n);
		if (!original) throw new Error(`A fala ${fala.n} não está em narracao.json.`);
		const {texto, estilo, vozId} = pedidoDaFala(p.narracao, original, config);
		p.progresso?.(`fala ${fala.n}, tomada ${letraDaTomada(fala.tomada)}`);
		const arquivo = arquivoDaTomada(p.slug, fala.n, fala.tomada);
		const incerta = `A tomada ${arquivo} ficou incerta (pode ter sido cobrada) e não é gerada de novo sozinha.`;
		p.aoReservar({chave: fala.chave, arquivo, dolares: fala.dolares});
		const resposta = await p.fetch(ENDERECO_DA_API, {
			method: 'POST',
			headers: {'x-goog-api-key': p.chaveDaApi, 'content-type': 'application/json'},
			body: JSON.stringify({
				model: config.modeloId,
				input: [{type: 'user_input', content: [{type: 'text', text: texto, annotations: [{type: 'speech_metadata', style: estilo}]}]}],
				response_format: {type: 'audio'},
				generation_config: {speech_config: [{voice: vozId}]},
			}),
			signal: p.sinal,
		}).catch((erro: unknown) => {
			throw new Error(`A chamada da fala ${fala.n} caiu sem resposta (${erro instanceof Error ? erro.message : String(erro)}). ${incerta}`);
		});
		const corpo = await resposta.text().catch(() => '');
		if (!resposta.ok) {
			const motivo = `HTTP ${resposta.status}: ${motivoDoErro(corpo, p.chaveDaApi)}`;
			p.aoRecusar(fala.chave, motivo);
			throw new Error(`O Gemini recusou a fala ${fala.n} (${motivo}). Nada foi repetido; o que já foi gerado está registrado.`);
		}
		let json: unknown;
		try {
			json = JSON.parse(corpo);
		} catch {
			throw new Error(`O Gemini devolveu uma resposta que não é JSON para a fala ${fala.n}. ${incerta}`);
		}
		if ((json as ErroDaApi).error) {
			const motivo = motivoDoErro(corpo, p.chaveDaApi);
			p.aoRecusar(fala.chave, motivo);
			throw new Error(`O Gemini recusou a fala ${fala.n}: ${motivo}. Nada foi repetido; o que já foi gerado está registrado.`);
		}
		const base64 = audioDaResposta(json);
		const audio = base64 ? Buffer.from(base64, 'base64') : Buffer.alloc(0);
		if (!audio.length) throw new Error(`O Gemini devolveu áudio vazio para a fala ${fala.n}. ${incerta}`);
		mkdirSync(dirname(join(p.raiz, arquivo)), {recursive: true});
		writeFileSync(join(p.raiz, arquivo), audio);
		const gerada = {chave: fala.chave, arquivo, dolares: fala.dolares};
		geradas.push(gerada);
		p.aoGerar(gerada);
	}
	return geradas;
}
