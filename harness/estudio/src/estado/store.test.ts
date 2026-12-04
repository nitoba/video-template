import {describe, expect, it} from 'vitest';
import {pedidosPendentes} from '../../../core/videos';
import {montarCenario} from '../dados/telas';
import type {Evento, Mensagem} from './tipos-do-core';
import {criarStore} from './store';
import {chamadaRodando, cabecalhoDoVideo, lerAchadoDoRevisor, itensDoFeed, metaDaSessao, paradasPendentesDe, sessaoAtivaDe, statusDoPi, textoDaMeta, videosDaLateral} from './derivados';
import {arquivosDoDisco} from './arquivos';

const modelo = {provedor: 'anthropic', id: 'claude-opus-5-5'};
const agente = (slug: string, ev: Extract<Mensagem, {tipo: 'agente'}>['ev'], sessao = 's1'): Mensagem => ({tipo: 'agente', slug, sessao, ev});

function relogioManual() {
	let t = 1_000_000;
	return {agora: () => t, passar: (ms: number) => (t += ms)};
}

describe('store: conversa do pi', () => {
	it('monta o texto em streaming, as ferramentas e o fim do turno com os tokens do contexto', () => {
		const r = relogioManual();
		const s = criarStore({relogio: r.agora});
		s.despachar({tipo: 'sessao', slug: 'v', sessao: 's1', modelo, viva: true});
		s.despachar(agente('v', {tipo: 'contexto', usado: 1000, janela: 10_000}));
		s.despachar(agente('v', {tipo: 'turno_inicio', modelo}));
		s.despachar(agente('v', {tipo: 'texto', delta: 'Vou '}));
		s.despachar(agente('v', {tipo: 'texto', delta: 'renderizar.'}));
		let sessao = sessaoAtivaDe(s.ler().abertos.v)!;
		expect(sessao.blocos).toMatchObject([{tipo: 'pi', texto: 'Vou renderizar.', estado: 'escrevendo'}]);
		expect(statusDoPi(s.ler().abertos.v, r.agora())).toMatchObject({estado: 'trabalhando', detalhe: 'pensando', pose: 'pensando'});

		s.despachar(agente('v', {tipo: 'ferramenta_inicio', chamada: 'c1', nome: 'render', args: {alcance: 'prova'}}));
		expect(sessaoAtivaDe(s.ler().abertos.v)!.blocos[0]).toMatchObject({estado: 'concluida'});
		r.passar(72_000);
		expect(statusDoPi(s.ler().abertos.v, r.agora())).toMatchObject({estado: 'trabalhando', detalhe: 'render 1m 12s', pose: 'trabalhando'});
		s.despachar(agente('v', {tipo: 'ferramenta_progresso', chamada: 'c1', texto: 'bloco 0-219 ok'}));
		s.despachar(agente('v', {tipo: 'ferramenta_fim', chamada: 'c1', ok: true, resumo: '18,7 s'}));
		s.despachar(agente('v', {tipo: 'ferramenta_inicio', chamada: 'c2', nome: 'conferir', args: {}}));
		sessao = sessaoAtivaDe(s.ler().abertos.v)!;
		expect(sessao.blocos[1]).toMatchObject({tipo: 'ferramentas', chamadas: [{id: 'c1', status: 'concluida', progresso: ['bloco 0-219 ok'], resumo: '18,7 s'}, {id: 'c2', status: 'rodando'}]});
		expect(chamadaRodando(sessao)?.id).toBe('c2');

		s.despachar(agente('v', {tipo: 'ferramenta_fim', chamada: 'c2', ok: false, resumo: 'erro'}));
		s.despachar(agente('v', {tipo: 'texto', delta: 'Pronto.'}));
		s.despachar(agente('v', {tipo: 'contexto', usado: 3880, janela: 10_000}));
		s.despachar(agente('v', {tipo: 'turno_fim'}));
		sessao = sessaoAtivaDe(s.ler().abertos.v)!;
		expect(sessao.turno).toBeNull();
		expect(sessao.blocos.at(-1)).toMatchObject({tipo: 'pi', texto: 'Pronto.', estado: 'concluida', tokens: 2880});
		expect(sessao.blocos[1]).toMatchObject({chamadas: [{status: 'concluida'}, {status: 'falhou'}]});
	});

	it('o eco do usuário entra na conversa; com `depois` ele espera na fila mesmo sem turno', () => {
		const s = criarStore();
		s.despachar(agente('v', {tipo: 'usuario', texto: 'oi', quando: 'agora'}));
		s.despachar(agente('v', {tipo: 'usuario', texto: 'e depois isto', quando: 'depois'}));
		expect(sessaoAtivaDe(s.ler().abertos.v)).toMatchObject({fila: ['e depois isto'], blocos: [{tipo: 'usuario', texto: 'oi', fila: false}, {tipo: 'usuario', texto: 'e depois isto', fila: true}]});
	});

	it('os tokens da primeira resposta são o contexto todo, e vão na mensagem mesmo que o turno acabe numa ferramenta', () => {
		const s = criarStore();
		s.despachar(agente('v', {tipo: 'turno_inicio', modelo}));
		s.despachar(agente('v', {tipo: 'texto', delta: 'Vou rodar.'}));
		s.despachar(agente('v', {tipo: 'ferramenta_inicio', chamada: 'c', nome: 'render', args: {}}));
		s.despachar(agente('v', {tipo: 'ferramenta_fim', chamada: 'c', ok: true, resumo: 'ok'}));
		s.despachar(agente('v', {tipo: 'contexto', usado: 3880, janela: 1_000_000}));
		s.despachar(agente('v', {tipo: 'turno_fim'}));
		expect(sessaoAtivaDe(s.ler().abertos.v)!.blocos[0]).toMatchObject({tipo: 'pi', estado: 'concluida', tokens: 3880});
	});

	it('a chamada vetada guarda a camada e o motivo', () => {
		const s = criarStore();
		s.despachar(agente('v', {tipo: 'turno_inicio', modelo}));
		s.despachar(agente('v', {tipo: 'ferramenta_inicio', chamada: 'b', nome: 'bash', args: {}}));
		s.despachar(agente('v', {tipo: 'ferramenta_fim', chamada: 'b', ok: false, resumo: 'barrada', vetada: {camada: 'extensao_pi', motivo: 'use a ferramenta render'}}));
		expect(sessaoAtivaDe(s.ler().abertos.v)!.blocos[0]).toMatchObject({chamadas: [{status: 'vetada', veto: {camada: 'extensao_pi', motivo: 'use a ferramenta render'}}]});
	});

	it('um erro no meio do texto fecha o turno e põe o pi como parado', () => {
		const s = criarStore();
		s.despachar(agente('v', {tipo: 'turno_inicio', modelo}));
		s.despachar(agente('v', {tipo: 'texto', delta: 'Comecei a reescrever'}));
		s.despachar(agente('v', {tipo: 'ferramenta_inicio', chamada: 'x', nome: 'write', args: {}}));
		s.despachar(agente('v', {tipo: 'erro', texto: '529 overloaded'}));
		const v = s.ler().abertos.v!;
		expect(sessaoAtivaDe(v)!.turno).toBeNull();
		expect(sessaoAtivaDe(v)!.blocos[1]).toMatchObject({chamadas: [{status: 'falhou', resumo: 'interrompida'}]});
		expect(statusDoPi(v, 0)).toMatchObject({estado: 'parado', pose: 'falhou'});
	});

	it('sua mensagem durante um turno entra na fila e sai dela quando o turno acaba', () => {
		const s = criarStore();
		s.despachar(agente('v', {tipo: 'turno_inicio', modelo}));
		s.despachar(agente('v', {tipo: 'usuario', texto: 'Depois usa o marco fecho', quando: 'agora'}));
		expect(sessaoAtivaDe(s.ler().abertos.v)).toMatchObject({fila: ['Depois usa o marco fecho'], blocos: [{tipo: 'usuario', fila: true}]});
		s.despachar(agente('v', {tipo: 'turno_fim'}));
		expect(sessaoAtivaDe(s.ler().abertos.v)).toMatchObject({fila: [], blocos: [{tipo: 'usuario', fila: false}]});
	});

	it('parar encerra o turno, marca o texto como parado e deixa o Continuar', () => {
		const r = relogioManual();
		const s = criarStore({relogio: r.agora});
		s.despachar(agente('v', {tipo: 'turno_inicio', modelo}));
		s.despachar(agente('v', {tipo: 'texto', delta: 'Comecei'}));
		s.despachar({tipo: 'local_parada_por_voce', slug: 'v', sessao: 's1'});
		const sessao = sessaoAtivaDe(s.ler().abertos.v)!;
		expect(sessao).toMatchObject({turno: null, paradaPorVoce: {em: r.agora()}, blocos: [{estado: 'parada', paradaEm: r.agora()}]});
		s.despachar({tipo: 'local_continuar', slug: 'v', sessao: 's1'});
		expect(sessaoAtivaDe(s.ler().abertos.v)!.paradaPorVoce).toBeUndefined();
	});

	it('guarda o plano e o contexto da sessão', () => {
		const s = criarStore();
		s.despachar(agente('v', {tipo: 'plano', passos: [{texto: 'a', feito: true}, {texto: 'b', feito: false}]}));
		s.despachar(agente('v', {tipo: 'contexto', usado: 380_000, janela: 1_000_000}));
		expect(sessaoAtivaDe(s.ler().abertos.v)).toMatchObject({plano: [{feito: true}, {feito: false}], contexto: {usado: 380_000, janela: 1_000_000}});
	});

	it('sessão de papel (revisor) não vira a sessão da conversa', () => {
		const s = criarStore();
		s.despachar({tipo: 'sessao', slug: 'v', sessao: 's1', modelo, viva: true});
		s.despachar({tipo: 'sessao', slug: 'v', sessao: 'rev', modelo, papel: 'revisor', viva: true});
		expect(s.ler().abertos.v!.sessaoAtiva).toBe('s1');
		s.despachar({tipo: 'sessao', slug: 'v', sessao: 's1', modelo, viva: false});
		expect(s.ler().abertos.v!.sessaoAtiva).toBeUndefined();
	});
});

describe('achado do revisor', () => {
	it('lê os dois formatos de texto antigos (o do core e o do desenho)', () => {
		expect(lerAchadoDoRevisor('[revisão · alta · quadro 126, em 4,2 s, marco painel] o destaque entra cedo')).toEqual({gravidade: 'alta', quadro: 126, em: 4.2, marco: 'painel', texto: 'o destaque entra cedo'});
		expect(lerAchadoDoRevisor('[revisão · nao verificavel · marco fecho] não abriu')).toMatchObject({gravidade: 'nao_verificavel', marco: 'fecho'});
		expect(lerAchadoDoRevisor('[media] q324 10,8 s fila: corte seco')).toMatchObject({gravidade: 'media', quadro: 324, em: 10.8, marco: 'fila'});
		expect(lerAchadoDoRevisor('sem prefixo')).toEqual({gravidade: 'media', texto: 'sem prefixo'});
	});
});

describe('store: vídeo, eventos e paradas (roteiro)', () => {
	it('o histórico do snapshot dá hora e autor aos itens, e hora às paradas', async () => {
		const c = await montarCenario('padrao');
		const historico = c.ponte.historico(c.slug) as Evento[];
		const s = criarStore();
		const estado = c.modelo.abertos[c.slug]!.estado!;
		s.despachar({tipo: 'snapshot', slug: c.slug, estado, historico});
		const v = s.ler().abertos[c.slug]!;
		expect(v.itens.length).toBeGreaterThan(0);
		expect(v.itens.every((i) => i.em > 0)).toBe(true);
		expect(v.itens.find((i) => i.tipoItem === 'revisao')).toMatchObject({autor: 'revisor', revisao: {veredito: 'refazer'}});
		expect(v.paradas.every((p) => p.pediuEm > 0)).toBe(true);
		expect(v.eventos).toHaveLength(historico.length);
		expect(v.vetos.every((x) => x.dispensado)).toBe(true);
	});

	it('o snapshot e os eventos dobram o estado com o reduzir do core; evento repetido é ignorado', async () => {
		const c = await montarCenario('padrao');
		const v = c.modelo.abertos[c.slug]!;
		expect(v.carga).toBe('pronto');
		expect(v.estado!.fase).toBe('prova');
		expect(paradasPendentesDe(v)).toMatchObject([{fase: 'prova'}]);
		const ultimo = c.ponte.historico(c.slug).at(-1) as Evento;
		const antes = c.store.ler();
		c.store.despachar({tipo: 'evento', slug: c.slug, evento: ultimo});
		expect(c.store.ler()).toBe(antes);
	});

	it('aprovar encolhe a parada e o pi segue até o próximo portão', async () => {
		const c = await montarCenario('padrao');
		const pendente = pedidosPendentes(c.modelo.abertos[c.slug]!.estado!)[0]!;
		await c.agir({tipo: 'aprovar', slug: c.slug, pedido: pendente.pedido}, 0);
		let v = c.store.ler().abertos[c.slug]!;
		expect(paradasPendentesDe(v)).toEqual([]);
		expect(v.paradas.find((p) => p.pedido === pendente.pedido)?.decisao).toMatchObject({tipo: 'aprovada'});
		expect(videosDaLateral(c.store.ler()).find((x) => x.slug === c.slug)).toMatchObject({pi: 'trabalhando'}); // o pi segue sozinho
		await c.agir({tipo: 'listar'}, 6000);
		v = c.store.ler().abertos[c.slug]!;
		expect(paradasPendentesDe(v)).toMatchObject([{fase: 'narracao', custo: {creditos: 1240}}]);
		expect(statusDoPi(v, 0).estado).toBe('espera');
	});

	it('uma mensagem sua inicia o turno, que publica a prova nova e pede a aprovação de novo', async () => {
		const c = await montarCenario('padrao');
		const sessao = `s-${c.slug}`;
		await c.agir({tipo: 'mensagem', sessao, texto: 'Troca a abertura', quando: 'agora'}, 2500);
		let v = c.store.ler().abertos[c.slug]!;
		expect(statusDoPi(v, 0).estado).toBe('trabalhando');
		await c.agir({tipo: 'listar'}, 10_000);
		v = c.store.ler().abertos[c.slug]!;
		expect(sessaoAtivaDe(v)!.turno).toBeNull();
		expect(sessaoAtivaDe(v)!.plano!.every((p) => p.feito)).toBe(true);
		expect(v.itens.at(-1)).toMatchObject({tipoItem: 'conferencia'});
		expect(itensDoFeed(v, arquivosDoDisco(), 0).some((i) => i.tipo === 'prova' && i.titulo.includes('abertura trocada'))).toBe(true);
		expect(paradasPendentesDe(v)).toHaveLength(1);
		// o pedido antigo foi substituído: a parada velha não está mais pendente
		const antigas = v.paradas.filter((p) => p.fase === 'prova');
		expect(antigas.length).toBe(2);
	});

	it('o veto da auditoria vira aviso, e o dispensar o esconde', async () => {
		const c = await montarCenario('veto');
		const v = c.modelo.abertos[c.slug]!;
		expect(v.vetos).toMatchObject([{camada: 'auditoria', ferramenta: 'bash', dispensado: false}]);
		c.store.despachar({tipo: 'local_veto_dispensado', slug: c.slug, veto: v.vetos[0]!.veto});
		expect(c.store.ler().abertos[c.slug]!.vetos[0]!.dispensado).toBe(true);
	});

	it('aprovação vencida aparece no cabeçalho com os dois hashes', async () => {
		const c = await montarCenario('vencido');
		const v = c.modelo.abertos[c.slug]!;
		expect(cabecalhoDoVideo(v, undefined, 0).aprovacaoVencida).toMatchObject({artefato: 'tratamento', de: 'a3f9c2e1', para: '7be0d415'});
	});

	it('vídeo legado e vídeo que não abriu', async () => {
		const legado = await montarCenario('legado');
		expect(legado.modelo.abertos[legado.slug]).toMatchObject({carga: 'legado'});
		const erro = await montarCenario('erroAoAbrir');
		expect(erro.modelo.abertos[erro.slug]).toMatchObject({carga: 'erro', erroDeCarga: expect.stringContaining('linha 42')});
		expect(statusDoPi(erro.modelo.abertos[erro.slug], 0)).toMatchObject({estado: 'parado'});
	});

	it('a lateral junta a lista da ponte com o que já se sabe dos vídeos abertos', async () => {
		const c = await montarCenario('padrao');
		const lateral = videosDaLateral(c.modelo);
		expect(lateral.filter((v) => v.legado)).toHaveLength(9);
		expect(lateral.find((v) => v.slug === 'validacao-atendimentos-2')).toMatchObject({legado: false, fase: 'prova', pi: 'espera'});
		expect(lateral.find((v) => v.slug === 'dossie-do-produtor')).toMatchObject({fase: 'entregue'});
	});

	it('vídeo novo nasce na fase pedido com a sessão e a primeira fala do pi', async () => {
		const c = await montarCenario('recemCriado');
		const v = c.modelo.abertos[c.slug]!;
		expect(v.estado!.fase).toBe('pedido');
		expect(sessaoAtivaDe(v)!.blocos).toMatchObject([{tipo: 'usuario'}, {tipo: 'pi'}]); // o pedido (eco da ponte) e a primeira fala
		expect(c.modelo.videos![0]).toMatchObject({slug: c.slug, fase: 'pedido'});
		const repetido = await c.ponte.enviar({tipo: 'video_novo', titulo: 'Exportação em lote de atendimentos', pedido: 'x'});
		expect(repetido).toMatchObject({ok: false});
	});
});

describe('store: configurações e a pasta do template', () => {
	const config = (raiz: string): Extract<Mensagem, {tipo: 'config'}> => ({
		tipo: 'config',
		config: {modelo: 'claude-opus-5-5', raciocinio: 'medio', modeloDoRevisor: 'do-papel', movimento: 'sistema', mostrarBroto: true, primeiroUso: {concluido: true}},
		provedores: [],
		chaves: [],
		piEncontrado: true,
		arquivo: '~/.config/video-harness/estudio.json',
		arquivoExiste: true,
		raiz,
		navegador: {chrome: null, perfil: '~/.local/share/estudio/navegador', perfilExiste: false},
		sobre: [],
	});

	it('trocar a pasta do template esquece os vídeos e as conversas da outra raiz e guarda só a config nova', async () => {
		const c = await montarCenario('padrao');
		c.store.despachar(config('/repos/a'));
		expect(c.store.ler().abertos[c.slug]).toBeDefined();
		c.store.despachar(config('/repos/a')); // a mesma raiz de novo não mexe em nada
		expect(c.store.ler().abertos[c.slug]).toBeDefined();
		expect(c.store.ler().videos).not.toBeNull();
		c.store.despachar(config('/repos/b'));
		const depois = c.store.ler();
		expect(depois.videos).toBeNull();
		expect(depois.abertos).toEqual({});
		expect(depois.config?.raiz).toBe('/repos/b');
	});

	it('a primeira config (sem raiz anterior) não apaga o que já chegou', async () => {
		const c = await montarCenario('padrao');
		expect(c.store.ler().config).toBeUndefined();
		c.store.despachar(config('/repos/a'));
		expect(c.store.ler().abertos[c.slug]).toBeDefined();
	});
});

describe('derivados: meta e custo', () => {
	it('a meta da sessão ativa vem de `estado.metas` e some quando o histórico a encerra', async () => {
		const c = await montarCenario('meta');
		const v = c.modelo.abertos[c.slug]!;
		expect(metaDaSessao(v)).toEqual({tipo: 'conferencia_limpa'});
		await c.agir({tipo: 'meta_cancelar', sessao: `s-${c.slug}`}, 0);
		expect(metaDaSessao(c.store.ler().abertos[c.slug])).toBeUndefined();
		expect(metaDaSessao(undefined)).toBeUndefined();
		const semMeta = await montarCenario('padrao');
		expect(metaDaSessao(semMeta.modelo.abertos[semMeta.slug])).toBeUndefined();
	});

	it('o texto da meta diz até quando', () => {
		expect(textoDaMeta({tipo: 'proximo_portao'})).toBe('até o próximo portão');
		expect(textoDaMeta({tipo: 'conferencia_limpa'})).toBe('até a conferência ficar limpa');
		expect(textoDaMeta({tipo: 'comentarios_resolvidos', item: 'prova-31'})).toBe('até resolver os comentários de prova-31');
	});

	it('o cabeçalho só mostra os créditos gastos quando há gasto, sem limite nenhum', async () => {
		const c = await montarCenario('padrao');
		const v = c.modelo.abertos[c.slug]!;
		expect(cabecalhoDoVideo(v, undefined, 0).custo).toBeUndefined();
		const gastou = {...v, estado: {...v.estado!, custos: {...v.estado!.custos, gasto: 1240}}};
		expect(cabecalhoDoVideo(gastou, undefined, 0).custo).toEqual({gasto: 1240});
	});
});
