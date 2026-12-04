import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {arquivoDoProduto, lerCredencial, semSegredos} from './credenciais';
import {diretorioDaChave} from '../core/regras';

const pastas: string[] = [];
afterEach(() => void pastas.splice(0).forEach((p) => rmSync(p, {recursive: true, force: true})));

function arquivoCom(conteudo: string): string {
	const pasta = mkdtempSync(join(tmpdir(), 'produto-'));
	pastas.push(pasta);
	const arquivo = join(pasta, 'produto.json');
	writeFileSync(arquivo, conteudo);
	return arquivo;
}

const PRODUTO = {url: 'http://localhost:4200', login: '/#/login/agro', email: 'ana@exemplo.com', senha: 'SEGREDO-123', certificadora: 'PROGRAMA DEMONSTRAÇÃO', mailpit: 'http://localhost:8025'};

describe('lerCredencial', () => {
	it('mora ao lado da chave da Gemini API, fora do repositório', () => {
		expect(arquivoDoProduto()).toBe(join(diretorioDaChave(), 'produto.json'));
	});

	it('acha o produto pela origem da url, sem olhar o caminho nem o nome', () => {
		const arquivo = arquivoCom(JSON.stringify({produtos: {outro: {...PRODUTO, url: 'http://localhost:9999', senha: 'x'}, agro: PRODUTO}}));
		expect(lerCredencial('http://localhost:4200', arquivo)).toEqual({ok: true, credencial: PRODUTO});
		expect(lerCredencial('http://localhost:4200', arquivo)).toMatchObject({ok: true});
	});

	it('sem o login para aquela origem: diz isso, sem citar o arquivo', () => {
		const r = lerCredencial('http://localhost:5000', arquivoCom(JSON.stringify({produtos: {agro: PRODUTO}})));
		expect(r).toEqual({ok: false, motivo: 'não há login do produto cadastrado para http://localhost:5000'});
	});

	it('arquivo que não existe', () => {
		expect(lerCredencial('http://localhost:4200', join(tmpdir(), 'nao-existe', 'produto.json'))).toEqual({ok: false, motivo: 'não há login do produto cadastrado'});
	});

	it('JSON quebrado: o motivo nunca cita o texto lido (o erro do JSON.parse cita)', () => {
		const r = lerCredencial('http://localhost:4200', arquivoCom('{"produtos": {"agro": {"senha": "SEGREDO-123", }}}'));
		expect(r.ok).toBe(false);
		expect(JSON.stringify(r)).not.toContain('SEGREDO');
	});

	it('sem e-mail ou senha, recusa sem repetir o que há', () => {
		const r = lerCredencial('http://localhost:4200', arquivoCom(JSON.stringify({produtos: {agro: {...PRODUTO, senha: ''}}})));
		expect(r).toMatchObject({ok: false, motivo: expect.stringMatching(/não tem e-mail e senha/)});
		expect(JSON.stringify(r)).not.toContain('ana@exemplo.com');
	});

	it('o caminho de login e a certificadora são opcionais', () => {
		const r = lerCredencial('http://localhost:4200', arquivoCom(JSON.stringify({produtos: {agro: {url: PRODUTO.url, email: PRODUTO.email, senha: PRODUTO.senha}}})));
		expect(r).toEqual({ok: true, credencial: {url: PRODUTO.url, login: '/#/login', email: PRODUTO.email, senha: PRODUTO.senha}});
	});
});

describe('semSegredos', () => {
	it('tira a senha e o e-mail de onde estiverem', () => {
		expect(semSegredos('falhou com ana@exemplo.com e SEGREDO-123 (SEGREDO-123)', PRODUTO)).toBe('falhou com *** e *** (***)');
	});
});

describe('semSegredos com o código de verificação', () => {
	it('tira também o código, onde quer que apareça', () => {
		expect(semSegredos('falhou com 482915 para ana@exemplo.com e SEGREDO-123', {email: 'ana@exemplo.com', senha: 'SEGREDO-123', codigo: '482915'})).toBe('falhou com *** para *** e ***');
		expect(semSegredos('sem código ainda 482915', {email: 'ana@exemplo.com', senha: 'SEGREDO-123'})).toBe('sem código ainda 482915');
	});
});
