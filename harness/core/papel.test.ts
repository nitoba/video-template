import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {ATE_A_PROVA, ATE_O_TRATAMENTO, agente, escrever, executorFalso, gravarHistorico, limparRaizes, raizDeTeste} from './fixtures';
import {ler, RAIZ_PADRAO} from './historico';
import {carregarPapeis, papelPorNome} from './papeis';
import {comandoDoPapel, contextoDoPapel, ErroDePapel, progressoDoRegistro, rodarPapel, VARIAVEL_DO_PAPEL, VARIAVEL_DO_RENDER, VARIAVEL_DO_VIDEO} from './papel';
import {reduzir} from './estado';
import {artefatoDe} from './artefatos';

afterEach(limparRaizes);

const revisor = papelPorNome(carregarPapeis(RAIZ_PADRAO), 'revisor');
const ARQUIVO_DO_REVISOR = readFileSync(join(RAIZ_PADRAO, 'harness', 'papeis', 'revisor.md'), 'utf8');

/** Uma raiz com o papel revisor de verdade, o vídeo x na prova e um render registrado. */
function mundo() {
	const raiz = raizDeTeste('x', {
		'src/videos/x/tratamento.md': '# o tratamento',
		'src/videos/x/narracao.json': '{}',
		'src/videos/x/README.md': 'a rodada 2 corrigiu o corte porque ficou torto',
		'out/x.mp4': 'mp4',
	});
	escrever(raiz, 'harness/papeis/revisor.md', ARQUIVO_DO_REVISOR);
	gravarHistorico(raiz, 'x', [
		...ATE_A_PROVA,
		{tipo: 'decisao', texto: 'escolhi o corte seco por preferência minha', por: agente}, // 10
		{tipo: 'render_feito', alcance: 'prova', artefato: artefatoDe(raiz, 'out/x.mp4'), por: agente}, // 11
		{tipo: 'item_publicado', item: 'prova-11', tipoItem: 'prova', titulo: 'Prova', artefatos: [artefatoDe(raiz, 'out/x.mp4')], sessao: 's1', por: agente}, // 12
		{
			tipo: 'conferencia_feita',
			render: 11,
			por: agente,
			achados: [{id: 'parado@12.35', origem: 'conferir', tipo: 'parado', em: 12.35, marco: 'gancho', texto: 'trecho parado de 1,4 s'}],
		}, // 13
		{tipo: 'achado_respondido', conferencia: 13, achado: 'parado@12.35', resposta: 'planejado, porque é o respiro do hero', por: agente}, // 14
	]);
	return raiz;
}

describe('comandoDoPapel', () => {
	const comando = comandoDoPapel(revisor, {papel: 'revisor', slug: 'x'}, '/repo', 'CONTEXTO');

	it('é o pi não interativo, em JSON, sem sessão gravada, com a extensão do harness e só as ferramentas do papel', () => {
		expect(comando.comando).toBe('pi');
		const a = comando.args;
		expect(a.slice(0, 4)).toEqual(['-p', '--mode', 'json', '--no-session']);
		expect(a[a.indexOf('-e') + 1]).toBe('/repo/harness/pi/index.ts');
		expect(a[a.indexOf('--tools') + 1]).toBe(revisor.ferramentas.join(','));
		expect(a[a.indexOf('--model') + 1]).toBe('anthropic/claude-opus-5-5');
	});

	it('não herda nada que sujaria o contexto: outras extensões, skills, modelos de prompt, AGENTS.md e MCP', () => {
		for (const flag of ['--no-extensions', '--no-skills', '--no-prompt-templates', '--no-context-files', '--no-mcp']) expect(comando.args).toContain(flag);
	});

	it('as instruções do papel e o contexto entram como texto acrescentado ao prompt de sistema; a tarefa é a última palavra', () => {
		const a = comando.args;
		const textos = a.flatMap((x, i) => (a[i - 1] === '--append-system-prompt' ? [x] : []));
		expect(textos).toEqual([revisor.instrucoes, 'CONTEXTO']);
		expect(a.at(-1)).toMatch(/trabalho de revisor no vídeo x/);
	});

	it('passa o vídeo e o papel pelo ambiente, e o modelo pedido vale mais que o padrão do papel', () => {
		expect(comando.env).toEqual({[VARIAVEL_DO_VIDEO]: 'x', [VARIAVEL_DO_PAPEL]: 'revisor'});
		const outro = comandoDoPapel(revisor, {papel: 'revisor', slug: 'x', modelo: 'openai/gpt-5'}, '/repo', '');
		expect(outro.args[outro.args.indexOf('--model') + 1]).toBe('openai/gpt-5');
	});

	it('nenhuma ferramenta de escrita chega ao pi', () => {
		const tools = comando.args[comando.args.indexOf('--tools') + 1]!.split(',');
		expect(tools).not.toEqual(expect.arrayContaining(['write']));
		for (const t of ['write', 'edit', 'bash']) expect(tools).not.toContain(t);
	});
});

describe('contextoDoPapel: contexto limpo', () => {
	it('traz o render vigente, os arquivos e o relatório do conferir, e nada do histórico', () => {
		const raiz = mundo();
		const e = reduzir(ler('x', raiz), 'x');
		const texto = contextoDoPapel(revisor, e, ler('x', raiz), raiz);
		expect(texto).toContain('Render vigente (prova): out/x.mp4 (evento 11). Item dele no feed: prova-11.');
		expect(texto).toContain('narracao.json, tratamento.md');
		expect(texto).toContain('`parado@12.35` (conferir, perto de gancho, em 12.35 s): trecho parado de 1,4 s');
		expect(texto).toContain('## 10. Conferência medida');
		expect(texto).toContain('## 1. O que nos diferencia');
		// justificativas e decisões de quem construiu ficam de fora
		expect(texto).not.toContain('é o respiro do hero');
		expect(texto).not.toContain('preferência minha');
		expect(texto).not.toContain('rodada 2 corrigiu');
		expect(texto).not.toContain('historico.jsonl');
	});

	it('sem render, diz que não há', () => {
		const raiz = raizDeTeste('x', {'src/videos/x/tratamento.md': 't'});
		gravarHistorico(raiz, 'x', ATE_A_PROVA);
		expect(contextoDoPapel(revisor, reduzir(ler('x', raiz), 'x'), ler('x', raiz), raiz)).toContain('Ainda não há render prova registrado.');
	});
});

describe('rodarPapel, com um executor falso (nenhum teste chama o pi)', () => {
	const saida = (...registros: object[]) => registros.map((r) => JSON.stringify(r)).join('\n');
	const fim = (texto: string) => ({type: 'message_end', message: {role: 'assistant', content: [{type: 'text', text: texto}], stopReason: 'stop'}});

	it('roda o pi na raiz, com o ambiente do papel, e devolve a resposta final e os eventos que a sessão gravou', async () => {
		const raiz = mundo();
		const executar = executorFalso((_c, cwd) => {
			// a sessão do papel grava no histórico pelas ferramentas dela; aqui, um evento qualquer faz esse papel
			gravarHistorico(cwd, 'x', [{tipo: 'decisao', texto: 'registrado pelo revisor', por: agente}]);
			return {stdout: saida({type: 'session'}, {type: 'message_end', message: {role: 'user', content: 'oi'}}, fim('Revisão feita.'))};
		});
		const progresso: string[] = [];
		const r = await rodarPapel({papel: 'revisor', slug: 'x'}, {raiz, executar, progresso: (t) => progresso.push(t)});
		expect(executar.chamadas).toHaveLength(1);
		expect(executar.chamadas[0]).toMatchObject({comando: 'pi', env: {HARNESS_SLUG: 'x', HARNESS_PAPEL: 'revisor'}});
		expect(executar.chamadas[0]!.args).toContain('--no-session');
		expect(r.resposta).toBe('Revisão feita.');
		expect(r.novos).toEqual([expect.objectContaining({tipo: 'decisao', texto: 'registrado pelo revisor'})]);
		expect(r.erroDoModelo).toBeUndefined();
	});

	it('o contexto que o papel recebe sai do estado de agora, sem o histórico', async () => {
		const raiz = mundo();
		const executar = executorFalso();
		await rodarPapel({papel: 'revisor', slug: 'x'}, {raiz, executar});
		const a = executar.chamadas[0]!.args;
		const contexto = a[a.lastIndexOf('--append-system-prompt') + 1]!;
		expect(contexto).toContain('prova-11');
		expect(contexto).not.toContain('preferência minha');
	});

	it('mostra o progresso: uma linha por ferramenta que o papel chama', async () => {
		const raiz = mundo();
		const executar = executorFalso(() => ({stdout: saida({type: 'tool_execution_start', toolName: 'folha', args: {marcos: []}}, {type: 'message_update'}, {type: 'tool_execution_start', toolName: 'read', args: {path: 'out/folha-x.jpg'}})}));
		const progresso: string[] = [];
		await rodarPapel({papel: 'revisor', slug: 'x'}, {raiz, executar, progresso: (t) => progresso.push(t)});
		expect(progresso).toEqual(['[revisor] folha {"marcos":[]}', '[revisor] read {"path":"out/folha-x.jpg"}']);
		expect(progressoDoRegistro('não é json', 'revisor')).toBeUndefined();
	});

	it('um erro do provedor no fim aparece em erroDoModelo (o pi sai com 0 mesmo assim)', async () => {
		const raiz = mundo();
		const executar = executorFalso(() => ({stdout: saida({type: 'message_end', message: {role: 'assistant', content: [], stopReason: 'error', errorMessage: '401 sem credencial'}})}));
		const r = await rodarPapel({papel: 'revisor', slug: 'x'}, {raiz, executar});
		expect(r.erroDoModelo).toBe('401 sem credencial');
	});

	it('o modelo pedido vai para o --model', async () => {
		const raiz = mundo();
		const executar = executorFalso();
		await rodarPapel({papel: 'revisor', slug: 'x', modelo: 'openai/gpt-5'}, {raiz, executar});
		const a = executar.chamadas[0]!.args;
		expect(a[a.indexOf('--model') + 1]).toBe('openai/gpt-5');
	});

	it('o pi que sai com erro vira ErroDePapel com a cauda do stderr', async () => {
		const raiz = mundo();
		const executar = executorFalso(() => ({codigo: 1, stderr: 'No API key found for anthropic'}));
		await expect(rodarPapel({papel: 'revisor', slug: 'x'}, {raiz, executar})).rejects.toThrow(/saiu com código 1:\nNo API key found/);
	});

	it('o revisor nasce preso ao render vigente: seq e hash vão no ambiente', async () => {
		const raiz = mundo();
		const executar = executorFalso();
		await rodarPapel({papel: 'revisor', slug: 'x'}, {raiz, executar});
		expect(executar.chamadas[0]!.env).toEqual({HARNESS_SLUG: 'x', HARNESS_PAPEL: 'revisor', [VARIAVEL_DO_RENDER]: `11:${artefatoDe(raiz, 'out/x.mp4').hash}`});
	});

	it.each([
		['o render já tem revisão', (raiz: string) => gravarHistorico(raiz, 'x', [{tipo: 'item_publicado', item: 'revisao-11', tipoItem: 'revisao', titulo: 'r', artefatos: [], sessao: 'rev', revisao: {render: 11, veredito: 'entregar'}, por: agente}]), /já tem a revisão/],
		['o render não tem item no feed', (raiz: string) => gravarHistorico(raiz, 'x', [{tipo: 'render_feito', alcance: 'prova', artefato: artefatoDe(raiz, 'out/x.mp4'), por: agente}]), /não tem item no feed/],
		['o arquivo do render mudou no disco', (raiz: string) => escrever(raiz, 'out/x.mp4', 'render novo pela metade'), /mudou no disco desde o render 11/],
	] as const)('recusa antes de abrir o revisor quando %s', async (_nome, preparar, motivo) => {
		const raiz = mundo();
		preparar(raiz);
		const executar = executorFalso();
		await expect(rodarPapel({papel: 'revisor', slug: 'x'}, {raiz, executar})).rejects.toThrow(motivo);
		expect(executar.chamadas).toHaveLength(0);
	});

	it('recusa antes de chamar o pi: papel que não existe, fase em que ele não roda, vídeo legado', async () => {
		const raiz = mundo();
		const executar = executorFalso();
		await expect(rodarPapel({papel: 'diretor', slug: 'x'}, {raiz, executar})).rejects.toThrow(/Não há o papel "diretor".*revisor/);
		const cedo = raizDeTeste('y', {'src/videos/y/tratamento.md': 't'});
		escrever(cedo, 'harness/papeis/revisor.md', ARQUIVO_DO_REVISOR);
		gravarHistorico(cedo, 'y', ATE_O_TRATAMENTO);
		await expect(rodarPapel({papel: 'revisor', slug: 'y'}, {raiz: cedo, executar})).rejects.toThrow(/só roda nas fases prova, completo; o vídeo está em "tratamento"/);
		await expect(rodarPapel({papel: 'revisor', slug: 'antigo'}, {raiz, executar})).rejects.toThrow(ErroDePapel);
		expect(executar.chamadas).toHaveLength(0);
	});
});
