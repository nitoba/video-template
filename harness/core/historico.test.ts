import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {ErroEsquema} from './esquemas';
import {ErroHistorico} from './estado';
import {anexar, carregar, caminhoDoHistorico, ErroTrava, ler, temHistorico, travar} from './historico';
import {ErroRegra} from './regras';
import {agente, briefing, humano} from './fixtures';

let raiz: string;
const slug = 'meu-video';
const opcoes = () => ({raiz, esperaMs: 0, agora: () => new Date('2026-11-26T12:00:00.000Z')});
const pasta = () => join(raiz, 'src', 'videos', slug);
const trava = () => join(pasta(), '.trava');
const criar = () => anexar(slug, {tipo: 'video_criado', briefing: briefing(), por: humano}, opcoes());

beforeEach(() => {
	raiz = mkdtempSync(join(tmpdir(), 'harness-'));
	mkdirSync(pasta(), {recursive: true});
});
afterEach(() => rmSync(raiz, {recursive: true, force: true}));

describe('anexar', () => {
	it('numera os eventos de 1 em diante, carimba a hora e escreve uma linha JSON por evento', () => {
		const a = criar();
		const b = anexar(slug, {tipo: 'decisao', texto: 'sem Lottie', por: agente}, opcoes());
		expect([a.seq, b.seq]).toEqual([1, 2]);
		expect(b.em).toBe('2026-11-26T12:00:00.000Z');
		const linhas = readFileSync(caminhoDoHistorico(slug, raiz), 'utf8').trimEnd().split('\n');
		expect(linhas).toHaveLength(2);
		expect(JSON.parse(linhas[1]!)).toMatchObject({seq: 2, tipo: 'decisao', texto: 'sem Lottie'});
	});

	it('o seq continua crescendo ao reabrir o histórico (cada chamada lê o arquivo)', () => {
		criar();
		anexar(slug, {tipo: 'decisao', texto: 'a', por: humano}, opcoes());
		// "reabrir": nada em memória sobrevive entre as chamadas; só o arquivo
		const c = anexar(slug, {tipo: 'decisao', texto: 'b', por: humano}, opcoes());
		expect(c.seq).toBe(3);
		expect(ler(slug, raiz).map((e) => e.seq)).toEqual([1, 2, 3]);
	});

	it('o seq vem do arquivo: um evento escrito por fora também conta', () => {
		criar();
		const arquivo = caminhoDoHistorico(slug, raiz);
		const externo = {seq: 7, em: 'x', por: humano, tipo: 'decisao', texto: 'de fora'};
		writeFileSync(arquivo, `${readFileSync(arquivo, 'utf8')}${JSON.stringify(externo)}\n`);
		expect(anexar(slug, {tipo: 'decisao', texto: 'depois', por: humano}, opcoes()).seq).toBe(8);
	});

	it('nenhum caminho anexa portao_aprovado de agente: é recusado e o arquivo fica como estava', () => {
		criar();
		anexar(slug, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'x', por: agente}, opcoes());
		const antes = readFileSync(caminhoDoHistorico(slug, raiz), 'utf8');

		expect(() => anexar(slug, {tipo: 'portao_aprovado', pedido: 2, por: agente}, opcoes())).toThrow(ErroRegra);
		expect(() => anexar(slug, {tipo: 'portao_aprovado', pedido: 2, por: agente}, opcoes())).toThrow(/Quem aprova é você/);
		expect(readFileSync(caminhoDoHistorico(slug, raiz), 'utf8')).toBe(antes);
		expect(existsSync(trava())).toBe(false);

		const aprovado = anexar(slug, {tipo: 'portao_aprovado', pedido: 2, por: humano}, opcoes());
		expect(aprovado.tipo).toBe('portao_aprovado');
	});

	it('recusa o que deixaria o histórico impossível, sem escrever nada', () => {
		expect(() => anexar(slug, {tipo: 'decisao', texto: 'antes de existir', por: humano}, opcoes())).toThrow(ErroHistorico);
		expect(temHistorico(slug, raiz)).toBe(false);

		criar();
		expect(() => anexar(slug, {tipo: 'portao_aprovado', pedido: 99, por: humano}, opcoes())).toThrow(/não há portão vigente/);
		expect(ler(slug, raiz)).toHaveLength(1);
	});

	it('valida o evento na fronteira', () => {
		criar();
		const ruim = {tipo: 'decisao', por: humano} as never; // sem texto
		expect(() => anexar(slug, ruim, opcoes())).toThrow(ErroEsquema);
	});

	it('recusa slug que sai da pasta de vídeos', () => {
		expect(() => anexar('../fora', {tipo: 'decisao', texto: 'x', por: humano}, opcoes())).toThrow(/slug inválido/);
	});

	it('diz que a pasta não existe em vez de criá-la', () => {
		expect(() => anexar('nao-existe', {tipo: 'video_criado', briefing: briefing(), por: humano}, opcoes())).toThrow(/pasta do vídeo não existe/);
	});
});

describe('ler e carregar', () => {
	it('linha que não é JSON: o erro nomeia o arquivo e a linha', () => {
		criar();
		const arquivo = caminhoDoHistorico(slug, raiz);
		writeFileSync(arquivo, `${readFileSync(arquivo, 'utf8')}{"seq": 2, "tip\n`);
		expect(() => ler(slug, raiz)).toThrow(new RegExp(`${arquivo}:2: a linha não é JSON`));
	});

	it('linha que não cabe no esquema: o erro nomeia a linha e o campo', () => {
		criar();
		const arquivo = caminhoDoHistorico(slug, raiz);
		const ruim = JSON.stringify({seq: 2, em: 'x', por: humano, tipo: 'comentario', item: 'a'}); // sem texto
		writeFileSync(arquivo, `${readFileSync(arquivo, 'utf8')}${ruim}\n`);
		expect(() => ler(slug, raiz)).toThrow(new RegExp(`${arquivo}:2: .*texto`));
	});

	it('linha com tipo desconhecido é recusada, não ignorada', () => {
		const arquivo = caminhoDoHistorico(slug, raiz);
		writeFileSync(arquivo, `${JSON.stringify({seq: 1, em: 'x', por: humano, tipo: 'inventado'})}\n`);
		expect(() => ler(slug, raiz)).toThrow(/:1:/);
	});

	it('vídeo sem historico.jsonl é legado: só leitura, sem estado', () => {
		expect(temHistorico(slug, raiz)).toBe(false);
		expect(carregar(slug, raiz)).toEqual({legado: true, slug});
	});

	it('com histórico, carregar devolve o estado dobrado', () => {
		criar();
		expect(carregar(slug, raiz)).toMatchObject({slug, seq: 1, fase: 'pedido'});
	});
});

describe('trava por vídeo', () => {
	it('cria .trava com o pid e a libera ao terminar', () => {
		const t = travar(slug, opcoes());
		expect(readFileSync(trava(), 'utf8')).toBe(String(process.pid));
		t.liberar();
		expect(existsSync(trava())).toBe(false);
	});

	it('com a trava na mão de um processo vivo, o segundo escritor recebe o aviso e nada é escrito', () => {
		criar();
		const antes = readFileSync(caminhoDoHistorico(slug, raiz), 'utf8');
		writeFileSync(trava(), String(process.pid)); // um processo vivo é dono

		expect(() => anexar(slug, {tipo: 'decisao', texto: 'x', por: humano}, opcoes())).toThrow(ErroTrava);
		expect(() => anexar(slug, {tipo: 'decisao', texto: 'x', por: humano}, opcoes())).toThrow(new RegExp(`aberto em outro processo \\(pid ${process.pid}\\)`));
		expect(readFileSync(caminhoDoHistorico(slug, raiz), 'utf8')).toBe(antes);
		expect(readFileSync(trava(), 'utf8')).toBe(String(process.pid)); // não apagou a trava alheia
	});

	it('trava de um processo que morreu é recolhida e o anexar segue', () => {
		criar();
		const morto = spawnSync('true').pid!; // saiu, o pid não existe mais
		writeFileSync(trava(), String(morto));

		const e = anexar(slug, {tipo: 'decisao', texto: 'depois da queda', por: humano}, opcoes());
		expect(e.seq).toBe(2);
		expect(existsSync(trava())).toBe(false);
	});

	it('trava sem pid e antiga (o dono caiu no meio) também é recolhida', () => {
		criar();
		writeFileSync(trava(), '');
		const velha = new Date(Date.now() - 60_000);
		utimesSync(trava(), velha, velha);
		expect(anexar(slug, {tipo: 'decisao', texto: 'x', por: humano}, opcoes()).seq).toBe(2);
	});

	it('a trava é liberada mesmo quando o anexar falha', () => {
		expect(() => anexar(slug, {tipo: 'decisao', texto: 'x', por: humano}, opcoes())).toThrow(ErroHistorico);
		expect(existsSync(trava())).toBe(false);
	});

	it('liberar não apaga a trava de outro dono', () => {
		const t = travar(slug, opcoes());
		writeFileSync(trava(), String(spawnSync('true').pid));
		t.liberar();
		expect(existsSync(trava())).toBe(true);
	});
});
