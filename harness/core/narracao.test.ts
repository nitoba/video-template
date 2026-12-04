import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {arquivoDaTomada, CONFIG_DA_NARRACAO, estimarDoDisco, gerarNoGemini, lerChave, lerNarracao} from './narracao';
import {limparRaizes, raizDeTeste} from './fixtures';

afterEach(limparRaizes);

const ESTILO = CONFIG_DA_NARRACAO.estiloPadrao;
/** Falas com a voz R e M do dueto e uma marca no meio; o `vozes` do arquivo dá o id de cada letra. */
const narracao = {
	beatBase: 20,
	vozes: {R: 'voz-da-roberta', M: 'voz-do-marcelo'},
	falas: [
		{n: 1, ini: 0, fim: 3, texto: '[curioso] Olá, mundo.', voz: 'R'},
		{n: 2, ini: 3, fim: 6, texto: 'Segunda [pausa curta] fala.'},
	],
};
const comNarracao = () => raizDeTeste('x', {'src/videos/x/narracao.json': JSON.stringify(narracao)});
/** Uma config com o preço fixo em 2026, para o teste não mudar de valor com o dia em que roda. */
const config = {...CONFIG_DA_NARRACAO, precos: {...CONFIG_DA_NARRACAO.precos, audioPorMilhaoAte: {ate: '2999-12-31', dolares: 9}}};

describe('a configuração padrão', () => {
	it('usa o Gemini 3.8 Flash TTS, o dueto Roberta e Marcelo (R e M), a voz M quando a fala não diz e duas tomadas', () => {
		expect(CONFIG_DA_NARRACAO).toMatchObject({
			modeloId: 'gemini-3.8-flash-tts',
			vozes: {R: 'pt-br-training-12', M: 'pt-br-podcaster-7'},
			vozPadrao: 'M',
			tomadas: 2,
			precos: {tokensDeAudioPorSegundo: 25, audioPorMilhaoAte: {ate: '2026-12-31', dolares: 9}, audioPorMilhaoDepois: 18, textoPorMilhao: 0.5, caracteresPorToken: 4},
		});
	});
});

describe('lerNarracao e estimarDoDisco', () => {
	it('lê e estima: cada fala em duas tomadas, pela duração e pelo texto enviado, com a voz de cada fala', () => {
		const e = estimarDoDisco(comNarracao(), 'x', config);
		const chars1 = 'Olá, mundo.'.length + `curioso, ${ESTILO}`.length;
		const chars2 = 'Segunda <pausa curta> fala.'.length + ESTILO.length;
		const esperado = (segundos: number, chars: number) => (segundos * 25 * 9 + (chars / 4) * 0.5) / 1e6;
		expect(e.falas.map((f) => [f.n, f.tomada, f.voz])).toEqual([[1, 1, 'voz-da-roberta'], [1, 2, 'voz-da-roberta'], [2, 1, 'voz-do-marcelo'], [2, 2, 'voz-do-marcelo']]);
		expect(e.falas[0]?.dolares).toBeCloseTo(esperado(3, chars1), 5);
		expect(e.falas[2]?.dolares).toBeCloseTo(esperado(3, chars2), 5);
		expect(e.dolares).toBeCloseTo(2 * (esperado(3, chars1) + esperado(3, chars2)), 4);
		expect(new Set(e.falas.map((f) => f.chave)).size).toBe(4);
	});

	it('um narracao.json real, com campos a mais (tomada escolhida, voz), continua valendo', () => {
		const raiz = raizDeTeste('x', {'src/videos/x/narracao.json': JSON.stringify({beatBase: 20, extra: 1, falas: [{n: 1, ini: 0, fim: 2, texto: 'Oi.', voz: 'R', tomada: 'b', outra: true}]})});
		expect(lerNarracao(raiz, 'x').falas[0]).toMatchObject({voz: 'R', tomada: 'b'});
	});

	it('sem arquivo ou sem falas: erro que diz o que fazer', () => {
		expect(() => lerNarracao(raizDeTeste('x'), 'x')).toThrow(/Escreva as falas/);
		expect(() => lerNarracao(raizDeTeste('x', {'src/videos/x/narracao.json': '{"beatBase":20,"falas":[]}'}), 'x')).toThrow(/não tem falas/);
		expect(() => lerNarracao(raizDeTeste('x', {'src/videos/x/narracao.json': '{"falas":1}'}), 'x')).toThrow(/narracao.json: /);
	});

	it('uma letra de voz sem id é recusada antes de gastar: erro diz como declarar', () => {
		const raiz = raizDeTeste('x', {'src/videos/x/narracao.json': JSON.stringify({beatBase: 20, falas: [{n: 4, ini: 0, fim: 2, texto: 'Oi.', voz: 'Z'}]})});
		expect(() => estimarDoDisco(raiz, 'x', config)).toThrow(/Não há voz "Z" \(fala 4\).*"vozes"/);
	});
});

describe('arquivoDaTomada', () => {
	it('public/<slug>/voz/raw/NN-a.wav e NN-b.wav, o WAV que o Gemini devolve, como a skill narracao pede', () => {
		expect(arquivoDaTomada('x', 7, 1)).toBe('public/x/voz/raw/07-a.wav');
		expect(arquivoDaTomada('x', 12, 2)).toBe('public/x/voz/raw/12-b.wav');
	});
});

describe('lerChave', () => {
	it('lê o arquivo na hora, sem espaços, e nunca do ambiente', () => {
		const raiz = raizDeTeste('x');
		const arquivo = join(raiz, 'chave.key');
		expect(() => lerChave(arquivo)).toThrow(/Sem chave da Gemini API.*chave\.key/);
		writeFileSync(arquivo, '  AIza_teste \n');
		process.env.GEMINI_API_KEY = 'DO-AMBIENTE';
		try {
			expect(lerChave(arquivo)).toBe('AIza_teste');
		} finally {
			delete process.env.GEMINI_API_KEY;
		}
		writeFileSync(arquivo, '\n');
		expect(() => lerChave(arquivo)).toThrow(/está vazio/);
	});
});

describe('gerarNoGemini', () => {
	const pedido = (raiz: string, fetch: typeof globalThis.fetch, extra = {}) => {
		const est = estimarDoDisco(raiz, 'x', config);
		const geradas: {chave: string; arquivo: string; dolares: number}[] = [];
		const diario: string[] = [];
		return {
			geradas,
			diario,
			base: {
				raiz,
				slug: 'x',
				falas: est.falas,
				narracao,
				chaveDaApi: 'AIza_teste',
				fetch,
				config,
				aoReservar: (g: {arquivo: string}) => diario.push(`reserva ${g.arquivo}`),
				aoGerar: (g: {chave: string; arquivo: string; dolares: number}) => (geradas.push(g), diario.push(`feita ${g.arquivo}`)),
				aoRecusar: (_chave: string, motivo: string) => diario.push(`recusada ${motivo}`),
				...extra,
			},
		};
	};
	/** O que a Interactions API devolve: o áudio em base64 num passo `model_output` (depois de um passo de outro tipo). */
	const resposta = (conteudo: string) =>
		new Response(JSON.stringify({steps: [{type: 'user_input'}, {type: 'model_output', content: [{type: 'audio', data: Buffer.from(conteudo).toString('base64')}]}]}), {status: 200, headers: {'content-type': 'application/json'}});

	it('uma chamada por fala e tomada: chave no cabeçalho x-goog-api-key, voz e estilo da fala no corpo, e o WAV gravado', async () => {
		const raiz = comNarracao();
		const chamadas: {url: string; init: RequestInit}[] = [];
		const fetch = (async (url: string, init: RequestInit) => {
			chamadas.push({url, init});
			return resposta(`wav ${chamadas.length}`);
		}) as unknown as typeof globalThis.fetch;
		const {base, geradas} = pedido(raiz, fetch);
		await gerarNoGemini(base);

		expect(chamadas).toHaveLength(4);
		expect(chamadas.every((c) => c.url === 'https://generativelanguage.googleapis.com/v1beta/interactions' && c.init.method === 'POST')).toBe(true);
		expect((chamadas[0]!.init.headers as Record<string, string>)['x-goog-api-key']).toBe('AIza_teste');
		expect(JSON.parse(chamadas[0]!.init.body as string)).toEqual({
			model: 'gemini-3.8-flash-tts',
			input: [{type: 'user_input', content: [{type: 'text', text: 'Olá, mundo.', annotations: [{type: 'speech_metadata', style: `curioso, ${ESTILO}`}]}]}],
			response_format: {type: 'audio'},
			generation_config: {speech_config: [{voice: 'voz-da-roberta'}]},
		});
		// a fala 2 (sem `voz`) usa a voz padrão M, e a marca no meio vira <marca> inline
		expect(JSON.parse(chamadas[2]!.init.body as string)).toMatchObject({
			input: [{content: [{text: 'Segunda <pausa curta> fala.', annotations: [{style: ESTILO}]}]}],
			generation_config: {speech_config: [{voice: 'voz-do-marcelo'}]},
		});
		expect(geradas).toHaveLength(4);
		expect(geradas[0]).toMatchObject({arquivo: 'public/x/voz/raw/01-a.wav', dolares: expect.any(Number)});
		expect(readFileSync(join(raiz, 'public/x/voz/raw/01-a.wav'), 'utf8')).toBe('wav 1');
		expect(readFileSync(join(raiz, 'public/x/voz/raw/01-b.wav'), 'utf8')).toBe('wav 2');
		expect(existsSync(join(raiz, 'public/x/voz/raw/02-b.wav'))).toBe(true);
	});

	it('uma falha para tudo e não repete: o que já saiu fica registrado, e a mensagem traz status e texto do erro da API', async () => {
		const raiz = comNarracao();
		let n = 0;
		const erro = JSON.stringify({error: {status: 'RESOURCE_EXHAUSTED', message: 'quota exceeded'}});
		const fetch = (async () => (++n === 3 ? new Response(erro, {status: 429}) : resposta('ok'))) as unknown as typeof globalThis.fetch;
		const {base, geradas, diario} = pedido(raiz, fetch);
		await expect(gerarNoGemini(base)).rejects.toThrow(/recusou a fala 2 \(HTTP 429: RESOURCE_EXHAUSTED: quota exceeded\).*Nada foi repetido/);
		expect(n).toBe(3); // nenhuma tentativa a mais
		expect(geradas).toHaveLength(2);
		expect(diario).toEqual(['reserva public/x/voz/raw/01-a.wav', 'feita public/x/voz/raw/01-a.wav', 'reserva public/x/voz/raw/01-b.wav', 'feita public/x/voz/raw/01-b.wav', 'reserva public/x/voz/raw/02-a.wav', 'recusada HTTP 429: RESOURCE_EXHAUSTED: quota exceeded']);
		expect(existsSync(join(raiz, 'public/x/voz/raw/02-a.wav'))).toBe(false);
	});

	it('o erro não deixa a chave vazar, mesmo que a API a devolva', async () => {
		const raiz = comNarracao();
		const fetch = (async () => new Response('invalid key AIza_teste', {status: 400})) as unknown as typeof globalThis.fetch;
		const {base} = pedido(raiz, fetch);
		const erro = await gerarNoGemini(base).catch((e: Error) => e);
		expect((erro as Error).message).toMatch(/HTTP 400: invalid key \*\*\*/);
		expect((erro as Error).message).not.toContain('AIza_teste');
	});

	it('resposta sem áudio, áudio vazio ou com `error` no corpo é erro; o sinal abortado impede a chamada', async () => {
		const raiz = comNarracao();
		const json = (corpo: object) => (async () => new Response(JSON.stringify(corpo), {status: 200})) as unknown as typeof globalThis.fetch;
		await expect(gerarNoGemini(pedido(raiz, json({steps: []})).base)).rejects.toThrow(/áudio vazio.*incerta/);
		await expect(gerarNoGemini(pedido(raiz, json({steps: [{type: 'model_output', content: [{type: 'audio', data: ''}]}]})).base)).rejects.toThrow(/áudio vazio/);
		await expect(gerarNoGemini(pedido(raiz, json({error: {status: 'INVALID_ARGUMENT', message: 'voz desconhecida'}})).base)).rejects.toThrow(/INVALID_ARGUMENT: voz desconhecida/);
		const c = new AbortController();
		c.abort();
		let chamou = false;
		const fetch = (async () => ((chamou = true), resposta('x'))) as unknown as typeof globalThis.fetch;
		const abortado = pedido(raiz, fetch, {sinal: c.signal});
		await expect(gerarNoGemini(abortado.base)).rejects.toThrow();
		expect(chamou).toBe(false);
		expect(abortado.diario).toEqual([]); // nada reservado: a chamada nem saiu
	});

	it('a chamada que cai sem resposta deixa a reserva: a tomada é incerta, e nada é liberado', async () => {
		const raiz = comNarracao();
		const fetch = (async () => {
			throw new TypeError('fetch failed');
		}) as unknown as typeof globalThis.fetch;
		const {base, diario} = pedido(raiz, fetch);
		await expect(gerarNoGemini(base)).rejects.toThrow(/caiu sem resposta \(fetch failed\).*01-a\.wav ficou incerta/);
		expect(diario).toEqual(['reserva public/x/voz/raw/01-a.wav']);
	});
});
