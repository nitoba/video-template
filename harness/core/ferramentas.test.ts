import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {artefatoDe} from './artefatos';
import type {Autor, Evento} from './esquemas';
import {ehLegado, type Estado} from './estado';
import {FERRAMENTAS, usarFerramenta, type Resultado} from './ferramentas';
import {fasesDa, NOMES_FERRAMENTA} from './fases';
import {agente, ATE_O_TRATAMENTO, escrever, executorFalso, gravarHistorico, humano, limparRaizes, raizDeTeste, type Passo} from './fixtures';
import {carregar, ler} from './historico';

afterEach(limparRaizes);

const outro: Autor = {tipo: 'agente', sessao: {id: 's2', modelo: {provedor: 'anthropic', id: 'claude-opus-5-5'}, origem: 'terminal'}};
const narracao = {beatBase: 20, falas: [{n: 1, ini: 0, fim: 3, texto: '[serious] Olá, mundo.'}, {n: 2, ini: 3, fim: 6, texto: 'Segunda fala.'}]}; // 68 créditos em 4 tomadas
const CHAVE = 'sk_chave_de_teste';

type Corpo = {text: string};
type Mundo = ReturnType<typeof mundo>;

/** Uma raiz temporária com o vídeo `x`, executor e fetch falsos. Nada aqui roda um script nem toca a rede. */
function mundo(passos: Passo[], arquivos: Record<string, string> = {}) {
	const raiz = raizDeTeste('x', arquivos);
	gravarHistorico(raiz, 'x', passos);
	const chamadasDeFetch: {url: string; chave: string; texto: string}[] = [];
	let falharNaChamada = 0;
	const fetch = (async (url: string, init: RequestInit) => {
		chamadasDeFetch.push({url, chave: (init.headers as Record<string, string>)['xi-api-key']!, texto: (JSON.parse(init.body as string) as Corpo).text});
		if (chamadasDeFetch.length === falharNaChamada) return new Response('sem créditos', {status: 402});
		return new Response(Buffer.from(`mp3 ${chamadasDeFetch.length}`), {status: 200});
	}) as unknown as typeof globalThis.fetch;
	const executar = executorFalso();
	const deps = {raiz, executar, fetch, arquivoDaChave: join(raiz, 'chave.key')};
	const usar = (nome: string, entrada: unknown = {}, autor: Autor = agente): Promise<Resultado> => usarFerramenta(nome, entrada, {slug: 'x', autor, deps});
	const eventos = (): Evento[] => ler('x', raiz);
	const estado = (): Estado => {
		const e = carregar('x', raiz);
		if (ehLegado(e)) throw new Error('legado');
		return e;
	};
	return {raiz, deps, executar, chamadasDeFetch, usar, eventos, estado, falharNaChamada: (n: number) => (falharNaChamada = n)};
}

const ok = (r: Resultado) => {
	if (!r.ok) throw new Error(`esperava ok, veio: ${r.motivo}`);
	return r;
};
const recusa = (r: Resultado) => {
	if (r.ok) throw new Error(`esperava recusa, veio: ${r.texto}`);
	return r;
};

const TRATAMENTO_MD = 'src/videos/x/tratamento.md';

/** O vídeo no meio da fase de tratamento, com o arquivo escrito. */
const noTratamento = () => mundo(ATE_O_TRATAMENTO, {[TRATAMENTO_MD]: '# o tratamento'});

/** Até a prova aprovada: o vídeo está em `narracao`. Hash real no pedido do tratamento e da prova. */
function naNarracao(extra: Record<string, string> = {}, briefing: Partial<Estado['briefing']> = {}) {
	const m = mundo([], {[TRATAMENTO_MD]: '# o tratamento', 'src/videos/x/narracao.json': JSON.stringify(narracao), 'out/x.mp4': 'mp4', ...extra});
	const passos: Passo[] = ATE_O_TRATAMENTO.map((p) => (p.tipo === 'video_criado' ? {...p, briefing: {...p.briefing, ...briefing}} : p));
	gravarHistorico(m.raiz, 'x', [
		...passos,
		{tipo: 'portao_pedido', fase: 'tratamento', resumo: 't', artefato: artefatoDe(m.raiz, TRATAMENTO_MD), por: agente}, // 5
		{tipo: 'portao_aprovado', pedido: 5}, // 6
		{tipo: 'portao_pedido', fase: 'telas', resumo: 'no ar?', por: agente}, // 7
		{tipo: 'portao_aprovado', pedido: 7}, // 8
		{tipo: 'fase_concluida', fase: 'telas'}, // 9
		{tipo: 'portao_pedido', fase: 'prova', resumo: 'p', artefato: artefatoDe(m.raiz, 'out/x.mp4'), por: agente}, // 10
		{tipo: 'portao_aprovado', pedido: 10}, // 11
	]);
	return m;
}

async function aprovarCusto(m: Mundo) {
	const pedido = ok(await m.usar('portao_pedir', {fase: 'narracao', resumo: 'custo da voz'}));
	gravarHistorico(m.raiz, 'x', [{tipo: 'portao_aprovado', pedido: (pedido.dados as {pedido: number}).pedido}]);
}

describe('a lista FERRAMENTAS', () => {
	it('registra as ferramentas desta etapa, e só elas', () => {
		expect(FERRAMENTAS.map((f) => f.nome).sort()).toEqual([...NOMES_FERRAMENTA].sort());
	});

	it('cada uma tem nome, descrição em português, parâmetros e executar, e nada mais: a disponibilidade vem de fases.ts', () => {
		for (const f of FERRAMENTAS) {
			expect(Object.keys(f).sort()).toEqual(['descricao', 'executar', 'nome', 'parametros']);
			expect(f.descricao.length).toBeGreaterThan(30);
			expect(f.parametros).toMatchObject({type: 'object'});
			expect(fasesDa(f.nome).length).toBeGreaterThan(0);
		}
	});
});

describe('o despacho', () => {
	it('ferramenta desconhecida, argumento fora do esquema e vídeo que não existe são falhas, não recusas', async () => {
		const m = noTratamento();
		expect(recusa(await m.usar('nao_existe'))).toMatchObject({recusada: false, motivo: expect.stringMatching(/Ferramenta desconhecida: nao_existe/)});
		expect(recusa(await m.usar('decisao_registrar', {texto: 5}))).toMatchObject({recusada: false, motivo: expect.stringMatching(/decisao_registrar: \/texto/)});
		expect(recusa(await m.usar('decisao_registrar', {texto: 'x', extra: 1}))).toMatchObject({recusada: false});
		expect(recusa(await usarFerramenta('video_estado', {}, {slug: 'fantasma', autor: agente, deps: m.deps}))).toMatchObject({motivo: expect.stringMatching(/não existe.*video_criar/)});
		expect(recusa(await usarFerramenta('video_estado', {}, {autor: agente, deps: m.deps}))).toMatchObject({motivo: expect.stringMatching(/Nenhum vídeo nesta sessão/)});
	});

	it('vídeo legado: tudo recusado, e nada é gravado (não há histórico)', async () => {
		const m = noTratamento();
		mkdirSync(join(m.raiz, 'src/videos/antigo'));
		const r = recusa(await usarFerramenta('decisao_registrar', {texto: 'x'}, {slug: 'antigo', autor: agente, deps: m.deps}));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(/legado/)});
		expect(existsSync(join(m.raiz, 'src/videos/antigo/historico.jsonl'))).toBe(false);
	});

	it('ferramenta de outra fase: recusada com o caminho, e o agente deixa um veto da camada ferramenta', async () => {
		const m = noTratamento();
		const r = recusa(await m.usar('render', {alcance: 'prova'}));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(/só existe nas fases prova, completo.*portao_pedir\('tratamento'\)/)});
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'veto', sessao: 's1', ferramenta: 'render', camada: 'ferramenta'});
		expect(readFileSync(join(m.raiz, 'src/videos/x/ANDAMENTO.md'), 'utf8')).toContain('último evento: 5');
	});

	it('um humano recusado não deixa veto: o veto é do agente', async () => {
		const m = noTratamento();
		recusa(await m.usar('render', {alcance: 'prova'}, humano));
		expect(m.eventos().some((e) => e.tipo === 'veto')).toBe(false);
	});

	it('o executar que lança vira falha com a mensagem', async () => {
		const m = noTratamento();
		const r = recusa(await m.usar('briefing_atualizar', {campos: {}}));
		expect(r).toMatchObject({recusada: false, motivo: 'Nenhum campo para atualizar.'});
	});
});

describe('do pedido ao portão do tratamento', () => {
	it('briefing_atualizar, fase_concluir e portao_pedir com o hash do artefato; o andamento acompanha', async () => {
		const m = mundo(ATE_O_TRATAMENTO.slice(0, 1));
		ok(await m.usar('briefing_atualizar', {campos: {pedido: 'um vídeo do cartão', siglas: [{escrita: 'RAT', falada: 'ráti'}]}}));
		expect(m.estado().briefing).toMatchObject({pedido: 'um vídeo do cartão', siglas: [{escrita: 'RAT', falada: 'ráti'}]});
		recusa(await m.usar('briefing_atualizar', {campos: {inventado: 1}}));
		for (const fase of ['pedido', 'pasta', 'material']) ok(await m.usar('fase_concluir', {fase}));
		expect(m.estado().fase).toBe('tratamento');

		const semArquivo = recusa(await m.usar('portao_pedir', {fase: 'tratamento', resumo: 'x'}));
		expect(semArquivo.motivo).toMatch(/tratamento.md, ainda não existe/);

		escrever(m.raiz, TRATAMENTO_MD, '# o tratamento');
		const r = ok(await m.usar('portao_pedir', {fase: 'tratamento', resumo: 'três estruturas e o storyboard'}));
		expect(r.texto).toMatch(/Termine o turno.*bun run harness aprovar x \d+/);
		const pedido = m.eventos().at(-1)!;
		expect(pedido).toMatchObject({tipo: 'portao_pedido', fase: 'tratamento', artefato: artefatoDe(m.raiz, TRATAMENTO_MD)});
		expect(readFileSync(join(m.raiz, 'src/videos/x/ANDAMENTO.md'), 'utf8')).toContain('aguardando aprovação');
	});

	it('um segundo pedido com o primeiro pendente é recusado', async () => {
		const m = noTratamento();
		ok(await m.usar('portao_pedir', {fase: 'tratamento', resumo: 'a'}));
		expect(recusa(await m.usar('portao_pedir', {fase: 'tratamento', resumo: 'b'})).motivo).toMatch(/já tem um pedido pendente/);
	});

	it('o agente não tem como aprovar: nenhuma ferramenta faz isso, e o anexar recusa', async () => {
		const m = noTratamento();
		ok(await m.usar('portao_pedir', {fase: 'tratamento', resumo: 'a'}));
		expect(FERRAMENTAS.some((f) => /aprov/.test(f.nome))).toBe(false);
		expect(() => gravarHistorico(m.raiz, 'x', [{tipo: 'portao_aprovado', pedido: 5, por: agente}])).toThrow(/Quem aprova é você/);
		expect(m.estado().fase).toBe('tratamento');
	});

	it('telas e narração não se concluem sem o portão aprovado', async () => {
		const m = mundo([...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 't', artefato: {caminho: TRATAMENTO_MD, hash: 'aaa'}, por: agente}, {tipo: 'portao_aprovado', pedido: 5}]);
		expect(m.estado().fase).toBe('telas');
		expect(recusa(await m.usar('fase_concluir', {fase: 'telas'})).motivo).toMatch(/só conclui depois que o portão for confirmado/);
		const pedido = ok(await m.usar('portao_pedir', {fase: 'telas', resumo: 'servidores no ar?'}));
		recusa(await m.usar('fase_concluir', {fase: 'telas'}));
		gravarHistorico(m.raiz, 'x', [{tipo: 'portao_aprovado', pedido: (pedido.dados as {pedido: number}).pedido}]);
		ok(await m.usar('fase_concluir', {fase: 'telas'}));
	});
});

describe('decisões, metas, itens e comentários', () => {
	it('decisao_registrar e meta_definir entram no histórico e no andamento', async () => {
		const m = noTratamento();
		ok(await m.usar('decisao_registrar', {texto: 'fundo claro', onde: 'Video.tsx'}));
		ok(await m.usar('meta_definir', {condicao: {tipo: 'proximo_portao'}}));
		expect(m.estado().decisoes).toMatchObject([{texto: 'fundo claro', onde: 'Video.tsx'}]);
		expect(m.estado().metas).toEqual({s1: {tipo: 'proximo_portao'}});
		recusa(await m.usar('meta_definir', {condicao: {tipo: 'quando_eu_quiser'}}));
		expect(readFileSync(join(m.raiz, 'src/videos/x/ANDAMENTO.md'), 'utf8')).toContain('- fundo claro (Video.tsx)');
	});

	it('item_publicar calcula os hashes, exige que os arquivos existam e não aceita caminho fora do repositório', async () => {
		const m = noTratamento();
		escrever(m.raiz, 'out/folha-x.jpg', 'jpg');
		const r = ok(await m.usar('item_publicar', {tipoItem: 'folha', titulo: 'A folha', artefatos: ['out/folha-x.jpg']}));
		expect(r.dados).toEqual({item: 'folha-5'});
		expect(m.estado().itens['folha-5']).toMatchObject({sessao: 's1', artefatos: [artefatoDe(m.raiz, 'out/folha-x.jpg')]});
		expect(recusa(await m.usar('item_publicar', {tipoItem: 'folha', titulo: 'x', artefatos: ['out/nao-existe.jpg']})).motivo).toMatch(/não existem: out\/nao-existe.jpg/);
		expect(recusa(await m.usar('item_publicar', {tipoItem: 'folha', titulo: 'x', artefatos: ['../fora.txt']})).motivo).toMatch(/não está dentro do repositório/);
	});

	it('quem publica o item recebe o comentário na próxima video_estado, uma vez só; outra sessão não', async () => {
		const m = noTratamento();
		escrever(m.raiz, 'out/folha-x.jpg', 'jpg');
		ok(await m.usar('item_publicar', {tipoItem: 'folha', titulo: 'A folha', artefatos: ['out/folha-x.jpg'], item: 'folha-a'}));
		gravarHistorico(m.raiz, 'x', [{tipo: 'comentario', item: 'folha-a', texto: 'o título corta', alvo: {quadro: 126, x: 10, y: 20, marco: 'revela'}}]);

		const deOutra = ok(await m.usar('video_estado', {}, outro));
		expect(deOutra.dados).toMatchObject({pendentes: []});

		const primeira = ok(await m.usar('video_estado', {}, agente));
		expect(primeira.texto).toContain('Comentários que você ainda não tinha lido');
		expect(primeira.texto).toContain('o título corta');
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'comentario_entregue', comentario: 6, sessao: 's1'});

		const segunda = ok(await m.usar('video_estado', {}, agente));
		expect(segunda.dados).toMatchObject({pendentes: []});
	});

	it('comentario_resolver pede que o item novo exista e fecha o comentário', async () => {
		const m = noTratamento();
		escrever(m.raiz, 'out/folha-x.jpg', 'jpg');
		ok(await m.usar('item_publicar', {tipoItem: 'folha', titulo: 'A folha', artefatos: ['out/folha-x.jpg'], item: 'folha-a'}));
		gravarHistorico(m.raiz, 'x', [{tipo: 'comentario', item: 'folha-a', texto: 'corta'}]);
		expect(recusa(await m.usar('comentario_resolver', {comentario: 6, como: 'subi', item: 'folha-b'})).motivo).toMatch(/item "folha-b" não foi publicado/);
		ok(await m.usar('item_publicar', {tipoItem: 'folha', titulo: 'Depois', artefatos: ['out/folha-x.jpg'], item: 'folha-b'}));
		ok(await m.usar('comentario_resolver', {comentario: 6, como: 'subi', item: 'folha-b'}));
		expect(m.estado().comentarios).toEqual([]);
	});
});

describe('video_estado', () => {
	it('junta o contexto da fase e o andamento, e avisa da aprovação vencida sem bloquear', async () => {
		const m = mundo([], {[TRATAMENTO_MD]: 'versão aprovada'});
		gravarHistorico(m.raiz, 'x', [
			...ATE_O_TRATAMENTO,
			{tipo: 'portao_pedido', fase: 'tratamento', resumo: 't', artefato: artefatoDe(m.raiz, TRATAMENTO_MD), por: agente},
			{tipo: 'portao_aprovado', pedido: 5},
		]);
		escrever(m.raiz, TRATAMENTO_MD, 'versão que mudou depois');
		const r = ok(await m.usar('video_estado'));
		expect(r.texto).toContain('# Vídeo x: fase "telas"');
		expect(r.texto).toContain('## 4. Telas: reais primeiro');
		const hoje = new Date().toISOString().slice(0, 10).split('-').reverse().join('/'); // a aprovação é gravada agora, em UTC
		expect(r.texto).toContain(`aprovado em ${hoje}, mas o arquivo mudou desde então`);
		ok(await m.usar('decisao_registrar', {texto: 'segue'})); // nada foi bloqueado
	});
});

describe('render, conferir e responder aos achados', () => {
	const achado = (tipo: string, em: number, origem: 'conferir' | 'audio' = 'conferir') => ({id: `${tipo}@${em.toFixed(2)}`, origem, tipo, em, texto: `um ${tipo} em ${em}`});
	const relatorios = {
		conferir: {arquivo: 'out/x.mp4', imagem: {largura: 1920, altura: 1080, fps: 30, quadros: 560, duracao: 18.6, quadrosDaTimeline: 560}, som: null, parados: {total: 1, segundos: 1, porcento: 5}, achados: [achado('parado', 0), achado('salto', 10.8)]},
		audio: {trilha: 'public/x/trilha.wav', duracao: 18.6, duracaoDoVideo: 18.6, bpm: 90, beat: 20, curva: [], marcos: [], somAtrasado: [], semSom: [], achados: [achado('sem_som', 4.13, 'audio')]},
	};

	function naProva() {
		const m = mundo([], {[TRATAMENTO_MD]: 't'});
		gravarHistorico(m.raiz, 'x', [
			...ATE_O_TRATAMENTO,
			{tipo: 'portao_pedido', fase: 'tratamento', resumo: 't', artefato: artefatoDe(m.raiz, TRATAMENTO_MD), por: agente},
			{tipo: 'portao_aprovado', pedido: 5},
			{tipo: 'portao_pedido', fase: 'telas', resumo: 'no ar?', por: agente},
			{tipo: 'portao_aprovado', pedido: 7},
			{tipo: 'fase_concluida', fase: 'telas'},
		]);
		return m;
	}

	it('render grava o arquivo e o hash; o completo só existe na fase completo', async () => {
		const m = naProva();
		const deps = {...m.deps, executar: executorFalso((_c, cwd) => void escrever(cwd, 'out/x.mp4', 'mp4 renderizado'))};
		const r = ok(await usarFerramenta('render', {alcance: 'prova'}, {slug: 'x', autor: agente, deps}));
		expect(r.texto).toMatch(/Render prova pronto: out\/x.mp4/);
		const feito = m.eventos().at(-2);
		expect(feito).toMatchObject({tipo: 'render_feito', alcance: 'prova', artefato: artefatoDe(m.raiz, 'out/x.mp4')});
		// todo render é um item do feed, publicado pela sessão que o fez: é nele que os comentários chegam
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'item_publicado', item: `prova-${feito!.seq}`, tipoItem: 'prova', sessao: 's1', artefatos: [artefatoDe(m.raiz, 'out/x.mp4')]});
		expect(m.estado().renders.prova?.artefato.caminho).toBe('out/x.mp4');
		expect(recusa(await usarFerramenta('render', {alcance: 'completo'}, {slug: 'x', autor: agente, deps})).motivo).toMatch(/só existe na fase "completo"/);
	});

	it('render que falha não registra nada', async () => {
		const m = naProva();
		const deps = {...m.deps, executar: executorFalso(() => ({codigo: 1, stderr: 'bloco 0-219 falhou'}))};
		const r = recusa(await usarFerramenta('render', {alcance: 'prova'}, {slug: 'x', autor: agente, deps}));
		expect(r.motivo).toMatch(/bun run render x falhou.*bloco 0-219 falhou/s);
		expect(m.eventos().some((e) => e.tipo === 'render_feito')).toBe(false);
	});

	it('conferir pede render antes; depois registra os achados de conferir e audio, e achado_responder os fecha um a um', async () => {
		const m = naProva();
		expect(recusa(await m.usar('conferir')).motivo).toMatch(/Ainda não há render "prova"/);

		const deps = {
			...m.deps,
			executar: executorFalso((c, cwd) => {
				if (c.args[1] === 'render') escrever(cwd, 'out/x.mp4', 'mp4');
				if (c.args[1] === 'conferir') return {stdout: JSON.stringify(relatorios.conferir)};
				if (c.args[1] === 'audio') return {stdout: JSON.stringify(relatorios.audio)};
			}),
		};
		const usar = (nome: string, entrada: unknown = {}) => usarFerramenta(nome, entrada, {slug: 'x', autor: agente, deps});
		ok(await usar('render', {alcance: 'prova'}));
		const c = ok(await usar('conferir'));
		expect(c.texto).toMatch(/3 achados/);
		expect(c.texto).toContain('`salto@10.80`');
		expect((deps.executar as ReturnType<typeof executorFalso>).chamadas.find((x) => x.args[1] === 'conferir')!.args).toContain('out/x.mp4'); // fixa o arquivo do render
		expect(m.estado().renders.prova?.conferencia?.pendentes.map((a) => a.id)).toEqual(['parado@0.00', 'salto@10.80', 'sem_som@4.13']);

		expect(recusa(await usar('achado_responder', {achado: 'nao@1.00', resposta: 'x'})).motivo).toMatch(/não está pendente/);
		const um = ok(await usar('achado_responder', {achado: 'parado@0.00', resposta: 'planejado: hold de leitura'}));
		expect(um.texto).toMatch(/Faltam 2/);
		ok(await usar('achado_responder', {achado: 'salto@10.80', resposta: 'corte seco planejado'}));
		const fim = ok(await usar('achado_responder', {achado: 'sem_som@4.13', resposta: 'sem mickey mousing'}));
		expect(fim.texto).toMatch(/Não falta nenhum/);
	});
});

describe('narração: estimar, pedir o custo e gerar', () => {
	it('narracao_estimar não gasta: não chama a rede nem registra geração', async () => {
		const m = naNarracao();
		const r = ok(await m.usar('narracao_estimar'));
		expect(r.dados).toMatchObject({creditos: 68, jaGeradas: 0, creditosRestantes: 68});
		expect(m.chamadasDeFetch).toHaveLength(0);
	});

	it('portao_pedir("narracao") põe a estimativa no pedido; um orçamento antigo do briefing, se houver, ainda recusa com veto', async () => {
		const caro = naNarracao({}, {orcamento: {servico: 'elevenlabs', creditos: 50}});
		const r = recusa(await caro.usar('portao_pedir', {fase: 'narracao', resumo: 'x'}));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(/passa do orçamento antigo do briefing \(50/)});
		expect(caro.eventos().at(-1)).toMatchObject({tipo: 'veto', ferramenta: 'portao_pedir'});

		const m = naNarracao({}, {orcamento: {servico: 'elevenlabs', creditos: 100}});
		ok(await m.usar('portao_pedir', {fase: 'narracao', resumo: 'x'}));
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'portao_pedido', fase: 'narracao', custo: {servico: 'elevenlabs', creditos: 68}});
	});

	it('sem orçamento (o normal agora), a estimativa vira o pedido sem limite nenhum', async () => {
		const m = naNarracao();
		ok(await m.usar('portao_pedir', {fase: 'narracao', resumo: 'x'}));
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'portao_pedido', custo: {creditos: 68}});
	});

	it('briefing_atualizar não aceita orçamento novo, só orcamento null (para tirar o antigo)', async () => {
		const m = noTratamento();
		const r = await m.usar('briefing_atualizar', {campos: {orcamento: {servico: 'elevenlabs', creditos: 900}}});
		expect(r.ok ? '' : r.motivo).toMatch(/Não há mais orçamento por vídeo/);
		ok(await m.usar('briefing_atualizar', {campos: {orcamento: null}}));
		expect(m.estado().custos.orcamento).toBeNull();
	});

	it('sem o custo aprovado, narracao_gerar não roda e a rede não é tocada', async () => {
		const m = naNarracao();
		writeFileSync(m.deps.arquivoDaChave, CHAVE);
		expect(recusa(await m.usar('narracao_gerar')).motivo).toMatch(/só roda depois que o portão "narracao" for aprovado/);
		ok(await m.usar('portao_pedir', {fase: 'narracao', resumo: 'custo'})); // pedido, ainda não aprovado
		expect(recusa(await m.usar('narracao_gerar')).motivo).toMatch(/só roda depois que o portão/);
		expect(m.chamadasDeFetch).toHaveLength(0);
	});

	it('gera as quatro tomadas, registra cada uma, lê a chave na hora e nunca a mostra', async () => {
		const m = naNarracao();
		await aprovarCusto(m);
		expect(recusa(await m.usar('narracao_gerar')).motivo).toMatch(/Sem chave da ElevenLabs/); // a chave é lida na hora de gerar
		expect(m.chamadasDeFetch).toHaveLength(0);

		writeFileSync(m.deps.arquivoDaChave, `${CHAVE}\n`);
		process.env.ELEVENLABS_API_KEY = 'DO-AMBIENTE';
		let r: Resultado;
		try {
			r = ok(await m.usar('narracao_gerar'));
		} finally {
			delete process.env.ELEVENLABS_API_KEY;
		}
		expect(m.chamadasDeFetch.map((c) => c.chave)).toEqual([CHAVE, CHAVE, CHAVE, CHAVE]);
		expect(m.chamadasDeFetch.map((c) => c.texto)).toEqual(['[serious] Olá, mundo.', '[serious] Olá, mundo.', 'Segunda fala.', 'Segunda fala.']);
		expect(JSON.stringify(r)).not.toContain(CHAVE);
		expect(readFileSync(join(m.raiz, 'src/videos/x/ANDAMENTO.md'), 'utf8')).not.toContain(CHAVE);
		for (const arquivo of ['01-a', '01-b', '02-a', '02-b']) expect(existsSync(join(m.raiz, `public/x/voz/raw/${arquivo}.mp3`))).toBe(true);

		const geracoes = m.eventos().filter((e) => e.tipo === 'geracao_feita');
		expect(geracoes).toHaveLength(4);
		expect(geracoes[0]).toMatchObject({arquivo: 'public/x/voz/raw/01-a.mp3', custo: {servico: 'elevenlabs', creditos: 21}});
		expect(m.estado().custos).toMatchObject({aprovado: 68, gasto: 68});
		expect(JSON.stringify(m.eventos())).not.toContain(CHAVE);
	});

	it('chave que já foi gerada não gera de novo, nem na segunda chamada', async () => {
		const m = naNarracao();
		await aprovarCusto(m);
		writeFileSync(m.deps.arquivoDaChave, CHAVE);
		ok(await m.usar('narracao_gerar'));
		const de = m.chamadasDeFetch.length;
		const segunda = ok(await m.usar('narracao_gerar'));
		expect(segunda.texto).toMatch(/Nada a gerar/);
		expect(m.chamadasDeFetch).toHaveLength(de);
	});

	it('uma falha no meio para sem repetir; a próxima chamada gera só o que faltou, dentro do aprovado', async () => {
		const m = naNarracao();
		await aprovarCusto(m);
		writeFileSync(m.deps.arquivoDaChave, CHAVE);
		m.falharNaChamada(3);
		const r = recusa(await m.usar('narracao_gerar'));
		expect(r.motivo).toMatch(/HTTP 402.*Nada foi repetido/);
		expect(m.chamadasDeFetch).toHaveLength(3);
		expect(m.estado().custos.gasto).toBe(42);
		expect(Object.keys(m.estado().geracoes)).toHaveLength(2);

		m.falharNaChamada(0);
		ok(await m.usar('narracao_gerar'));
		expect(m.chamadasDeFetch.map((c) => c.texto).slice(3)).toEqual(['Segunda fala.', 'Segunda fala.']); // só as duas que faltavam
		expect(m.estado().custos.gasto).toBe(68);
	});

	it('duas chamadas ao mesmo tempo não pagam as mesmas falas duas vezes', async () => {
		const m = naNarracao();
		await aprovarCusto(m);
		writeFileSync(m.deps.arquivoDaChave, CHAVE);
		let liberar = () => {};
		const segurada = new Promise<void>((r) => (liberar = r));
		const fetchLento = (async (url: string, init: RequestInit) => {
			await segurada;
			return m.deps.fetch(url, init);
		}) as unknown as typeof globalThis.fetch;
		const deps = {...m.deps, fetch: fetchLento};
		const primeira = usarFerramenta('narracao_gerar', {}, {slug: 'x', autor: agente, deps});
		await new Promise((r) => setTimeout(r, 20));
		const segunda = recusa(await usarFerramenta('narracao_gerar', {}, {slug: 'x', autor: agente, deps}));
		expect(segunda).toMatchObject({recusada: true, motivo: expect.stringMatching(/Já há uma geração da narração de x em andamento/)});
		liberar();
		ok(await primeira);
		expect(m.chamadasDeFetch).toHaveLength(4);
		ok(await m.usar('narracao_gerar')); // terminou: a trava soltou, e não há mais nada a gerar
	});

	it('texto trocado por outro do mesmo tamanho: o total bate, mas o que já foi gasto não cobre as chaves novas', async () => {
		const m = naNarracao();
		await aprovarCusto(m);
		writeFileSync(m.deps.arquivoDaChave, CHAVE);
		m.falharNaChamada(3);
		recusa(await m.usar('narracao_gerar')); // gastou 42 na fala 1
		m.falharNaChamada(0);
		const trocada = {...narracao, falas: [{...narracao.falas[0]!, texto: '[serious] Oi, mundão.'}, narracao.falas[1]!]}; // mesmo tamanho, outra chave
		escrever(m.raiz, 'src/videos/x/narracao.json', JSON.stringify(trocada));
		const r = recusa(await m.usar('narracao_gerar'));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(/passa do aprovado \(68, já gastos 42\)/)});
		expect(m.chamadasDeFetch).toHaveLength(3);
	});

	it('narração que mudou depois do custo aprovado não gera: as chaves novas não estavam na estimativa', async () => {
		const m = naNarracao();
		await aprovarCusto(m);
		writeFileSync(m.deps.arquivoDaChave, CHAVE);
		escrever(m.raiz, 'src/videos/x/narracao.json', JSON.stringify({...narracao, falas: [...narracao.falas, {n: 3, ini: 6, fim: 9, texto: 'Uma fala nova.'}]}));
		const r = recusa(await m.usar('narracao_gerar'));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(/mudou desde o custo aprovado \(aprovado 68 créditos, hoje 96\)/)});
		expect(m.chamadasDeFetch).toHaveLength(0);
		expect(m.eventos().at(-1)).toMatchObject({tipo: 'veto', ferramenta: 'narracao_gerar', camada: 'ferramenta'});
	});
});

describe('video_criar', () => {
	it('slug livre: roda bun run novo (que abre o histórico) e devolve o estado com os padrões; sem estado prévio', async () => {
		const m = mundo([]);
		const executar = executorFalso((c, cwd) => {
			if (c.args[1] !== 'novo') return;
			mkdirSync(join(cwd, 'src/videos/novo-video'), {recursive: true});
			gravarHistorico(cwd, 'novo-video', [ATE_O_TRATAMENTO[0]!]);
		});
		const r = ok(await usarFerramenta('video_criar', {slug: 'novo-video', marca: 'agrotrace', titulo: 'Teste'}, {autor: agente, deps: {...m.deps, executar}}));
		expect(executar.chamadas).toEqual([{comando: 'bun', args: ['run', 'novo', 'novo-video', '--marca', 'agrotrace', '--titulo', 'Teste']}]);
		expect(r.texto).toMatch(/Vídeo novo-video criado.*Fase atual: pedido/s);
	});

	it('o slug da sessão vale quando o argumento não traz um; slug fora de kebab-case é recusado antes de rodar', async () => {
		const m = mundo([]);
		const executar = executorFalso();
		const deps = {...m.deps, executar};
		recusa(await usarFerramenta('video_criar', {slug: 'Meu Video'}, {autor: agente, deps}));
		expect(executar.chamadas).toHaveLength(0);
		const r = recusa(await usarFerramenta('video_criar', {}, {slug: 'do-contexto', autor: agente, deps})); // o fake não cria nada: o script "não deixou" histórico
		expect(executar.chamadas[0]!.args.slice(0, 3)).toEqual(['run', 'novo', 'do-contexto']);
		expect(r.motivo).toMatch(/historico.jsonl não existe/);
	});

	it('num vídeo que já existe, o podeUsar decide: fora da fase pedido é recusado e o script nem roda', async () => {
		const m = noTratamento();
		const executar = executorFalso();
		const r = recusa(await usarFerramenta('video_criar', {slug: 'x'}, {autor: agente, deps: {...m.deps, executar}}));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(/só existe nas fases pedido/)});
		expect(executar.chamadas).toHaveLength(0);
	});
});

it('nenhuma ferramenta deixa a .trava do vídeo para trás', async () => {
	const m = noTratamento();
	ok(await m.usar('decisao_registrar', {texto: 'x'}));
	expect(existsSync(join(m.raiz, 'src/videos/x/.trava'))).toBe(false);
});
