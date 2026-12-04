import {afterEach, describe, expect, it} from 'vitest';
import {ErroEsquema} from './esquemas';
import {NOMES_FERRAMENTA} from './fases';
import {escrever, limparRaizes, raizDeTeste} from './fixtures';
import {RAIZ_PADRAO} from './historico';
import {carregarPapeis, lerPapel, papelPorNome} from './papeis';
import {secaoDoGuia} from './contexto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

afterEach(limparRaizes);

const VALIDO = `---
nome: critico
descricao: Um papel de teste que só lê e registra.
fases: prova, completo
ferramentas: read, grep, revisao_registrar
guia: 10. Conferência medida
modelo: anthropic/claude-opus-5-5
---
Leia o vídeo e diga o que viu, sem inventar.
`;

describe('lerPapel', () => {
	it('lê o frontmatter em dados e deixa o resto como as instruções', () => {
		expect(lerPapel(VALIDO, 'harness/papeis/critico.md')).toEqual({
			nome: 'critico',
			descricao: 'Um papel de teste que só lê e registra.',
			fases: ['prova', 'completo'],
			ferramentas: ['read', 'grep', 'revisao_registrar'],
			guia: ['10. Conferência medida'],
			modelo: 'anthropic/claude-opus-5-5',
			instrucoes: 'Leia o vídeo e diga o que viu, sem inventar.',
		});
	});

	it('o guia é opcional', () => {
		const sem = VALIDO.replace('guia: 10. Conferência medida\n', '');
		expect(lerPapel(sem, 'harness/papeis/critico.md').guia).toBeUndefined();
	});

	it.each([
		['sem frontmatter', 'só texto', /falta o frontmatter/],
		['linha sem chave', VALIDO.replace('fases: prova, completo', 'fases'), /sem "chave: valor"/],
		['campo repetido', VALIDO.replace('modelo:', 'nome: outro\nmodelo:'), /"nome" aparece duas vezes/],
		['campo que o papel não tem', VALIDO.replace('modelo:', 'temperatura: 1\nmodelo:'), /temperatura/],
		['fase que não existe', VALIDO.replace('prova, completo', 'prova, estreia'), /\/fases\/1/],
		['ferramenta que não existe', VALIDO.replace('read, grep', 'read, digitar'), /\/ferramentas\/1/],
		['modelo sem provedor', VALIDO.replace('anthropic/claude-opus-5-5', 'claude-opus-5-5'), /\/modelo/],
		['sem instruções', VALIDO.replace(/Leia o vídeo[^\n]*\n/, ''), /\/instrucoes/],
		['sem ferramentas', VALIDO.replace('ferramentas: read, grep, revisao_registrar\n', 'ferramentas:\n'), /\/ferramentas/],
		['nome que não é do arquivo', VALIDO.replace('nome: critico', 'nome: outro'), /tem de ser o do arquivo/],
	])('recusa %s, dizendo o arquivo', (_nome, texto, erro) => {
		expect(() => lerPapel(texto, 'harness/papeis/critico.md')).toThrow(ErroEsquema);
		expect(() => lerPapel(texto, 'harness/papeis/critico.md')).toThrow(/harness\/papeis\/critico\.md/);
		expect(() => lerPapel(texto, 'harness/papeis/critico.md')).toThrow(erro);
	});
});

describe('carregarPapeis', () => {
	it('acrescentar um papel é acrescentar um arquivo: nada em código muda', () => {
		const raiz = raizDeTeste('x');
		expect(carregarPapeis(raiz)).toEqual({});
		escrever(raiz, 'harness/papeis/critico.md', VALIDO);
		escrever(raiz, 'harness/papeis/notas.txt', 'não é um papel');
		expect(Object.keys(carregarPapeis(raiz))).toEqual(['critico']);
		escrever(raiz, 'harness/papeis/outro.md', VALIDO.replace('nome: critico', 'nome: outro'));
		expect(Object.keys(carregarPapeis(raiz))).toEqual(['critico', 'outro']);
	});

	it('um arquivo ruim derruba a carga, com o arquivo no erro', () => {
		const raiz = raizDeTeste('x');
		escrever(raiz, 'harness/papeis/critico.md', VALIDO);
		escrever(raiz, 'harness/papeis/torto.md', 'sem frontmatter');
		expect(() => carregarPapeis(raiz)).toThrow(/harness\/papeis\/torto\.md/);
	});

	it('papelPorNome lista os que existem quando o nome não existe', () => {
		const papeis = {critico: lerPapel(VALIDO, 'harness/papeis/critico.md')};
		expect(papelPorNome(papeis, 'critico').nome).toBe('critico');
		expect(() => papelPorNome(papeis, 'diretor')).toThrow(/Não há o papel "diretor".*critico/);
	});
});

describe('o papel revisor, o arquivo de verdade', () => {
	const revisor = () => papelPorNome(carregarPapeis(RAIZ_PADRAO), 'revisor');

	it('só existe ele, nas fases prova e completo, com o modelo padrão do desenho', () => {
		expect(Object.keys(carregarPapeis(RAIZ_PADRAO))).toEqual(['revisor']);
		expect(revisor()).toMatchObject({fases: ['prova', 'completo'], modelo: 'anthropic/claude-opus-5-5'});
	});

	it('é só de leitura: sem write, edit nem bash, e só as ferramentas do harness que a revisão usa', () => {
		const f: string[] = revisor().ferramentas;
		for (const escrita of ['write', 'edit', 'bash']) expect(f).not.toContain(escrita);
		expect(f).toEqual(expect.arrayContaining(['read', 'folha', 'revisao_registrar']));
		const doHarness = f.filter((n) => (NOMES_FERRAMENTA as readonly string[]).includes(n));
		expect(doHarness).toEqual(['folha', 'revisao_registrar']); // sem video_estado: o ANDAMENTO tem as justificativas
	});

	it('as seções do guia que ele recebe existem, e as instruções dizem o que o guia pede', () => {
		const guia = readFileSync(join(RAIZ_PADRAO, 'docs', 'guia-de-producao.md'), 'utf8');
		for (const titulo of revisor().guia ?? []) expect(secaoDoGuia(guia, titulo), titulo).not.toBeNull();
		expect(revisor().instrucoes).toMatch(/Quadros a cada 0,5 s/);
		expect(revisor().instrucoes).toMatch(/não verificável/);
		expect(revisor().instrucoes).toMatch(/revisao_registrar/);
	});
});
