import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {criarAdaptadorFalso} from './adaptador-falso';
import {caminhoDaPasta, chavesGuardadas, CONFIGURACOES_PADRAO, gravarConfiguracoes, lerConfiguracoes, normalizar, provedoresDoPi, validarPastaDoTemplate} from './configuracao';
import type {Mensagem} from './contrato';
import {criarPonteReal} from './ponte-real';

let pasta: string;
beforeEach(() => void (pasta = mkdtempSync(join(tmpdir(), 'estudio-config-'))));
afterEach(() => rmSync(pasta, {recursive: true, force: true}));

const TOKEN = 'sk-ant-oat01-SEGREDO-que-nunca-sai';
const authDoPi = () => {
	mkdirSync(join(pasta, 'pi'), {recursive: true});
	writeFileSync(join(pasta, 'pi', 'auth.json'), JSON.stringify({anthropic: {type: 'oauth', access: TOKEN, refresh: TOKEN, expires: 1}, 'openai-codex': {type: 'oauth', access: TOKEN}, outro: {type: 'api_key', key: TOKEN}}));
};

describe('estudio.json', () => {
	it('sem arquivo (ou com lixo) vale o padrão; o primeiro uso não está concluído', () => {
		const arquivo = join(pasta, 'estudio.json');
		expect(lerConfiguracoes(arquivo)).toEqual(CONFIGURACOES_PADRAO);
		writeFileSync(arquivo, '{não é json');
		expect(lerConfiguracoes(arquivo).primeiroUso.concluido).toBe(false);
	});

	it('grava só o que veio, junta o primeiro uso por dentro e descarta o que o formato não prevê', () => {
		const arquivo = join(pasta, 'sub', 'estudio.json');
		gravarConfiguracoes(arquivo, {raciocinio: 'alto', pastaDoTemplate: '/x', primeiroUso: {concluido: false, modelo: 'claude-opus-5-5'}});
		const r = gravarConfiguracoes(arquivo, {mostrarBroto: false, movimento: 'reduzido', primeiroUso: {concluido: true}});
		expect(r).toMatchObject({raciocinio: 'alto', mostrarBroto: false, movimento: 'reduzido', pastaDoTemplate: '/x', primeiroUso: {concluido: true, modelo: 'claude-opus-5-5'}});
		expect(lerConfiguracoes(arquivo)).toEqual(r);
		expect(normalizar({raciocinio: 'enorme', movimento: 'turbo', orcamentoDeVoz: 5000, bloquearEscritas: false, segredo: 'x'})).toEqual(CONFIGURACOES_PADRAO);
		expect(existsSync(`${arquivo}.${process.pid}.tmp`)).toBe(false);
	});

	it('um estudio.json antigo continua valendo: a pasta do primeiro uso vira a pasta do template; orçamento e bloqueio de escrita somem', () => {
		const antigo = {modelo: 'claude-sonnet-5-5', orcamentoDeVoz: 5000, bloquearEscritas: true, primeiroUso: {concluido: true, pasta: '/repos/template'}};
		expect(normalizar(antigo)).toEqual({...CONFIGURACOES_PADRAO, modelo: 'claude-sonnet-5-5', pastaDoTemplate: '/repos/template', primeiroUso: {concluido: true}});
	});
});

describe('a pasta do template', () => {
	/** Um template mínimo: o que `validarPastaDoTemplate` pede e nada mais. */
	const template = (nome: string, faltando: string[] = []) => {
		const raiz = join(pasta, nome);
		const faz = (caminho: string, conteudo = '') => {
			if (faltando.includes(caminho)) return;
			mkdirSync(join(raiz, caminho, '..'), {recursive: true});
			writeFileSync(join(raiz, caminho), conteudo);
		};
		mkdirSync(join(raiz, 'src', 'videos'), {recursive: true});
		faz('remotion.config.ts');
		faz('package.json', JSON.stringify({scripts: faltando.includes('script') ? {} : {novo: 'bun scripts/novo-video.mjs'}}));
		faz('harness/pi/index.ts');
		return raiz;
	};

	it('um template (remotion.config.ts, src/videos/, o script novo e a extensão do pi) vale; a barra do fim e o ~ se resolvem', () => {
		const raiz = template('boa');
		expect(validarPastaDoTemplate(raiz)).toEqual({ok: true, raiz});
		expect(validarPastaDoTemplate(`${raiz}/`)).toEqual({ok: true, raiz});
		expect(caminhoDaPasta('~/repos/x', '/aqui', '/home/dono')).toBe('/home/dono/repos/x');
		expect(caminhoDaPasta('rel/x', '/aqui', '/home/dono')).toBe('/aqui/rel/x');
	});

	it('o que não é template diz tudo o que falta, no texto que vai para o campo', () => {
		const sem = validarPastaDoTemplate(template('sem', ['remotion.config.ts', 'script']));
		expect(sem).toEqual({ok: false, erro: 'Esta pasta não parece o template: falta remotion.config.ts, o script "novo" no package.json.'});
		expect(validarPastaDoTemplate(template('sem-pi', ['harness/pi/index.ts']))).toMatchObject({ok: false, erro: expect.stringContaining('harness/pi/index.ts')});
		expect(validarPastaDoTemplate(join(pasta, 'nao-existe'))).toMatchObject({ok: false, erro: expect.stringMatching(/não é uma pasta que existe/)});
		expect(validarPastaDoTemplate('  ')).toMatchObject({ok: false});
		expect(validarPastaDoTemplate(pasta)).toMatchObject({ok: false}); // existe, mas não é um template
	});
});

describe('o que se diz do pi e das chaves', () => {
	it('provedores: só o id e o tipo de login, nunca o token', () => {
		authDoPi();
		const lista = provedoresDoPi(join(pasta, 'pi'));
		expect(lista).toEqual([{id: 'anthropic', login: 'oauth'}, {id: 'openai-codex', login: 'oauth'}, {id: 'outro', login: 'chave'}]);
		expect(JSON.stringify(lista)).not.toContain('SEGREDO');
		expect(provedoresDoPi(join(pasta, 'nao-existe'))).toEqual([]);
	});

	it('chaves: onde estão e se existem, sem ler o conteúdo', () => {
		authDoPi();
		writeFileSync(join(pasta, 'elevenlabs.key'), 'xi-SEGREDO');
		expect(chavesGuardadas(pasta, join(pasta, 'pi')).find((c) => c.id === 'produto')).toMatchObject({rotulo: 'Login do produto', existe: false});
		writeFileSync(join(pasta, 'produto.json'), JSON.stringify({produtos: {agro: {url: 'http://localhost:4200', email: 'a@b.c', senha: 'SEGREDO'}}}));
		const chaves = chavesGuardadas(pasta, join(pasta, 'pi'));
		expect(chaves).toMatchObject([{id: 'elevenlabs', existe: true}, {id: 'produto', existe: true}, {id: 'pi', existe: true}]);
		expect(chaves[1]!.onde).toMatch(/produto\.json$/);
		expect(JSON.stringify(chaves)).not.toContain('SEGREDO');
		expect(JSON.stringify(chaves)).not.toContain('a@b.c');
	});
});

describe('a ponte real e as preferências', () => {
	it('config_gravar grava no disco e devolve a mensagem `config` com os logins do pi, sem nenhum segredo', async () => {
		authDoPi();
		const ponte = criarPonteReal({raiz: pasta, criarAdaptador: criarAdaptadorFalso().criar, pastas: {configuracao: pasta, pi: join(pasta, 'pi')}});
		const msgs: Mensagem[] = [];
		ponte.assinar((m) => msgs.push(m));
		expect(await ponte.enviar({tipo: 'config_ler'})).toEqual({ok: true});
		expect(msgs[0]).toMatchObject({tipo: 'config', config: {primeiroUso: {concluido: false}}, piEncontrado: true, provedores: [{id: 'anthropic'}, {id: 'openai-codex'}, {id: 'outro'}]});
		await ponte.enviar({tipo: 'config_gravar', config: {mostrarBroto: false, primeiroUso: {concluido: true, modelo: 'claude-opus-5-5'}}});
		expect(msgs.at(-1)).toMatchObject({tipo: 'config', config: {mostrarBroto: false, primeiroUso: {concluido: true}}});
		const emDisco = readFileSync(join(pasta, 'estudio.json'), 'utf8');
		expect(JSON.parse(emDisco)).toMatchObject({mostrarBroto: false});
		expect(emDisco).not.toContain('SEGREDO');
		expect(JSON.stringify(msgs)).not.toContain('SEGREDO');
		await ponte.fechar();
	});
});
