import {createHash} from 'node:crypto';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {artefatoDe, AUSENTE, guardarAprovado, hashArquivo, hasherDoDisco, lerAprovado, verificar} from './artefatos';
import {aplicar, reduzir, type Estado} from './estado';
import {ATE_O_TRATAMENTO, agente, humano, montar} from './fixtures';
import {podeEditar, podeUsar} from './regras';

let raiz: string;
const escrever = (caminho: string, conteudo: string | Buffer) => {
	mkdirSync(dirname(join(raiz, caminho)), {recursive: true});
	writeFileSync(join(raiz, caminho), conteudo);
};
const sha = (b: string | Buffer) => createHash('sha256').update(b).digest('hex');

beforeEach(() => void (raiz = mkdtempSync(join(tmpdir(), 'harness-art-'))));
afterEach(() => rmSync(raiz, {recursive: true, force: true}));

describe('hashArquivo', () => {
	it('é o sha256 do conteúdo, inclusive de arquivos maiores que o bloco de leitura', () => {
		escrever('a.txt', 'abc');
		expect(hashArquivo(join(raiz, 'a.txt'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
		const grande = Buffer.alloc(3 * (1 << 20) + 17, 7);
		escrever('grande.bin', grande);
		expect(hashArquivo(join(raiz, 'grande.bin'))).toBe(sha(grande));
	});

	it('hasherDoDisco lê relativo à raiz e trata arquivo que sumiu como "ausente"', () => {
		escrever('out/x.mp4', 'video');
		const hash = hasherDoDisco(raiz);
		expect(hash('out/x.mp4')).toBe(sha('video'));
		expect(hash('out/nao-existe.mp4')).toBe(AUSENTE);
		expect(artefatoDe(raiz, 'out/x.mp4')).toEqual({caminho: 'out/x.mp4', hash: sha('video')});
	});
});

describe('portão: pedido, mudança, aprovado, vencido', () => {
	const caminho = 'src/videos/x/tratamento.md';
	const pedidoDe = (hash: string) => ({tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato: {caminho, hash}, por: agente}) as const;

	it('o ciclo completo, com o arquivo em disco', () => {
		escrever(caminho, 'versão 1');
		const hasher = hasherDoDisco(raiz);
		const v1 = artefatoDe(raiz, caminho);

		// pedido
		let e = reduzir(montar([...ATE_O_TRATAMENTO, {...pedidoDe(v1.hash)}]), 'x');
		expect(e.portoes.tratamento?.situacao).toBe('pendente');
		expect(verificar(e, hasher).portoes.tratamento?.situacao).toBe('pendente'); // só o aprovado é vigiado

		// mudança pedida
		const eventos = montar([...ATE_O_TRATAMENTO, pedidoDe(v1.hash), {tipo: 'mudanca_pedida', pedido: 5, texto: 'mais curto'}]);
		expect(verificar(reduzir(eventos, 'x'), hasher).portoes.tratamento?.situacao).toBe('mudanca');

		// aprovado
		e = reduzir(montar([...ATE_O_TRATAMENTO, pedidoDe(v1.hash), {tipo: 'portao_aprovado', pedido: 5, por: humano}]), 'x');
		expect(verificar(e, hasher).portoes.tratamento).toEqual({situacao: 'aprovado', pedido: 5, artefato: v1});

		// o arquivo muda: vencido, com o antes e o depois
		escrever(caminho, 'versão 2');
		const vencido = verificar(e, hasher);
		expect(vencido.portoes.tratamento).toEqual({situacao: 'vencido', pedido: 5, aprovado: v1, atual: sha('versão 2')});

		// e o arquivo volta ao aprovado: deixa de estar vencido
		escrever(caminho, 'versão 1');
		expect(verificar(vencido, hasher).portoes.tratamento).toEqual({situacao: 'aprovado', pedido: 5, artefato: v1});
	});

	it('arquivo apagado depois da aprovação também vence', () => {
		const e = reduzir(montar([...ATE_O_TRATAMENTO, pedidoDe('h'), {tipo: 'portao_aprovado', pedido: 5}]), 'x');
		expect(verificar(e, () => AUSENTE).portoes.tratamento).toMatchObject({situacao: 'vencido', atual: AUSENTE});
	});

	it('vencido não bloqueia nada e não volta a fase; é só aviso', () => {
		const aprovado = reduzir(montar([...ATE_O_TRATAMENTO, pedidoDe('h'), {tipo: 'portao_aprovado', pedido: 5}]), 'x');
		const vencido = verificar(aprovado, () => 'outro');
		expect(vencido.portoes.tratamento?.situacao).toBe('vencido');
		expect(vencido.fase).toBe(aprovado.fase);
		expect(podeEditar(vencido, 'src/videos/x/Video.tsx')).toMatchObject({ok: true, aviso: expect.any(String)});
		expect(podeUsar(vencido, 'item_publicar')).toEqual({ok: true});
		expect(podeUsar(vencido, 'tela_capturar')).toEqual(podeUsar(aprovado, 'tela_capturar'));
	});

	it('não altera o estado recebido, e um novo pedido sobre o vencido volta a pendente', () => {
		const aprovado = reduzir(montar([...ATE_O_TRATAMENTO, pedidoDe('h'), {tipo: 'portao_aprovado', pedido: 5}]), 'x');
		const antes = structuredClone(aprovado);
		const vencido = verificar(aprovado, () => 'outro');
		expect(aprovado).toEqual(antes);

		const eventos = montar([...ATE_O_TRATAMENTO, pedidoDe('h'), {tipo: 'portao_aprovado', pedido: 5}, pedidoDe('outro')]);
		const novo: Estado = aplicar(vencido, eventos[eventos.length - 1]!);
		expect(novo.portoes.tratamento).toMatchObject({situacao: 'pendente', pedido: 7});
	});

	it('portão de confirmação ou custo, que não vigia arquivo, nunca vence', () => {
		const e = reduzir(montar([...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'telas', resumo: 'no ar?', por: agente}, {tipo: 'portao_aprovado', pedido: 5}]), 'x');
		expect(verificar(e, () => 'qualquer').portoes.telas).toEqual({situacao: 'aprovado', pedido: 5});
	});
});

describe('o que cada aprovação viu', () => {
	const caminho = 'src/videos/x/tratamento.md';

	it('guarda texto por hash, uma vez, e lê de volta', () => {
		escrever(caminho, 'o que o dono viu');
		const a = artefatoDe(raiz, caminho);
		expect(guardarAprovado(raiz, 'x', a)).toBe(true);
		expect(guardarAprovado(raiz, 'x', a)).toBe(true); // idempotente
		escrever(caminho, 'depois');
		expect(lerAprovado(raiz, 'x', a.hash)).toBe('o que o dono viu');
	});

	it('não guarda o que mudou entre o pedido e a aprovação, nem binário, nem arquivo grande', () => {
		escrever(caminho, 'visto');
		const a = artefatoDe(raiz, caminho);
		escrever(caminho, 'trocado');
		expect(guardarAprovado(raiz, 'x', a)).toBe(false);
		expect(lerAprovado(raiz, 'x', a.hash)).toBeUndefined();

		escrever('out/x.mp4', 'video');
		expect(guardarAprovado(raiz, 'x', artefatoDe(raiz, 'out/x.mp4'))).toBe(false);
		escrever('src/videos/x/grande.json', Buffer.alloc((2 << 20) + 1, 65));
		expect(guardarAprovado(raiz, 'x', artefatoDe(raiz, 'src/videos/x/grande.json'))).toBe(false);
	});

	it('um hash que não é sha256 nunca vira caminho', () => {
		expect(lerAprovado(raiz, 'x', '../../historico.jsonl')).toBeUndefined();
		expect(guardarAprovado(raiz, 'x', {caminho, hash: '../escapa'})).toBe(false);
	});
});
