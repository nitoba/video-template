import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {estimarNarracao, type EstimativaNarracao, type PrecoNarracao} from './custos';
import {interpretar, Narracao} from './esquemas';

/** A voz e o modelo são os da skill `narracao`; o preço por caractere é uma suposição do plano padrão, e mora aqui para trocar num lugar só. */
export const CONFIG_DA_NARRACAO: PrecoNarracao & {tomadas: number; formatoDeSaida: string} = {
	creditosPorCaractere: 1,
	vozId: 'fqxJm1hoJoe9YcGuwtGY',
	modeloId: 'eleven_v4',
	ajustes: {},
	tomadas: 2,
	formatoDeSaida: 'mp3_44100_128',
};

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

/** Caminho (relativo à raiz do repositório) onde a skill espera a tomada: `public/<slug>/voz/raw/NN-a.mp3`. */
export function arquivoDaTomada(slug: string, n: number, tomada: number): string {
	return `public/${slug}/voz/raw/${String(n).padStart(2, '0')}-${letraDaTomada(tomada)}.mp3`;
}

/** Lê a chave na hora de gerar. Nunca vem de variável de ambiente, e o texto dela nunca entra numa mensagem. */
export function lerChave(arquivo: string): string {
	if (!existsSync(arquivo)) {
		throw new Error(`Sem chave da ElevenLabs. Guarde-a (só a chave, numa linha) em ${arquivo} e tente de novo.`);
	}
	const chave = readFileSync(arquivo, 'utf8').trim();
	if (!chave) throw new Error(`${arquivo} está vazio.`);
	return chave;
}

export type Gerada = {chave: string; arquivo: string; creditos: number};

export type PedidoDeGeracao = {
	raiz: string;
	slug: string;
	/** As falas e tomadas a gerar: já sem as que têm geração registrada. */
	falas: EstimativaNarracao['falas'];
	textos: ReadonlyMap<number, string>;
	chaveDaApi: string;
	fetch: typeof globalThis.fetch;
	sinal?: AbortSignal;
	config?: typeof CONFIG_DA_NARRACAO;
	/** Chamado depois de cada arquivo gravado, antes da próxima chamada: o core registra o gasto fala a fala. */
	aoGerar(gerada: Gerada): void;
	progresso?(texto: string): void;
};

/**
 * Chama o text-to-speech da ElevenLabs, uma fala e uma tomada por vez, e grava o mp3. Nenhuma chamada se repete: se uma falha,
 * a função para e o que já foi gerado fica registrado (cada chamada cobra).
 */
export async function gerarNaElevenlabs(p: PedidoDeGeracao): Promise<Gerada[]> {
	const config = p.config ?? CONFIG_DA_NARRACAO;
	const geradas: Gerada[] = [];
	for (const fala of p.falas) {
		p.sinal?.throwIfAborted();
		const texto = p.textos.get(fala.n);
		if (texto === undefined) throw new Error(`A fala ${fala.n} não está em narracao.json.`);
		const url = `https://api.elevenlabs.io/v1/text-to-speech/${config.vozId}?output_format=${config.formatoDeSaida}`;
		p.progresso?.(`fala ${fala.n}, tomada ${letraDaTomada(fala.tomada)}`);
		const resposta = await p.fetch(url, {
			method: 'POST',
			headers: {'xi-api-key': p.chaveDaApi, 'content-type': 'application/json', accept: 'audio/mpeg'},
			body: JSON.stringify({...config.ajustes, text: texto, model_id: config.modeloId}),
			signal: p.sinal,
		});
		if (!resposta.ok) {
			const corpo = (await resposta.text().catch(() => '')).slice(0, 300);
			throw new Error(`A ElevenLabs recusou a fala ${fala.n} (HTTP ${resposta.status}): ${corpo}. Nada foi repetido; o que já foi gerado está registrado.`);
		}
		const audio = Buffer.from(await resposta.arrayBuffer());
		if (!audio.length) throw new Error(`A ElevenLabs devolveu áudio vazio para a fala ${fala.n}.`);
		const arquivo = arquivoDaTomada(p.slug, fala.n, fala.tomada);
		mkdirSync(dirname(join(p.raiz, arquivo)), {recursive: true});
		writeFileSync(join(p.raiz, arquivo), audio);
		const gerada = {chave: fala.chave, arquivo, creditos: fala.creditos};
		geradas.push(gerada);
		p.aoGerar(gerada);
	}
	return geradas;
}
