import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {CAMINHO_DO_GUIA, contextoDaFase, secaoDoGuia} from './contexto';
import {reduzir} from './estado';
import {FASES, NOMES_FERRAMENTA, ORDEM_DAS_FASES} from './fases';
import {agente, ATE_A_PROVA, ATE_O_TRATAMENTO, limparRaizes, montar, raizDeTeste, TRATAMENTO, type Passo} from './fixtures';
import {RAIZ_PADRAO} from './historico';

afterEach(limparRaizes);

const guia = readFileSync(join(RAIZ_PADRAO, CAMINHO_DO_GUIA), 'utf8');
const estadoDe = (passos: Passo[]) => reduzir(montar(passos), 'x');

describe('secaoDoGuia', () => {
	const texto = ['# Guia', '', '## Um', 'a', '### Sub', 'b', '```', '## não é título', '```', '## Dois', 'c'].join('\n');

	it('pega do título ao próximo ##, com os ### dentro e ignorando blocos de código', () => {
		expect(secaoDoGuia(texto, 'Um')).toBe('## Um\na\n### Sub\nb\n```\n## não é título\n```');
		expect(secaoDoGuia(texto, 'Dois')).toBe('## Dois\nc');
	});

	it('título que não existe dá null (e ### não conta)', () => {
		expect(secaoDoGuia(texto, 'Tres')).toBeNull();
		expect(secaoDoGuia(texto, 'Sub')).toBeNull();
	});
});

describe('as seções que as fases pedem existem no guia de verdade', () => {
	it.each(FASES.flatMap((f) => f.guia.map((titulo) => [f.id, titulo] as const)))('%s: %s', (_fase, titulo) => {
		const secao = secaoDoGuia(guia, titulo);
		expect(secao).not.toBeNull();
		expect(secao!.length).toBeGreaterThan(100);
	});
});

describe('contextoDaFase', () => {
	const raiz = () => raizDeTeste('x');

	it('traz a fase, como avançar, as ferramentas da fase e as seções do guia', () => {
		const texto = contextoDaFase(estadoDe(ATE_O_TRATAMENTO), {raiz: raiz()});
		expect(texto).toContain('# Vídeo x: fase "tratamento"');
		expect(texto).toContain("Peça a aprovação com portao_pedir('tratamento')");
		expect(texto).toMatch(/Ferramentas desta fase: .*portao_pedir/);
		expect(texto).not.toMatch(/Ferramentas desta fase: .*\brender\b/);
		expect(texto).toContain('## 2. Roteiro');
		expect(texto).toContain('## Direção antes de efeito');
		expect(texto).not.toContain('## 6. Narração');
	});

	it('lista só as ferramentas que existem, quando a lista é dada', () => {
		const texto = contextoDaFase(estadoDe(ATE_O_TRATAMENTO), {raiz: raiz(), ferramentas: ['portao_pedir', 'render']});
		expect(texto).toContain('Ferramentas desta fase: portao_pedir.');
	});

	it('o portão: não pedido, pendente e aprovado', () => {
		expect(contextoDaFase(estadoDe(ATE_O_TRATAMENTO), {raiz: raiz()})).toContain('Portão da fase: ainda não pedido.');
		const pendente = estadoDe([...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato: TRATAMENTO, por: agente}]);
		expect(contextoDaFase(pendente, {raiz: raiz()})).toContain('aguardando aprovação (pedido 5): o tratamento');
		expect(contextoDaFase(estadoDe(ATE_O_TRATAMENTO.slice(0, 1)), {raiz: raiz()})).toContain('a fase não tem portão');
	});

	it('na prova entra o ciclo escrever → tipos → folha → render → conferir; na fase de roteiro não', () => {
		expect(contextoDaFase(estadoDe(ATE_A_PROVA), {raiz: raiz()})).toMatch(/Ciclo de cada rodada.*bun run tipos.*folha.*render.*conferir/);
		expect(contextoDaFase(estadoDe(ATE_O_TRATAMENTO), {raiz: raiz()})).not.toContain('Ciclo de cada rodada');
	});

	it('lista os comentários abertos', () => {
		const e = estadoDe([
			...ATE_O_TRATAMENTO,
			{tipo: 'item_publicado', item: 'tratamento-5', tipoItem: 'tratamento', titulo: 't', artefatos: [], sessao: 's1', por: agente},
			{tipo: 'comentario', item: 'tratamento-5', texto: 'falta o fecho'},
		]);
		expect(contextoDaFase(e, {raiz: raiz()})).toContain('- #6 em tratamento-5: falta o fecho');
	});

	it.each(ORDEM_DAS_FASES)('a fase %s monta sem seção faltando', (fase) => {
		const base = estadoDe(ATE_A_PROVA);
		const texto = contextoDaFase({...base, fase}, {raiz: raiz()});
		expect(texto).not.toContain('não está em docs/guia-de-producao.md');
		expect(NOMES_FERRAMENTA.length).toBeGreaterThan(0);
	});

	it('guia sem a seção: avisa no lugar dela em vez de calar', () => {
		const sem = raizDeTeste('y');
		const caminho = join(sem, CAMINHO_DO_GUIA);
		writeFileSync(caminho, '# vazio\n');
		expect(contextoDaFase(estadoDe(ATE_O_TRATAMENTO), {raiz: sem})).toContain('a seção "2. Roteiro" não está em docs/guia-de-producao.md');
	});
});
