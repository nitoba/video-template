import {describe, expect, it} from 'vitest';
import {aplicar, ErroHistorico, pendentesDa, reduzir, textoDoComentario} from './estado';
import {agente, ATE_A_PROVA, ATE_O_TRATAMENTO, briefing, humano, montar, TRATAMENTO, TRATAMENTO_APROVADO, type Passo} from './fixtures';

const estadoDe = (passos: Passo[]) => reduzir(montar(passos), 'x');

describe('reduzir: abertura do histórico', () => {
	it('começa em pedido, com o briefing e sem orçamento (nada novo o preenche)', () => {
		const e = estadoDe([{tipo: 'video_criado', briefing: briefing()}]);
		expect(e).toMatchObject({slug: 'x', seq: 1, fase: 'pedido', concluidas: []});
		expect(e.briefing.orcamento).toBeUndefined();
		expect(e.custos).toEqual({orcamento: null, aprovado: 0, gasto: 0});
	});

	it('um histórico antigo, com o orçamento no briefing, continua abrindo e o guarda em custos', () => {
		const e = estadoDe([{tipo: 'video_criado', briefing: briefing({orcamento: {servico: 'gemini', dolares: 10000}})}]);
		expect(e.custos).toEqual({orcamento: {servico: 'gemini', dolares: 10000}, aprovado: 0, gasto: 0});
	});

	it('recusa histórico vazio e histórico que não começa por video_criado', () => {
		expect(() => reduzir([], 'x')).toThrow(ErroHistorico);
		expect(() => estadoDe([{tipo: 'decisao', texto: 'oi'}])).toThrow(/primeiro evento deve ser video_criado/);
	});

	it('recusa um segundo video_criado e um seq que não cresce', () => {
		expect(() => estadoDe([{tipo: 'video_criado', briefing: briefing()}, {tipo: 'video_criado', briefing: briefing()}])).toThrow(/já foi criado/);
		const [a, b] = montar([{tipo: 'video_criado', briefing: briefing()}, {tipo: 'decisao', texto: 'x'}]);
		expect(() => reduzir([a!, {...b!, seq: 1}], 'x')).toThrow(/não é maior/);
	});

	it('atualiza o briefing e tira um orçamento antigo junto', () => {
		const e = estadoDe([
			{tipo: 'video_criado', briefing: briefing({orcamento: {servico: 'gemini', dolares: 10000}})},
			{tipo: 'briefing_atualizado', campos: {titulo: 'Novo', orcamento: null}},
		]);
		expect(e.briefing.titulo).toBe('Novo');
		expect(e.custos.orcamento).toBeNull();
	});
});

describe('fases', () => {
	it('a fase é a primeira não concluída', () => {
		expect(estadoDe(ATE_O_TRATAMENTO).fase).toBe('tratamento');
		expect(estadoDe(ATE_O_TRATAMENTO.slice(0, 2)).fase).toBe('pasta');
	});

	it('aprovar o tratamento conclui a fase; confirmar as telas só a abre', () => {
		expect(estadoDe(TRATAMENTO_APROVADO).fase).toBe('telas');
		const confirmadas = estadoDe([
			...TRATAMENTO_APROVADO,
			{tipo: 'portao_pedido', fase: 'telas', resumo: 'no ar?', por: agente},
			{tipo: 'portao_aprovado', pedido: 7},
		]);
		expect(confirmadas.portoes.telas?.situacao).toBe('aprovado');
		expect(confirmadas.fase).toBe('telas');
		expect(estadoDe(ATE_A_PROVA).fase).toBe('prova');
	});

	it('pedir nova aprovação de uma fase já concluída não faz a fase voltar', () => {
		const e = estadoDe([...ATE_A_PROVA, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'mudou', por: agente}]);
		expect(e.portoes.tratamento?.situacao).toBe('pendente');
		expect(e.fase).toBe('prova');
	});

	it('recusa portão numa fase que não tem portão', () => {
		expect(() => estadoDe([...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'pasta', resumo: 'x'}])).toThrow(/não tem portão/);
	});
});

describe('portões: pedido, mudança, aprovação', () => {
	const pedido: Passo = {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato: TRATAMENTO, por: agente};

	it('o pedido fica pendente com o resumo e o artefato visto', () => {
		const e = estadoDe([...ATE_O_TRATAMENTO, pedido]);
		expect(e.portoes.tratamento).toEqual({situacao: 'pendente', pedido: 5, resumo: 'o tratamento', artefato: TRATAMENTO});
	});

	it('mudança pedida leva o texto; novo pedido volta a pendente; aprovar fecha', () => {
		const comMudanca = estadoDe([...ATE_O_TRATAMENTO, pedido, {tipo: 'mudanca_pedida', pedido: 5, texto: 'corte a cena 2'}]);
		expect(comMudanca.portoes.tratamento).toEqual({situacao: 'mudanca', pedido: 5, texto: 'corte a cena 2'});
		expect(comMudanca.fase).toBe('tratamento');

		const eventos = montar([...ATE_O_TRATAMENTO, pedido, {tipo: 'mudanca_pedida', pedido: 5, texto: 'x'}, {...pedido, resumo: 'refeito'}, {tipo: 'portao_aprovado', pedido: 7}]);
		const refeito = reduzir(eventos.slice(0, -1), 'x');
		expect(refeito.portoes.tratamento).toMatchObject({situacao: 'pendente', pedido: 7, resumo: 'refeito'});

		const aprovado = aplicar(refeito, eventos[eventos.length - 1]!);
		expect(aprovado.portoes.tratamento).toEqual({situacao: 'aprovado', pedido: 7, artefato: TRATAMENTO});
		expect(aprovado.fase).toBe('telas');
	});

	it('não se aprova um pedido que não existe, que já foi substituído, ou que já foi respondido', () => {
		expect(() => estadoDe([...ATE_O_TRATAMENTO, pedido, {tipo: 'portao_aprovado', pedido: 99}])).toThrow(/não há portão vigente com o pedido 99/);
		expect(() => estadoDe([...ATE_O_TRATAMENTO, pedido, pedido, {tipo: 'portao_aprovado', pedido: 5}])).toThrow(/não há portão vigente/);
		expect(() => estadoDe([...TRATAMENTO_APROVADO, {tipo: 'portao_aprovado', pedido: 5}])).toThrow(/já está "aprovado"/);
		expect(() => estadoDe([...ATE_O_TRATAMENTO, pedido, {tipo: 'mudanca_pedida', pedido: 5, texto: 'a'}, {tipo: 'mudanca_pedida', pedido: 5, texto: 'b'}])).toThrow(/já está "mudanca"/);
	});

	it('um portao_aprovado com agente como autor não entra no histórico', () => {
		expect(() => estadoDe([...ATE_O_TRATAMENTO, pedido, {tipo: 'portao_aprovado', pedido: 5, por: agente}])).toThrow(/aprovar é do humano/);
		expect(() => estadoDe([...ATE_O_TRATAMENTO, pedido, {tipo: 'portao_aprovado', pedido: 5, por: humano}])).not.toThrow();
	});
});

describe('custos e gerações', () => {
	const custo = {servico: 'gemini', dolares: 0.4} as const;
	const ate = (extra: Passo[]) => estadoDe([...ATE_A_PROVA, {tipo: 'fase_concluida', fase: 'prova'}, ...extra]);

	it('aprovar um portão de custo soma ao aprovado; cada geração soma ao gasto', () => {
		const e = ate([
			{tipo: 'portao_pedido', fase: 'narracao', resumo: 'estimativa', custo, por: agente}, // 11
			{tipo: 'portao_aprovado', pedido: 11},
			{tipo: 'geracao_feita', chave: 'k1', arquivo: 'public/x/voz/raw/01-a.wav', custo: {servico: 'gemini', dolares: 0.15}},
		]);
		expect(e.custos).toEqual({orcamento: null, aprovado: 0.4, gasto: 0.15});
		expect(e.geracoes).toEqual({k1: 'public/x/voz/raw/01-a.wav'});
		expect(e.fase).toBe('narracao'); // o custo aprovado abre a fase; quem a fecha é fase_concluida
	});

	it('a mesma chave não se grava duas vezes: repetir a geração é impossível', () => {
		const gerou: Passo = {tipo: 'geracao_feita', chave: 'k1', arquivo: 'a.wav', custo};
		expect(() => ate([gerou, gerou])).toThrow(/já foi gerada em a\.wav/);
	});
});

describe('itens e comentários', () => {
	const item: Passo = {tipo: 'item_publicado', item: 'trat-1', tipoItem: 'tratamento', titulo: 'Tratamento', artefatos: [TRATAMENTO], sessao: 's1', por: agente};
	const comenta: Passo = {tipo: 'comentario', item: 'trat-1', texto: 'a cena 2 está longa'};

	it('a sessão que publicou o item recebe os comentários dele, até ler', () => {
		const e = estadoDe([...ATE_O_TRATAMENTO, item, comenta]); // comentário é o seq 6
		expect(pendentesDa(e, 's1')).toEqual([{seq: 6, item: 'trat-1', texto: 'a cena 2 está longa', entregue: false}]);
		expect(pendentesDa(e, 'outra')).toEqual([]);

		const lido = aplicar(e, montar([...ATE_O_TRATAMENTO, item, comenta, {tipo: 'comentario_entregue', comentario: 6, sessao: 's1'}])[6]!);
		expect(pendentesDa(lido, 's1')).toEqual([]);
		expect(lido.comentarios).toHaveLength(1); // entregue ainda está aberto até ser resolvido
	});

	it('resolver tira o comentário dos abertos', () => {
		const e = estadoDe([...ATE_O_TRATAMENTO, item, comenta, {tipo: 'comentario_resolvido', comentario: 6, como: 'cortei', por: agente}]);
		expect(e.comentarios).toEqual([]);
	});

	it('recusa comentário em item que não existe e resolução de comentário que não está aberto', () => {
		expect(() => estadoDe([...ATE_O_TRATAMENTO, comenta])).toThrow(/item "trat-1" não foi publicado/);
		expect(() => estadoDe([...ATE_O_TRATAMENTO, item, {tipo: 'comentario_resolvido', comentario: 3, como: 'x'}])).toThrow(/não está aberto/);
	});

	it('uma resposta fica ligada ao comentário que ela responde, e o pi a lê como resposta', () => {
		const alvo = {quadro: 126, x: 10, y: 20, marco: 'ping'};
		const e = estadoDe([...ATE_O_TRATAMENTO, item, {...comenta, alvo}, {tipo: 'comentario', item: 'trat-1', texto: 'mais curto ainda', respondeA: 6}]);
		expect(e.comentarios.map((c) => [c.seq, c.respondeA])).toEqual([
			[6, undefined],
			[7, 6],
		]);
		expect(textoDoComentario(e.comentarios[1]!)).toBe('[resposta ao #6] mais curto ainda');
		expect(textoDoComentario(e.comentarios[0]!)).toBe('a cena 2 está longa');
	});

	it('recusa uma resposta a comentário que não está aberto ou que é de outro item', () => {
		expect(() => estadoDe([...ATE_O_TRATAMENTO, item, {tipo: 'comentario', item: 'trat-1', texto: 'x', respondeA: 3}])).toThrow(/comentário 3 não está aberto/);
		const resolvido: Passo = {tipo: 'comentario_resolvido', comentario: 6, como: 'cortei', por: agente};
		expect(() => estadoDe([...ATE_O_TRATAMENTO, item, comenta, resolvido, {tipo: 'comentario', item: 'trat-1', texto: 'x', respondeA: 6}])).toThrow(/não está aberto/);
		const outro: Passo = {tipo: 'item_publicado', item: 'trat-2', tipoItem: 'tratamento', titulo: 'Outro', artefatos: [TRATAMENTO], sessao: 's1', por: agente};
		expect(() => estadoDe([...ATE_O_TRATAMENTO, item, outro, comenta, {tipo: 'comentario', item: 'trat-2', texto: 'x', respondeA: 7}])).toThrow(/é do item "trat-1"/);
	});

	it('guarda o alvo do comentário', () => {
		const alvo = {quadro: 126, x: 10, y: 20, marco: 'ping'};
		const e = estadoDe([...ATE_O_TRATAMENTO, item, {...comenta, alvo}]);
		expect(e.comentarios[0]?.alvo).toEqual(alvo);
	});
});

describe('renders e conferência', () => {
	const artefato = {caminho: 'out/x.mp4', hash: 'h'};
	const achado = (id: string) => ({id, origem: 'conferir', tipo: 'corte', em: 3, texto: `achado ${id}`}) as const;
	const render: Passo[] = [...ATE_A_PROVA, {tipo: 'render_feito', alcance: 'prova', artefato}]; // render é o seq 10

	it('a conferência pendura os achados no render; responder tira da lista', () => {
		const conferido = estadoDe([...render, {tipo: 'conferencia_feita', render: 10, achados: [achado('a'), achado('b')]}]);
		expect(conferido.renders.prova?.conferencia?.pendentes.map((a) => a.id)).toEqual(['a', 'b']);

		const respondido = estadoDe([
			...render,
			{tipo: 'conferencia_feita', render: 10, achados: [achado('a'), achado('b')]}, // 11
			{tipo: 'achado_respondido', conferencia: 11, achado: 'a', resposta: 'é intencional'},
		]);
		expect(respondido.renders.prova?.conferencia?.pendentes.map((a) => a.id)).toEqual(['b']);
	});

	it('um render novo descarta a conferência do antigo, e conferir o antigo é recusado', () => {
		const novo: Passo[] = [{tipo: 'conferencia_feita', render: 10, achados: []}, {tipo: 'render_feito', alcance: 'prova', artefato}];
		expect(estadoDe([...render, ...novo]).renders.prova?.conferencia).toBeUndefined();
		expect(() => estadoDe([...render, ...novo, {tipo: 'conferencia_feita', render: 10, achados: []}])).toThrow(/não é o render vigente/);
	});

	it('recusa responder achado que não está pendente', () => {
		expect(() =>
			estadoDe([...render, {tipo: 'conferencia_feita', render: 10, achados: [achado('a')]}, {tipo: 'achado_respondido', conferencia: 11, achado: 'zzz', resposta: 'x'}]),
		).toThrow(/achado "zzz" não está pendente/);
	});
});

describe('metas, decisões e vetos', () => {
	it('registra a meta por sessão e as decisões em ordem; o veto não muda o estado', () => {
		const base = estadoDe(ATE_O_TRATAMENTO);
		const e = estadoDe([
			...ATE_O_TRATAMENTO,
			{tipo: 'meta_definida', sessao: 's1', condicao: {tipo: 'proximo_portao'}, por: agente},
			{tipo: 'decisao', texto: 'sem Lottie na abertura', onde: 'cena 1'},
			{tipo: 'veto', sessao: 's1', ferramenta: 'edit', motivo: 'cena antes do tratamento', camada: 'auditoria'},
		]);
		expect(e.metas).toEqual({s1: {tipo: 'proximo_portao'}});
		expect(e.decisoes).toEqual([{seq: 6, texto: 'sem Lottie na abertura', onde: 'cena 1'}]);
		expect({...e, seq: 0, metas: {}, decisoes: []}).toEqual({...base, seq: 0});
	});
});

describe('meta_encerrada', () => {
	const meta = (sessao: string): Passo => ({tipo: 'meta_definida', sessao, condicao: {tipo: 'proximo_portao'}, por: agente});

	it('tira a meta daquela sessão (cancelada, cumprida ou desistida) e deixa as outras', () => {
		for (const motivo of ['cancelada', 'cumprida', 'desistiu'] as const) {
			const e = estadoDe([...ATE_O_TRATAMENTO, meta('s1'), meta('s2'), {tipo: 'meta_encerrada', sessao: 's1', motivo}]);
			expect(e.metas).toEqual({s2: {tipo: 'proximo_portao'}});
		}
	});

	it('uma meta nova depois de encerrada vale de novo', () => {
		const e = estadoDe([...ATE_O_TRATAMENTO, meta('s1'), {tipo: 'meta_encerrada', sessao: 's1', motivo: 'cancelada'}, meta('s1')]);
		expect(e.metas).toEqual({s1: {tipo: 'proximo_portao'}});
	});

	it('encerrar uma sessão sem meta é inofensivo', () => {
		expect(estadoDe([...ATE_O_TRATAMENTO, {tipo: 'meta_encerrada', sessao: 's9', motivo: 'cancelada'}]).metas).toEqual({});
	});
});

describe('aplicar', () => {
	it('é o mesmo passo do reduzir e não altera o estado de partida', () => {
		const eventos = montar(TRATAMENTO_APROVADO);
		const parcial = reduzir(eventos.slice(0, -1), 'x');
		const antes = structuredClone(parcial);
		const completo = aplicar(parcial, eventos[eventos.length - 1]!);
		expect(completo).toEqual(reduzir(eventos, 'x'));
		expect(parcial).toEqual(antes);
	});

	it('um estado novo de passo em passo é o mesmo que dobrar tudo', () => {
		const eventos = montar(ATE_A_PROVA);
		const incremental = eventos.slice(1).reduce(aplicar, reduzir(eventos.slice(0, 1), 'x'));
		expect(incremental).toEqual(reduzir(eventos, 'x'));
	});
});

describe('o item revisao', () => {
	const render: Passo = {tipo: 'render_feito', alcance: 'prova', artefato: {caminho: 'out/x.mp4', hash: 'aaa'}, por: agente}; // 10
	const doRender: Passo = {tipo: 'item_publicado', item: 'prova-10', tipoItem: 'prova', titulo: 'Render', artefatos: [], sessao: 's1', por: agente}; // 11
	const revisao = (campos: Partial<Extract<Passo, {tipo: 'item_publicado'}>> = {}): Passo => ({
		tipo: 'item_publicado',
		item: 'revisao-10',
		tipoItem: 'revisao',
		titulo: 'Revisão',
		artefatos: [],
		sessao: 'rev-1',
		revisao: {render: 10, veredito: 'refazer'},
		...campos,
	});

	it('liga a revisão ao render vigente, com o veredito', () => {
		const e = estadoDe([...ATE_A_PROVA, render, doRender, revisao()]);
		expect(e.renders.prova?.revisao).toEqual({seq: 12, item: 'revisao-10', veredito: 'refazer'});
		expect(e.itens['revisao-10']).toMatchObject({tipoItem: 'revisao', sessao: 'rev-1'});
	});

	it('um render novo começa sem revisão; a conferência do render que já tem revisão não a apaga', () => {
		const comConferencia = estadoDe([...ATE_A_PROVA, render, doRender, revisao(), {tipo: 'conferencia_feita', render: 10, achados: []}]);
		expect(comConferencia.renders.prova?.revisao?.veredito).toBe('refazer');
		const novo = estadoDe([...ATE_A_PROVA, render, doRender, revisao(), render]);
		expect(novo.renders.prova?.revisao).toBeUndefined();
	});

	it('recusa a revisão de um render que não é o vigente, a segunda revisão do mesmo render e o campo no item errado', () => {
		expect(() => estadoDe([...ATE_A_PROVA, render, doRender, revisao({revisao: {render: 3, veredito: 'entregar'}})])).toThrow(/o render 3 não é o render vigente/);
		expect(() => estadoDe([...ATE_A_PROVA, render, doRender, revisao(), revisao({item: 'revisao-10-b'})])).toThrow(/já tem a revisão 12/);
		expect(() => estadoDe([...ATE_A_PROVA, render, doRender, revisao({revisao: undefined})])).toThrow(/só o item "revisao" traz o campo/);
		expect(() => estadoDe([...ATE_A_PROVA, render, {...doRender, revisao: {render: 10, veredito: 'entregar'}} as Passo])).toThrow(/só o item "revisao" traz o campo/);
	});
});
