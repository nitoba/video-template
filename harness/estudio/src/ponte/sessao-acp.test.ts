import {existsSync, readFileSync, rmSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {ambienteDoPi, semearSessao} from './sessao-acp';

describe('ambienteDoPi: a chave da ElevenLabs só existe no processo do Estúdio', () => {
	it('tira do ambiente toda variável de ElevenLabs, mesmo as que vêm de fora e as que a ponte acrescenta', () => {
		const env = ambienteDoPi(
			{PATH: '/bin', HOME: '/h', ELEVENLABS_API_KEY: 'sk_1', ELEVEN_LABS_KEY: 'sk_2', xi_api_key: 'sk_3', XI_API_KEY: 'sk_4', ElevenLabsVoice: 'v', QUALQUER: undefined},
			{PI_BIN: 'pi', ELEVENLABS_EXTRA: 'sk_5'},
		);
		expect(env).toEqual({PATH: '/bin', HOME: '/h', PI_BIN: 'pi'});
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
