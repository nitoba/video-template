import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {atualizarAndamento, gerarAndamento, registrar, registrarVeto} from './andamento';
import {reduzir, type Estado} from './estado';
import {agente, ATE_A_PROVA, ATE_O_TRATAMENTO, briefing, gravarHistorico, limparRaizes, montar, raizDeTeste, TRATAMENTO, TRATAMENTO_APROVADO, type Passo} from './fixtures';
import {ler} from './historico';

afterEach(limparRaizes);

const estadoDe = (passos: Passo[]): [Estado, ReturnType<typeof montar>] => {
	const eventos = montar(passos);
	return [reduzir(eventos, 'x'), eventos];
};

describe('gerarAndamento: a revisão de contexto limpo', () => {
	it('mostra o veredito ao lado do render, com ou sem conferência', () => {
		const render: Passo = {tipo: 'render_feito', alcance: 'prova', artefato: {caminho: 'out/x.mp4', hash: 'abcdef123456'}, por: agente}; // 10
		const revisao: Passo = {tipo: 'item_publicado', item: 'revisao-10', tipoItem: 'revisao', titulo: 'r', artefatos: [], sessao: 'rev-1', revisao: {render: 10, veredito: 'refazer'}, por: agente}; // 11
		const [sem] = estadoDe([...ATE_A_PROVA, render]);
		expect(gerarAndamento(sem)).not.toContain('revisão');
		const [com] = estadoDe([...ATE_A_PROVA, render, revisao]);
		expect(gerarAndamento(com)).toContain('· ainda sem conferência · revisão 11: refazer');
		const [conferido] = estadoDe([...ATE_A_PROVA, render, revisao, {tipo: 'conferencia_feita', render: 10, achados: []}]);
		expect(gerarAndamento(conferido)).toContain('todos os achados respondidos · revisão 11: refazer');
	});
});

describe('gerarAndamento', () => {
	it('mostra a fase, o briefing e os padrões aplicados de um vídeo recém-criado', () => {
		const [e] = estadoDe(ATE_O_TRATAMENTO.slice(0, 1));
		const md = gerarAndamento(e);
		expect(md).toContain('# Validação · andamento');
		expect(md).toContain('**Fase atual:** 0. Pedido e briefing');
		expect(md).toContain('**Marca:** ibs · **Narração:** sim · **Duração:** 60 s · **Formato:** horizontal');
		expect(md).toContain('- [ ] 0. Pedido e briefing');
		expect(md).not.toContain('## Aguardando você');
	});

	it('marca as fases concluídas e diz o que cada portão espera, com o comando para aprovar', () => {
		const [e, eventos] = estadoDe([...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato: TRATAMENTO, por: agente}]);
		const md = gerarAndamento(e, eventos);
		expect(md).toContain('- [x] 0. Pedido e briefing');
		expect(md).toContain('- [ ] 3. Tratamento e storyboard · aguardando aprovação (pedido 5): o tratamento');
		expect(md).toContain('## Aguardando você');
		expect(md).toContain('`bun run harness aprovar x 5`');
		expect(md).toContain('src/videos/x/tratamento.md (aaa)');
	});

	it('o portão de confirmação e o de custo dizem o que esperam', () => {
		const [telas] = estadoDe([...TRATAMENTO_APROVADO, {tipo: 'portao_pedido', fase: 'telas', resumo: 'no ar?', por: agente}]);
		expect(gerarAndamento(telas)).toContain('- [ ] 4. Telas reais · aguardando confirmação (pedido 7): no ar?');
		const [narracao] = estadoDe([
			...ATE_A_PROVA,
			{tipo: 'portao_pedido', fase: 'prova', resumo: 'p', artefato: {caminho: 'out/x.mp4', hash: 'b'}, por: agente},
			{tipo: 'portao_aprovado', pedido: 10},
			{tipo: 'portao_pedido', fase: 'narracao', resumo: 'voz', custo: {servico: 'elevenlabs', creditos: 68}, por: agente},
		]);
		expect(gerarAndamento(narracao)).toContain('aguardando aprovação do custo (pedido 12): voz');
		expect(gerarAndamento(narracao)).toContain('custo 68 créditos (elevenlabs)');
	});

	it('com os eventos, a aprovação ganha a data', () => {
		const [e, eventos] = estadoDe(ATE_A_PROVA);
		expect(gerarAndamento(e, eventos)).toContain('aprovado em 26/11/2026');
		expect(gerarAndamento(e)).toContain('· aprovado\n');
	});

	it('lista os achados pendentes da conferência com o id, e os comentários abertos', () => {
		const achado = {id: 'parado@0.00', origem: 'conferir' as const, tipo: 'parado', em: 0, marco: 'escreve', texto: 'Trecho parado de 1 s'};
		const [e] = estadoDe([
			...ATE_A_PROVA,
			{tipo: 'render_feito', alcance: 'prova', artefato: {caminho: 'out/x.mp4', hash: 'b'.repeat(64)}, por: agente},
			{tipo: 'conferencia_feita', render: 10, achados: [achado], por: agente},
			{tipo: 'item_publicado', item: 'folha-1', tipoItem: 'folha', titulo: 'A folha', artefatos: [], sessao: 's1', por: agente},
			{tipo: 'comentario', item: 'folha-1', alvo: {quadro: 126, x: 1, y: 2, marco: 'revela'}, texto: 'o card corta'},
		]);
		const md = gerarAndamento(e);
		expect(md).toContain('1 achado(s) sem resposta');
		expect(md).toContain('`parado@0.00` (conferir, perto de escreve): Trecho parado de 1 s');
		expect(md).toContain('#13 em `folha-1` (quadro 126, revela) · não lido: o card corta');
		expect(md).toContain('- `folha-1` (folha): A folha');
	});

	it('mostra os custos e as decisões', () => {
		const [, ...resto] = ATE_O_TRATAMENTO;
		const antigo: Passo = {tipo: 'video_criado', briefing: briefing({orcamento: {servico: 'elevenlabs', creditos: 10000}})};
		const [e] = estadoDe([antigo, ...resto, {tipo: 'decisao', texto: 'fundo claro', onde: 'Video.tsx', por: agente}]);
		const md = gerarAndamento(e);
		expect(md).toContain('Aprovado: 0 · gasto: 0');
		expect(md).not.toMatch(/orçamento/i); // nem em histórico antigo, que ainda guarda o campo
		expect(md).toContain('- fundo claro (Video.tsx)');
	});
});

describe('registrar', () => {
	it('anexa ao histórico e regenera o ANDAMENTO.md', () => {
		const raiz = raizDeTeste('x');
		gravarHistorico(raiz, 'x', ATE_O_TRATAMENTO);
		const ev = registrar('x', {tipo: 'decisao', texto: 'usar papel quente', por: agente}, {raiz});
		expect(ev.seq).toBe(5);
		const md = readFileSync(join(raiz, 'src/videos/x/ANDAMENTO.md'), 'utf8');
		expect(md).toContain('- usar papel quente');
		expect(md).toContain('último evento: 5');
	});

	it('um evento impossível não entra e não mexe no andamento', () => {
		const raiz = raizDeTeste('x');
		gravarHistorico(raiz, 'x', ATE_O_TRATAMENTO.slice(0, 1));
		atualizarAndamento('x', {raiz});
		const antes = readFileSync(join(raiz, 'src/videos/x/ANDAMENTO.md'), 'utf8');
		expect(() => registrar('x', {tipo: 'comentario', item: 'nao-existe', texto: 'x', por: agente}, {raiz})).toThrow(/não foi publicado/);
		expect(readFileSync(join(raiz, 'src/videos/x/ANDAMENTO.md'), 'utf8')).toBe(antes);
		expect(ler('x', raiz)).toHaveLength(1);
	});

	it('registrarVeto guarda a sessão de quem foi barrado e a camada', () => {
		const raiz = raizDeTeste('x');
		gravarHistorico(raiz, 'x', ATE_O_TRATAMENTO.slice(0, 1));
		registrarVeto('x', agente, {ferramenta: 'write', motivo: 'o molde não se edita', camada: 'extensao_pi'}, {raiz});
		expect(ler('x', raiz).at(-1)).toMatchObject({tipo: 'veto', sessao: 's1', ferramenta: 'write', camada: 'extensao_pi'});
		expect(existsSync(join(raiz, 'src/videos/x/ANDAMENTO.md'))).toBe(true);
	});
});
