import {existsSync, readFileSync, rmSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {ambienteDoPi, semearSessao} from './sessao-acp';

describe('ambienteDoPi: a chave da Gemini API só existe no processo do Estúdio', () => {
	it('tira do ambiente toda variável da Gemini API, mesmo as que vêm de fora e as que a ponte acrescenta', () => {
		const env = ambienteDoPi(
			{PATH: '/bin', HOME: '/h', GEMINI_API_KEY: 'sk_1', GEMINI_API_KEY_FILE: '/k', google_api_key: 'sk_3', GOOGLE_API_KEY: 'sk_4', GeminiVoz: 'v', GOOGLE_CLOUD_PROJECT: 'p', QUALQUER: undefined},
			{PI_BIN: 'pi', GEMINI_EXTRA: 'sk_5'},
		);
		expect(env).toEqual({PATH: '/bin', HOME: '/h', GOOGLE_CLOUD_PROJECT: 'p', PI_BIN: 'pi'});
	});
});

describe('semearSessao', () => {
	const pastas: string[] = [];
	afterEach(() => pastas.splice(0).forEach((p) => rmSync(p, {recursive: true, force: true})));

	it('escreve a sessão do pi com o vídeo na entrada que a extensão lê', () => {
		const pasta = mkdtempSync(join(tmpdir(), 'estudio-semente-'));
		pastas.push(pasta);
		const {arquivo, id} = semearSessao({slug: 'meu-video', cwd: '/repo', pasta});
		expect(existsSync(arquivo)).toBe(true);
		const [cabecalho, entrada] = readFileSync(arquivo, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
		expect(cabecalho).toMatchObject({type: 'session', version: 3, id, cwd: '/repo'});
		expect(entrada).toMatchObject({type: 'custom', customType: 'video-harness', data: {slug: 'meu-video'}, parentId: null});
	});
});
