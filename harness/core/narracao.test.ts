import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {arquivoDaTomada, CONFIG_DA_NARRACAO, estimarDoDisco, gerarNaElevenlabs, lerChave, lerNarracao} from './narracao';
import {limparRaizes, raizDeTeste} from './fixtures';

afterEach(limparRaizes);

const narracao = {beatBase: 20, falas: [{n: 1, ini: 0, fim: 3, texto: '[serious] Olá, mundo.'}, {n: 2, ini: 3, fim: 6, texto: 'Segunda fala.'}]};
const comNarracao = () => raizDeTeste('x', {'src/videos/x/narracao.json': JSON.stringify(narracao)});

describe('a configuração padrão', () => {
	it('usa a voz e o modelo da skill narracao, em duas tomadas', () => {
		expect(CONFIG_DA_NARRACAO).toMatchObject({vozId: 'fqxJm1hoJoe9YcGuwtGY', modeloId: 'eleven_v4', tomadas: 2});
	});
});

describe('lerNarracao e estimarDoDisco', () => {
	it('lê e estima: cada fala em duas tomadas, pelos caracteres do texto enviado', () => {
		const e = estimarDoDisco(comNarracao(), 'x');
		expect(e.falas.map((f) => [f.n, f.tomada, f.creditos])).toEqual([[1, 1, 21], [1, 2, 21], [2, 1, 13], [2, 2, 13]]);
		expect(e.creditos).toBe(68);
		expect(new Set(e.falas.map((f) => f.chave)).size).toBe(4);
	});

	it('sem arquivo ou sem falas: erro que diz o que fazer', () => {
		expect(() => lerNarracao(raizDeTeste('x'), 'x')).toThrow(/Escreva as falas/);
		expect(() => lerNarracao(raizDeTeste('x', {'src/videos/x/narracao.json': '{"beatBase":20,"falas":[]}'}), 'x')).toThrow(/não tem falas/);
		expect(() => lerNarracao(raizDeTeste('x', {'src/videos/x/narracao.json': '{"falas":1}'}), 'x')).toThrow(/narracao.json: /);
	});
});

describe('arquivoDaTomada', () => {
	it('public/<slug>/voz/raw/NN-a.mp3 e NN-b.mp3, como a skill narracao pede', () => {
		expect(arquivoDaTomada('x', 7, 1)).toBe('public/x/voz/raw/07-a.mp3');
		expect(arquivoDaTomada('x', 12, 2)).toBe('public/x/voz/raw/12-b.mp3');
	});
});

describe('lerChave', () => {
	it('lê o arquivo na hora, sem espaços, e nunca do ambiente', () => {
		const raiz = raizDeTeste('x');
		const arquivo = join(raiz, 'chave.key');
		expect(() => lerChave(arquivo)).toThrow(/Sem chave da ElevenLabs.*chave\.key/);
		writeFileSync(arquivo, '  sk_teste \n');
		process.env.ELEVENLABS_API_KEY = 'DO-AMBIENTE';
		try {
			expect(lerChave(arquivo)).toBe('sk_teste');
		} finally {
			delete process.env.ELEVENLABS_API_KEY;
		}
		writeFileSync(arquivo, '\n');
		expect(() => lerChave(arquivo)).toThrow(/está vazio/);
	});
});

describe('gerarNaElevenlabs', () => {
	const pedido = (raiz: string, fetch: typeof globalThis.fetch, extra = {}) => {
		const est = estimarDoDisco(raiz, 'x');
		const geradas: unknown[] = [];
		return {
			geradas,
			base: {
				raiz,
				slug: 'x',
				falas: est.falas,
				textos: new Map(narracao.falas.map((f) => [f.n, f.texto])),
				chaveDaApi: 'sk_teste',
				fetch,
				aoGerar: (g: unknown) => geradas.push(g),
				...extra,
			},
		};
	};
	const audio = (texto: string) => new Response(Buffer.from(texto), {status: 200, headers: {'content-type': 'audio/mpeg'}});

	it('uma chamada por fala e tomada, com a chave no cabeçalho, a voz na URL e o modelo no corpo', async () => {
		const raiz = comNarracao();
		const chamadas: {url: string; init: RequestInit}[] = [];
		const fetch = (async (url: string, init: RequestInit) => {
			chamadas.push({url, init});
			return audio(`mp3 ${chamadas.length}`);
		}) as unknown as typeof globalThis.fetch;
		const {base, geradas} = pedido(raiz, fetch);
		await gerarNaElevenlabs(base);

		expect(chamadas).toHaveLength(4);
		expect(chamadas[0]!.url).toBe('https://api.elevenlabs.io/v1/text-to-speech/fqxJm1hoJoe9YcGuwtGY?output_format=mp3_44100_128');
		expect((chamadas[0]!.init.headers as Record<string, string>)['xi-api-key']).toBe('sk_teste');
		expect(JSON.parse(chamadas[0]!.init.body as string)).toEqual({text: '[serious] Olá, mundo.', model_id: 'eleven_v4'});
		expect(geradas).toHaveLength(4);
		expect(readFileSync(join(raiz, 'public/x/voz/raw/01-a.mp3'), 'utf8')).toBe('mp3 1');
		expect(readFileSync(join(raiz, 'public/x/voz/raw/01-b.mp3'), 'utf8')).toBe('mp3 2');
		expect(existsSync(join(raiz, 'public/x/voz/raw/02-b.mp3'))).toBe(true);
	});

	it('uma falha para tudo e não repete: o que já saiu fica registrado', async () => {
		const raiz = comNarracao();
		let n = 0;
		const fetch = (async () => (++n === 3 ? new Response('quota exceeded', {status: 402}) : audio('ok'))) as unknown as typeof globalThis.fetch;
		const {base, geradas} = pedido(raiz, fetch);
		await expect(gerarNaElevenlabs(base)).rejects.toThrow(/recusou a fala 2 \(HTTP 402\): quota exceeded.*Nada foi repetido/);
		expect(n).toBe(3); // nenhuma tentativa a mais
		expect(geradas).toHaveLength(2);
		expect(existsSync(join(raiz, 'public/x/voz/raw/02-a.mp3'))).toBe(false);
	});

	it('o erro não deixa a chave vazar, mesmo que a API a devolva', async () => {
		const raiz = comNarracao();
		const fetch = (async () => new Response('invalid key', {status: 401})) as unknown as typeof globalThis.fetch;
		const {base} = pedido(raiz, fetch);
		const erro = await gerarNaElevenlabs(base).catch((e: Error) => e);
		expect((erro as Error).message).not.toContain('sk_teste');
	});

	it('áudio vazio é erro; o sinal abortado impede a chamada', async () => {
		const raiz = comNarracao();
		const vazio = (async () => new Response(new Uint8Array(), {status: 200})) as unknown as typeof globalThis.fetch;
		await expect(gerarNaElevenlabs(pedido(raiz, vazio).base)).rejects.toThrow(/áudio vazio/);
		const c = new AbortController();
		c.abort();
		let chamou = false;
		const fetch = (async () => ((chamou = true), audio('x'))) as unknown as typeof globalThis.fetch;
		await expect(gerarNaElevenlabs(pedido(raiz, fetch, {sinal: c.signal}).base)).rejects.toThrow();
		expect(chamou).toBe(false);
	});
});
