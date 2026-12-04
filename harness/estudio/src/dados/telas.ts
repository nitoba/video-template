// Os dados das telas inteiras: o roteiro que a ponte de roteiro toca (vídeos, histórico, conversa, o que o pi responde
// a cada ação) e os arquivos de exemplo. Tudo sem dados pessoais: nomes abreviados como nas capturas. Também monta o
// `ModeloDeTela` de cada cenário da galeria, tocando o mesmo roteiro com um relógio de mentira.
import {verificar} from '../../../core/artefatos';
import type {Autor, Estado, Modelo} from '../../../core';
import {arquivosComExemplos, arquivosDoDisco, type Arquivos} from '../estado/arquivos';
import {criarStore, type Store} from '../estado/store';
import {modeloVazio, type ModeloDeTela} from '../estado/modelo';
import {
	Construtor,
	criarPonteDeRoteiro,
	PADRAO,
	type Agendador,
	type ContextoDoRoteiro,
	type EventoParaAnexar,
	type PassoDoRoteiro,
	type PonteDeRoteiro,
	type Roteiro,
	type VideoDoRoteiro,
} from '../ponte/roteiro';
import {MARCAS_DA_PROVA, QUADROS_DA_PROVA, VIDEO_DA_PROVA} from './midia';
import {amostra, MINIATURAS} from './moldura';

// ---------------------------------------------------------------------------------------------------------------
// Arquivos de exemplo (caminhos do vídeo, de mentira, que apontam para as amostras de docs/harness/amostras/)

const SLUG = 'validacao-atendimentos-2';
const MP4 = `out/${SLUG}.mp4`;
const TRATAMENTO_MD = `src/videos/${SLUG}/tratamento.md`;
const IMG = {
	lista: `public/${SLUG}/tela-lista.jpg`,
	dossie: `public/${SLUG}/tela-dossie-copia.jpg`,
	folha: (s: string) => `out/folha-${SLUG}-${s}.jpg`,
};

const TEXTO_DO_TRATAMENTO = `# Tratamento v2 · a fila que esvazia

## Para quem e para quê
Quem assiste: o técnico de campo, no celular, sem som. O problema: o ráti volta da JBS dias depois com assinatura faltando.

## Estrutura
A escolhida: a fila que esvazia. Abre no zip chegando, fecha com a fila zerada e o selo verde.

## Abertura
O zip chegando, 1,5 s. O primeiro quadro já é uma imagem pronta.

## Plano 4: a fila
Os cartões entram em sequência, cada um com a verificação que falhou. O olho lê um de cada vez.

## Plano 5: o alerta de cópia e cola
O card mostra duas propriedades com o mesmo texto de vistoria. O destaque amarelo entra na segunda linha.

## Fecho
Fila zerada, selo verde, hold de leitura de 0,6 s e o logo.
`;

const TEXTO_DO_TRATAMENTO_NOVO = TEXTO_DO_TRATAMENTO.replace('O zip chegando, 1,5 s.', 'O técnico tocando em sincronizar, 1,2 s, com o som do toque antes da imagem.');

export const ARQUIVOS_DE_EXEMPLO: Arquivos = arquivosComExemplos(arquivosDoDisco(), {
	textos: {[TRATAMENTO_MD]: TEXTO_DO_TRATAMENTO, 'src/videos/exportacao-em-lote/tratamento.md': TEXTO_DO_TRATAMENTO.replace('a fila que esvazia', 'o lote que sai'), [`src/videos/${SLUG}/tratamento.novo.md`]: TEXTO_DO_TRATAMENTO_NOVO},
	videos: {[MP4]: VIDEO_DA_PROVA.caminho, [`out/${SLUG}-v2.mp4`]: VIDEO_DA_PROVA.caminho},
	imagens: {
		[IMG.lista]: MINIATURAS.tela.replace('dossie-copia', 'lista'),
		[IMG.dossie]: MINIATURAS.tela,
		[IMG.folha('4.2')]: MINIATURAS.provaA,
		[IMG.folha('10.8')]: MINIATURAS.provaB,
		[IMG.folha('1.0')]: MINIATURAS.provaC,
		[IMG.folha('17.5')]: MINIATURAS.fecho,
	},
	quadro: (_slug, quadro) => (quadro < 200 ? QUADROS_DA_PROVA.q126 : quadro < 420 ? QUADROS_DA_PROVA.q324 : QUADROS_DA_PROVA.q525),
	marcas: () => MARCAS_DA_PROVA,
	dadosDoVideo: () => ({fps: 30, quadros: 560}),
	antes: (caminho, hash) => (caminho === TRATAMENTO_MD && hash === HASH.tratamento ? TEXTO_DO_TRATAMENTO : undefined),
	abreviacoes: (item) =>
		item === 'tela-dossie-copia'
			? [
					{de: 'nome do técnico', para: 'William S.'},
					{de: 'nome da propriedade', para: 'Três irmãos'},
					{de: 'assinatura do produtor', para: 'SVG sintético'},
				]
			: [],
});

/** Os mesmos arquivos depois que o pi editou o tratamento já aprovado (a aprovação vencida). */
export const ARQUIVOS_COM_TRATAMENTO_MUDADO: Arquivos = arquivosComExemplos(ARQUIVOS_DE_EXEMPLO, {textos: {[TRATAMENTO_MD]: TEXTO_DO_TRATAMENTO_NOVO}});

/** O quadro da prova que o painel do produto mostra enquanto não há navegador (a captura real da lista). */
export const PAGINA_DO_PRODUTO_EXEMPLO = amostra('produto-lista.jpg');

// ---------------------------------------------------------------------------------------------------------------
// Histórico dos vídeos

type Reg = {haMin: number; evento: EventoParaAnexar};
const h = (haMin: number, evento: EventoParaAnexar): Reg => ({haMin, evento});

const DONO: Autor = {tipo: 'humano', nome: 'Dono'};
const sessaoDe = (id: string, papel?: string): Autor => ({tipo: 'agente', sessao: {id, modelo: PADRAO, papel, origem: 'estudio'}});
const REVISOR = sessaoDe('rev-1', 'revisor');
const CAPTURADOR = sessaoDe('cap-1', 'capturador');

const briefing = (titulo: string, extra: Partial<Estado['briefing']> = {}): Estado['briefing'] => ({
	pedido: `Vídeo da feature: ${titulo}`,
	feature: titulo,
	repositorio: 'agrotrace-v3',
	marca: 'agrotrace',
	titulo,
	narracao: true,
	publico: 'técnicos de campo',
	duracao: 62,
	formato: 'horizontal',
	siglas: [],
	obrigatorio: [],
	padroesAplicados: [],
	...extra,
});

const art = (caminho: string, hash: string) => ({caminho, hash});
const HASH = {tratamento: 'a3f9c2e1b07d', tratamentoV1: '6c01d7aa90ef', mp4: '5e1b09c4a2d3', mp4Antigo: '7be0d4150c11'};

const ate = (seqAlvo: number, atual: number, haMin: number): Reg[] =>
	Array.from({length: Math.max(0, seqAlvo - atual)}, (_, i) => h(haMin, {tipo: 'decisao', texto: `Decisão de direção ${i + 1}: ${['manter o ritmo da fila', 'segurar o fecho 0,6 s', 'usar a captura real do dossiê', 'abrir sem texto', 'verde só no selo', 'cursor visível no clique'][i % 6]}`}));

/** O vídeo principal da galeria: na fase prova, com a parada esperando você. */
function historicoDaValidacao(): Reg[] {
	const r: Reg[] = [
		h(260, {tipo: 'video_criado', por: DONO, briefing: briefing('Validação de atendimentos 2')}),
		h(259, {tipo: 'fase_concluida', fase: 'pedido'}),
		h(258, {tipo: 'fase_concluida', fase: 'pasta'}),
		h(240, {tipo: 'fase_concluida', fase: 'material'}),
		h(200, {tipo: 'item_publicado', item: 'tratamento-v1', tipoItem: 'tratamento', titulo: 'Tratamento v1', artefatos: [art(TRATAMENTO_MD, HASH.tratamentoV1)], sessao: 's-' + SLUG}),
		h(160, {tipo: 'item_publicado', item: 'tratamento-v2', tipoItem: 'tratamento', titulo: 'Tratamento v2 (a fila que esvazia)', artefatos: [art(TRATAMENTO_MD, HASH.tratamento)], sessao: 's-' + SLUG}),
		h(158, {tipo: 'decisao', texto: 'Estrutura: a fila que esvazia', onde: 'tratamento.md'}),
		h(157, {tipo: 'decisao', texto: 'Abertura sem texto, com o zip chegando', onde: 'tratamento.md'}),
		h(156, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'Três estruturas e a escolhida (a fila que esvazia), storyboard de 9 planos, 62 s.', artefato: art(TRATAMENTO_MD, HASH.tratamento)}),
		h(140, {tipo: 'portao_aprovado', por: DONO, pedido: 9}),
		h(120, {tipo: 'item_publicado', por: CAPTURADOR, item: 'tela-lista', tipoItem: 'tela', titulo: 'Tela · lista', artefatos: [art(IMG.lista, 'c1d2e3f4a5b6')], sessao: 'cap-1'}),
		h(118, {tipo: 'item_publicado', por: CAPTURADOR, item: 'tela-dossie-copia', tipoItem: 'tela', titulo: 'Tela · dossie-copia', artefatos: [art(IMG.dossie, 'd4c3b2a19f8e')], sessao: 'cap-1'}),
		h(110, {tipo: 'portao_pedido', fase: 'telas', resumo: 'Os servidores do produto estão no ar e você está logado?'}),
		h(108, {tipo: 'portao_aprovado', por: DONO, pedido: 13}),
		h(107, {tipo: 'fase_concluida', fase: 'telas'}),
	];
	// O render da prova é o de número 31 (o `seq` do `render_feito`): o desenho fala de "render 31".
	r.push(...ate(30, r.length, 100));
	r.push(
		h(10, {tipo: 'render_feito', alcance: 'prova', artefato: art(MP4, HASH.mp4)}), // 31
		h(10, {tipo: 'item_publicado', item: 'prova-31', tipoItem: 'prova', titulo: 'Prova de 15 a 20 s', artefatos: [art(MP4, HASH.mp4)], sessao: 's-' + SLUG}),
		h(8, {tipo: 'item_publicado', item: 'folha-marcos', tipoItem: 'folha', titulo: 'Folha dos marcos painel e fecho', artefatos: [art(IMG.folha('4.2'), 'f1'), art(IMG.folha('10.8'), 'f2'), art(IMG.folha('1.0'), 'f3'), art(IMG.folha('17.5'), 'f4')], sessao: 's-' + SLUG}),
		h(9, {tipo: 'conferencia_feita', render: 31, achados: [
			{id: 'parado@17.50', origem: 'conferir', tipo: 'parado', em: 17.5, marco: 'fecho', texto: 'Trecho parado de 0,6 s no marco fecho'},
			{id: 'salto@10.80', origem: 'conferir', tipo: 'salto', em: 10.8, texto: 'Salto isolado em 10,8 s'},
		]}),
		h(9, {tipo: 'item_publicado', item: 'conferencia-31', tipoItem: 'conferencia', titulo: 'conferir + audio', artefatos: [], sessao: 's-' + SLUG}),
		h(8, {tipo: 'achado_respondido', conferencia: 34, achado: 'parado@17.50', resposta: 'hold de leitura planejado, dentro da regra'}),
	);
	return r;
}

/** Completa a validação: os achados do revisor, os comentários seus e o pedido de aprovação. Separado porque os `seq` dependem do resto. */
function fimDaValidacao(): Reg[] {
	const comentarioDoRevisor = (haMin: number, texto: string, revisao: Extract<EventoParaAnexar, {tipo: 'comentario'}>['revisao']): Reg => h(haMin, {tipo: 'comentario', por: REVISOR, item: 'prova-31', texto, revisao});
	return [
		comentarioDoRevisor(4, 'O destaque amarelo entra antes da segunda linha aparecer; o olho lê o destaque sem o texto.', {gravidade: 'alta', quadro: 126, em: 4.2, marco: 'painel'}),
		comentarioDoRevisor(4, 'Corte seco sem respiro: o card some no mesmo quadro em que o painel entra.', {gravidade: 'media', quadro: 324, em: 10.8, marco: 'fila'}),
		comentarioDoRevisor(4, 'Hold de 0,6 s no fecho parece tela parada; dá para entrar o selo um pouco antes.', {gravidade: 'media', quadro: 525, em: 17.5, marco: 'fecho'}),
		comentarioDoRevisor(4, 'Os quadros do trecho de 12 a 13 s não abriram na folha; não deu para conferir o alerta.', {gravidade: 'nao_verificavel'}),
		h(3, {tipo: 'item_publicado', por: REVISOR, item: 'revisao-31', tipoItem: 'revisao', titulo: 'Revisão de contexto limpo', artefatos: [], sessao: 'rev-1', revisao: {render: 31, veredito: 'refazer'}}),
		h(2.5, {tipo: 'comentario', por: DONO, item: 'prova-31', texto: 'O destaque amarelo entra cedo demais: espera a segunda linha aparecer.', alvo: {quadro: 126, x: 0.383, y: 0.365, marco: 'painel', elemento: {arquivo: 'src/videos/validacao-atendimentos-2/Video.tsx', linha: 142, coluna: 7, componente: 'CardTexto'}}}),
		h(2, {tipo: 'comentario', por: DONO, item: 'prova-31', texto: 'O fecho segura demais antes do logo.', alvo: {quadro: 525, x: 0.5, y: 0.62, marco: 'fecho'}}),
		h(1.5, {tipo: 'comentario', por: DONO, item: 'prova-31', texto: 'O salto em 10,8 s é o corte planejado, mas o card poderia sair antes.', alvo: {quadro: 324, x: 0.62, y: 0.4, marco: 'fila'}}),
		h(1, {tipo: 'portao_pedido', fase: 'prova', resumo: 'Planos 4 a 6, 18,7 s. Dois achados do conferir respondidos. Abra no player à direita antes de aprovar.', artefato: art(MP4, HASH.mp4)}),
	];
}

const historicoCompleto = () => [...historicoDaValidacao(), ...fimDaValidacao()];

type AteOnde = 'pedido' | 'material' | 'tratamento' | 'telas' | 'entregue';

/** Um vídeo em qualquer fase, para a lateral. `pedido`, `material`, `tratamento` e `telas` dizem a fase em que ele está. */
function historicoSimples(titulo: string, ate: AteOnde, extra: Partial<Estado['briefing']> = {}): Reg[] {
	const base = titulo.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');
	const r: Reg[] = [h(300, {tipo: 'video_criado', por: DONO, briefing: briefing(titulo, extra)})];
	if (ate === 'pedido') return r;
	r.push(h(299, {tipo: 'fase_concluida', fase: 'pedido'}), h(298, {tipo: 'fase_concluida', fase: 'pasta'}));
	if (ate === 'material') return r;
	r.push(h(250, {tipo: 'fase_concluida', fase: 'material'}));
	if (ate === 'tratamento') return r;
	const portao = (fase: 'tratamento' | 'prova' | 'completo', caminho: string, hash: string, haMin: number) => {
		const pedido = r.length + 1;
		r.push(h(haMin, {tipo: 'portao_pedido', fase, resumo: `O ${fase}.`, artefato: art(caminho, hash)}), h(haMin - 1, {tipo: 'portao_aprovado', por: DONO, pedido}));
	};
	portao('tratamento', `src/videos/${base}/tratamento.md`, 'aa11bb22cc33', 200);
	if (ate === 'telas') return r;
	r.push(h(180, {tipo: 'fase_concluida', fase: 'telas'}));
	const comVoz = extra.narracao !== false;
	r.push(h(150, {tipo: 'render_feito', alcance: 'prova', artefato: art(`out/${base}.mp4`, 'bb22cc33dd44')}));
	portao('prova', `out/${base}.mp4`, 'bb22cc33dd44', 140);
	if (comVoz) {
		const pedido = r.length + 1;
		r.push(h(120, {tipo: 'portao_pedido', fase: 'narracao', resumo: 'A voz.', custo: {servico: 'gemini', dolares: 0.43}}), h(119, {tipo: 'portao_aprovado', por: DONO, pedido}), h(118, {tipo: 'fase_concluida', fase: 'narracao'}));
	} else r.push(h(118, {tipo: 'fase_concluida', fase: 'narracao'}));
	const final = comVoz ? `out/${base}-narrado.mp4` : `out/${base}.mp4`;
	r.push(h(100, {tipo: 'render_feito', alcance: 'completo', artefato: art(final, 'cc33dd44ee55')}));
	portao('completo', final, 'cc33dd44ee55', 90);
	return r;
}

// ---------------------------------------------------------------------------------------------------------------
// O que o pi diz e faz

const TEXTO_DA_CONVERSA_1 = 'Montei a prova de 15 a 20 s em cima dos planos 4 a 6 do tratamento: a fila, o card com as sete verificações e o alerta de cópia e cola. Vou renderizar e conferir.';
const TEXTO_DA_CONVERSA_2 = 'Prova pronta: 18,7 s, 560 quadros. O conferir achou dois pontos. O salto em 10,8 s é o corte planejado, já respondi. O trecho parado de 0,6 s em 17,5 s é o hold de leitura do fecho, dentro da regra. Peço sua aprovação para seguir para a narração.';

function conversaAnterior(ctx: ContextoDoRoteiro): PassoDoRoteiro[] {
	const c = new Construtor(ctx).turnoInicio(0).agente(0, {tipo: 'contexto', usado: 310_000, janela: 1_000_000}).texto(10, TEXTO_DA_CONVERSA_1, 5);
	c.ferramenta(10, 'w1', 'write', {path: `src/videos/${SLUG}/Fila.tsx`}, {duracao: 25_000});
	c.ferramenta(5, 'e1', 'edit', {path: `src/videos/${SLUG}/Video.tsx`}, {duracao: 18_000});
	c.ferramenta(5, 'f1', 'folha', {marcos: ['painel', 'fecho']}, {duracao: 20_000});
	c.ferramenta(5, 'r1', 'render', {alcance: 'prova'}, {duracao: 120_000, resumo: 'out/validacao-atendimentos-2.mp4 · 18,7 s'});
	c.ferramenta(5, 'c1', 'conferir', {}, {duracao: 45_000, resumo: '2 achados · LUFS -14,2'});
	c.ferramenta(10, 'b1', 'bash', {comando: 'bun run render validacao'}, {duracao: 400, vetada: {camada: 'extensao_pi', motivo: 'Não rode `bun run render` pelo bash. Use a ferramenta render: ela respeita os portões e registra no histórico.'}});
	c.texto(60_000, TEXTO_DA_CONVERSA_2, 5);
	c.agente(10, {tipo: 'contexto', usado: 380_000, janela: 1_000_000});
	return c.turnoFim(10).passos;
}

/** Uma nova prova depois de um pedido seu: edita, renderiza, confere e pede a aprovação de novo. */
function novaProva(texto: string, ctx: ContextoDoRoteiro): PassoDoRoteiro[] {
	const c = new Construtor(ctx).turnoInicio(0);
	const usado = 380_000 + ctx.eventos.length * 120;
	if (/erro|falha|caiu/i.test(texto)) {
		return c.texto(300, 'Vou reescrever o plano 3 do tratamento para trocar a abertura', 80).agente(500, {tipo: 'erro', texto: 'A conexão com o modelo caiu no meio da resposta (anthropic: 529 overloaded).'}).passos;
	}
	c.agente(250, {tipo: 'raciocinio', delta: 'O pedido mexe na abertura do plano 4. Preciso editar Video.tsx, renderizar de novo, rodar o conferir e pedir a aprovação outra vez.'});
	c.texto(600, 'Entendi. Vou trocar a abertura como você pediu, renderizar a prova de novo e conferir.', 70);
	c.agente(200, {tipo: 'plano', passos: [{texto: 'Trocar a abertura do plano 4', feito: false}, {texto: 'Renderizar a prova', feito: false}, {texto: 'Rodar o conferir', feito: false}]});
	c.ferramenta(300, 'n1', 'edit', {path: `src/videos/${SLUG}/Video.tsx`}, {duracao: 700, resumo: '12 linhas'});
	c.agente(100, {tipo: 'plano', passos: [{texto: 'Trocar a abertura do plano 4', feito: true}, {texto: 'Renderizar a prova', feito: false}, {texto: 'Rodar o conferir', feito: false}]});
	if (/bash|terminal/i.test(texto)) {
		const motivo = 'Não rode `bun run render` pelo bash. Use a ferramenta render: ela respeita os portões e registra no histórico.';
		c.ferramenta(200, 'n2', 'bash', {comando: 'bun run render validacao'}, {duracao: 300, vetada: {camada: 'auditoria', motivo}});
		c.anexar(0, {tipo: 'veto', sessao: ctx.sessao, ferramenta: 'bash', motivo, camada: 'auditoria'});
	}
	c.ferramenta(300, 'n3', 'render', {alcance: 'prova'}, {duracao: 2400, progresso: ['bloco 220-439 ok', 'bloco 440-559 ok', 'bloco 0-219 renderizando…'], resumo: '18,7 s, 560 quadros'});
	const render = c.anexar(0, {tipo: 'render_feito', alcance: 'prova', artefato: art(`out/${SLUG}-v2.mp4`, '9c4e11aa7b02')});
	c.anexar(0, {tipo: 'item_publicado', item: `prova-${render}`, tipoItem: 'prova', titulo: 'Prova com a abertura trocada', artefatos: [art(`out/${SLUG}-v2.mp4`, '9c4e11aa7b02')], sessao: ctx.sessao});
	c.agente(100, {tipo: 'plano', passos: [{texto: 'Trocar a abertura do plano 4', feito: true}, {texto: 'Renderizar a prova', feito: true}, {texto: 'Rodar o conferir', feito: false}]});
	c.ferramenta(200, 'n4', 'conferir', {}, {duracao: 900, resumo: 'sem achados novos'});
	c.anexar(0, {tipo: 'conferencia_feita', render, achados: []});
	c.anexar(0, {tipo: 'item_publicado', item: `conferencia-${render}`, tipoItem: 'conferencia', titulo: 'conferir + audio', artefatos: [], sessao: ctx.sessao});
	c.agente(100, {tipo: 'plano', passos: [{texto: 'Trocar a abertura do plano 4', feito: true}, {texto: 'Renderizar a prova', feito: true}, {texto: 'Rodar o conferir', feito: true}]});
	c.agente(0, {tipo: 'contexto', usado, janela: 1_000_000});
	c.texto(300, `Prova nova pronta (render ${render}): abertura trocada, sem achados novos no conferir. Peço a sua aprovação.`, 70);
	c.anexar(100, {tipo: 'portao_pedido', fase: 'prova', resumo: 'Abertura do plano 4 trocada. O conferir não achou nada novo.', artefato: art(`out/${SLUG}-v2.mp4`, '9c4e11aa7b02')});
	return c.turnoFim(200).passos;
}

const seguirDepoisDe = (fase: string, ctx: ContextoDoRoteiro): PassoDoRoteiro[] => {
	const c = new Construtor(ctx).turnoInicio(0);
	const slug = ctx.slug;
	switch (fase) {
		case 'tratamento':
			c.texto(400, 'Tratamento aprovado. Sigo para as telas: preciso que os servidores do produto estejam no ar.', 60);
			c.anexar(100, {tipo: 'portao_pedido', fase: 'telas', resumo: 'Os servidores do produto estão no ar e você está logado?'});
			return c.turnoFim(100).passos;
		case 'telas':
			c.anexar(0, {tipo: 'fase_concluida', fase: 'telas'});
			c.texto(300, 'Servidores confirmados. Abro o painel do produto, ligo o modo captura e capturo as telas do storyboard.', 60);
			c.ferramenta(300, 't1', 'tela_capturar', {nome: 'lista', abreviar: 9}, {duracao: 1500, resumo: 'lista.jpg'});
			c.anexar(0, {tipo: 'item_publicado', por: CAPTURADOR, item: 'tela-lista-2', tipoItem: 'tela', titulo: 'Tela · lista', artefatos: [art(IMG.lista, 'bb22cc33dd44')], sessao: 'cap-1'});
			return c.texto(200, 'Telas capturadas. Sigo para a prova.', 60).turnoFim(100).passos;
		case 'prova':
			c.texto(400, 'Prova aprovada. Sigo para a narração: estimo o custo sem gastar nada.', 60);
			c.ferramenta(300, 'p1', 'narracao_estimar', {}, {duracao: 800, resumo: '12 falas, US$ 0,43'});
			c.texto(200, 'Peço a sua aprovação do custo antes de gerar a voz.', 60);
			c.anexar(100, {tipo: 'portao_pedido', fase: 'narracao', resumo: '12 falas, duas tomadas cada, voz e modelo da skill de narração.', custo: {servico: 'gemini', dolares: 0.43}});
			return c.turnoFim(100).passos;
		case 'narracao': {
			c.anexar(0, {tipo: 'fase_concluida', fase: 'narracao'});
			c.texto(300, 'Custo aprovado. Gero as falas.', 60);
			c.ferramenta(300, 'g1', 'narracao_gerar', {}, {duracao: 2000, progresso: ['fala 1 ok', 'fala 6 ok', 'fala 12 ok'], resumo: '12 falas, US$ 0,43'});
			c.ferramenta(200, 'g2', 'render', {alcance: 'completo'}, {duracao: 2000, resumo: `out/${slug}-narrado.mp4`});
			const render = c.anexar(0, {tipo: 'render_feito', alcance: 'completo', artefato: art(`out/${slug}-narrado.mp4`, '0f1e2d3c4b5a')});
			c.anexar(0, {tipo: 'item_publicado', item: `render-${render}`, tipoItem: 'render', titulo: 'Vídeo completo com a voz', artefatos: [art(`out/${slug}-narrado.mp4`, '0f1e2d3c4b5a')], sessao: ctx.sessao});
			c.texto(200, 'Vídeo completo pronto. Peço a sua aprovação final.', 60);
			c.anexar(100, {tipo: 'portao_pedido', fase: 'completo', resumo: 'O vídeo completo, com a voz.', artefato: art(`out/${slug}-narrado.mp4`, '0f1e2d3c4b5a')});
			return c.turnoFim(100).passos;
		}
		default:
			return c.texto(400, 'Aprovado. Sigo daqui.', 60).turnoFim(100).passos;
	}
};

function pedidoDeMudanca(fase: string, texto: string, ctx: ContextoDoRoteiro): PassoDoRoteiro[] {
	if (fase === 'prova') return novaProva(texto, ctx);
	const c = new Construtor(ctx).turnoInicio(0).texto(400, `Anotei o pedido de mudança no ${fase}. Ajusto e peço de novo.`, 60);
	return c.turnoFim(200).passos;
}

/** O tratamento reescrito depois de um pedido seu: edita o arquivo, publica a versão nova e pede a aprovação de novo. */
function novoTratamento(texto: string, ctx: ContextoDoRoteiro): PassoDoRoteiro[] {
	const c = new Construtor(ctx).turnoInicio(0);
	const caminho = `src/videos/${ctx.slug}/tratamento.md`;
	const versao = Object.values(ctx.estado.itens).filter((i) => i.tipoItem === 'tratamento').length + 1;
	const hash = `7be0d415${String(versao).padStart(4, '0')}`;
	c.agente(250, {tipo: 'raciocinio', delta: 'O pedido muda a direção da abertura. Reescrevo a seção Abertura e confiro se o resto do tratamento ainda se sustenta.'});
	c.texto(500, 'Entendi. Reescrevo a abertura do tratamento com a direção que você pediu e peço a aprovação de novo.', 70);
	c.ferramenta(300, 'v1', 'edit', {path: caminho}, {duracao: 900, resumo: '14 linhas'});
	c.anexar(0, {tipo: 'decisao', texto: 'Abertura trocada a pedido do dono', onde: 'tratamento.md'});
	c.anexar(0, {tipo: 'item_publicado', item: `tratamento-v${versao}`, tipoItem: 'tratamento', titulo: `Tratamento v${versao}`, artefatos: [art(caminho, hash)], sessao: ctx.sessao});
	c.texto(300, `Tratamento v${versao} pronto. Peço a sua aprovação.`, 70);
	c.anexar(100, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'A abertura foi reescrita; o resto do tratamento segue como estava.', artefato: art(caminho, hash)});
	return c.turnoFim(200).passos;
}

/** O pi lê o que há do vídeo e responde: a resposta de quem ainda não tem o que renderizar. */
function respostaComLeitura(texto: string, ctx: ContextoDoRoteiro): PassoDoRoteiro[] {
	const c = new Construtor(ctx).turnoInicio(0);
	c.agente(250, {tipo: 'raciocinio', delta: 'Antes de responder, confiro o que o vídeo já tem na pasta.'});
	c.ferramenta(300, 'l1', 'video_estado', {}, {duracao: 500, resumo: `fase ${ctx.estado.fase}`});
	c.ferramenta(100, 'l2', 'read', {path: `src/videos/${ctx.slug}/ANDAMENTO.md`}, {duracao: 400, resumo: '42 linhas'});
	c.texto(300, `Li o andamento: o vídeo está na fase ${ctx.estado.fase}. Anotei o que você pediu e sigo daqui; aviso quando houver algo para aprovar.`, 70);
	return c.turnoFim(200).passos;
}

const aoMensagemPorFase = (texto: string, ctx: ContextoDoRoteiro): PassoDoRoteiro[] =>
	ctx.estado.fase === 'prova' || ctx.estado.fase === 'completo' ? novaProva(texto, ctx) : ctx.estado.fase === 'tratamento' ? novoTratamento(texto, ctx) : respostaComLeitura(texto, ctx);

const comum = {
	sessao: true,
	aoAprovar: (fase: string, ctx: ContextoDoRoteiro) => seguirDepoisDe(fase, ctx),
	aoPedirMudanca: (fase: string, texto: string, ctx: ContextoDoRoteiro) => (fase === 'tratamento' ? novoTratamento(texto, ctx) : pedidoDeMudanca(fase, texto, ctx)),
	aoMensagem: aoMensagemPorFase,
};

function saudacaoDoNovo(ctx: ContextoDoRoteiro): PassoDoRoteiro[] {
	return new Construtor(ctx)
		.turnoInicio(0)
		.texto(500, 'Li o pedido. Antes de montar o tratamento preciso de três coisas: onde está o código da feature, o que tem de aparecer na tela e se o vídeo vai com narração.', 60)
		.turnoFim(200).passos;
}

/** Os arquivos que um vídeo do roteiro tem (o menu "@"): os mesmos lugares de um vídeo de verdade, `src/videos/<slug>/` e as capturas em `public/<slug>/`. */
export const arquivosDoRoteiro = (slug: string): string[] => [
	`src/videos/${slug}/tratamento.md`,
	`src/videos/${slug}/timeline.json`,
	`src/videos/${slug}/narracao.json`,
	`src/videos/${slug}/story.ts`,
	`public/${slug}/telas/lista.png`,
	`public/${slug}/telas/dossie-copia.png`,
	`public/${slug}/voz/f01.wav`,
];

export const ROTEIRO_PADRAO: Roteiro = {
	arquivos: arquivosDoRoteiro,
	ordem: [SLUG, 'exportacao-em-lote', 'reserva-de-horario', 'alertas-por-email', 'dossie-do-produtor', 'validacao-atendimentos', 'prova-direcao', 'como-fazemos-reserva', 'tres-erros-reserva', 'ola-reserva', 'ola', 'exemplo-validacao', 'exemplo-skia-gsap', 'piloto-remocn'],
	videos: {
		[SLUG]: {titulo: 'Validação de atendimentos 2', historico: historicoCompleto(), ...comum, aoAbrir: conversaAnterior} as VideoDoRoteiro,
		'exportacao-em-lote': {
			titulo: 'Exportação em lote',
			historico: historicoSimples('Exportação em lote', 'tratamento'),
			...comum,
			abrirAoVivo: true,
			aoAbrir: (ctx) => {
				const caminho = 'src/videos/exportacao-em-lote/tratamento.md';
				const c = new Construtor(ctx).turnoInicio(0).agente(0, {tipo: 'contexto', usado: 90_000, janela: 1_000_000});
				// O pi segue sozinho até o próximo portão: a meta vale enquanto ele trabalha e acaba quando o pedido de aprovação chega.
				c.anexar(0, {tipo: 'meta_definida', sessao: ctx.sessao, condicao: {tipo: 'proximo_portao'}});
				c.agente(400, {tipo: 'raciocinio', delta: 'Comparar com o vídeo da reserva: a abertura precisa ser diferente.'});
				c.texto(600, 'Escrevendo o tratamento: três estruturas e a escolhida.', 60);
				c.agente(300, {tipo: 'plano', passos: [{texto: 'Comparar com os vídeos anteriores', feito: true}, {texto: 'Escrever as três estruturas', feito: false}, {texto: 'Pedir a aprovação', feito: false}]});
				c.ferramenta(300, 'x1', 'write', {path: caminho}, {duracao: 5000, progresso: ['estrutura 1 de 3', 'estrutura 2 de 3', 'estrutura 3 de 3']});
				c.anexar(0, {tipo: 'item_publicado', item: 'tratamento-v1', tipoItem: 'tratamento', titulo: 'Tratamento v1 (o lote que sai)', artefatos: [art(caminho, '4d5e6f708192')], sessao: ctx.sessao});
				c.agente(200, {tipo: 'plano', passos: [{texto: 'Comparar com os vídeos anteriores', feito: true}, {texto: 'Escrever as três estruturas', feito: true}, {texto: 'Pedir a aprovação', feito: false}]});
				c.texto(300, 'Tratamento escrito: a escolhida é o lote que sai. Peço a sua aprovação.', 60);
				c.anexar(100, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'Três estruturas e a escolhida (o lote que sai), storyboard de 8 planos, 45 s.', artefato: art(caminho, '4d5e6f708192')});
				c.anexar(0, {tipo: 'meta_encerrada', sessao: ctx.sessao, motivo: 'cumprida'});
				c.agente(0, {tipo: 'contexto', usado: 128_000, janela: 1_000_000});
				return c.turnoFim(200).passos;
			},
		} as VideoDoRoteiro,
		'reserva-de-horario': {titulo: 'Reserva de horário', historico: historicoSimples('Reserva de horário', 'material'), ...comum} as VideoDoRoteiro,
		'alertas-por-email': {titulo: 'Alertas por e-mail', historico: historicoSimples('Alertas por e-mail', 'telas', {narracao: false}), ...comum} as VideoDoRoteiro,
		'dossie-do-produtor': {titulo: 'Dossiê do produtor', historico: historicoSimples('Dossiê do produtor', 'entregue'), ...comum} as VideoDoRoteiro,
		'prova-direcao': {titulo: 'prova-direcao', legado: true},
		'validacao-atendimentos': {titulo: 'validacao-atendimentos', legado: true},
		'como-fazemos-reserva': {titulo: 'como-fazemos-reserva', legado: true},
		'tres-erros-reserva': {titulo: 'tres-erros-reserva', legado: true},
		'ola-reserva': {titulo: 'ola-reserva', legado: true},
		ola: {titulo: 'ola', legado: true},
		'exemplo-validacao': {titulo: 'exemplo-validacao', legado: true},
		'exemplo-skia-gsap': {titulo: 'exemplo-skia-gsap', legado: true},
		'piloto-remocn': {titulo: 'piloto-remocn', legado: true},
	},
	// O vídeo nasce com as escolhas do diálogo, como o `bun run novo` as grava no briefing (o que não vem fica no padrão).
	novoVideo: (_slug, {titulo, pedido, marca, vertical, narracao}) => ({
		titulo,
		historico: [h(0, {tipo: 'video_criado', por: DONO, briefing: briefing(titulo, {pedido, ...(marca && {marca}), formato: vertical ? 'vertical' : 'horizontal', narracao: narracao !== false})})],
		sessao: true,
		aoNascer: saudacaoDoNovo,
		aoMensagem: (_t, ctx) => saudacaoDoNovo(ctx),
	}),
};

/** O mesmo roteiro, sem estado compartilhado: cada ponte nasce com cópias novas dos vídeos. */
export function novoRoteiro(): Roteiro {
	return {...ROTEIRO_PADRAO, ordem: [...ROTEIRO_PADRAO.ordem], videos: {...ROTEIRO_PADRAO.videos}};
}

// ---------------------------------------------------------------------------------------------------------------
// Cenários da galeria: o roteiro tocado com um relógio de mentira

export type Cenario = 'padrao' | 'trabalhando' | 'veto' | 'erroDoModelo' | 'recemCriado' | 'vazio' | 'legado' | 'vencido' | 'erroAoAbrir' | 'semVoz' | 'entregue' | 'parado' | 'meta';

export interface CenarioPronto {
	modelo: ModeloDeTela;
	/** O relógio de mentira no fim da montagem, em ms. */
	agora: number;
	slug: string;
	store: Store;
	ponte: PonteDeRoteiro;
	/** Dispara uma ação e toca o que ela provoca, até `ms` de tempo de mentira. */
	agir: (acao: Parameters<PonteDeRoteiro['enviar']>[0], ms?: number) => Promise<void>;
}

/** Um agendador de mentira: o tempo só anda quando `avancar` é chamado. */
export function agendadorDeMentira() {
	let agora = 0;
	let n = 0;
	const fila: {em: number; n: number; f: () => void}[] = [];
	const agendar: Agendador = (f, ms) => {
		const item = {em: agora + ms, n: n++, f};
		fila.push(item);
		return () => {
			const i = fila.indexOf(item);
			if (i >= 0) fila.splice(i, 1);
		};
	};
	return {
		agendar,
		agora: () => agora,
		/** Toca tudo o que vence até `ms` à frente, em ordem. */
		avancar(ms: number) {
			const limite = agora + ms;
			for (;;) {
				fila.sort((a, b) => a.em - b.em || a.n - b.n);
				const p = fila[0];
				if (!p || p.em > limite) break;
				fila.shift();
				agora = p.em;
				p.f();
			}
			agora = limite;
		},
	};
}

const DIA_DE_MENTIRA = new Date(2026, 10, 26, 14, 20).getTime();

function pedidoPendente(store: Store, slug: string): number {
	const e = store.ler().abertos[slug]?.estado;
	return Object.values(e?.portoes ?? {}).find((p) => p?.situacao === 'pendente')?.pedido ?? 0;
}

export async function montarCenario(cenario: Cenario, ms?: number): Promise<CenarioPronto> {
	const tempo = agendadorDeMentira();
	const relogio = () => DIA_DE_MENTIRA + tempo.agora();
	const roteiro = novoRoteiro();
	if (cenario === 'erroAoAbrir') roteiro.videos[SLUG] = {...roteiro.videos[SLUG]!, erroAoAbrir: 'historico.jsonl, linha 42: a linha não é JSON. Uma escrita interrompida deixa a última linha pela metade. O pi não trabalha neste vídeo até o histórico voltar a ser válido.'};
	if (cenario === 'semVoz') roteiro.videos['alertas-por-email'] = {...roteiro.videos['alertas-por-email']!};
	if (cenario === 'vazio') roteiro.ordem = [];
	// O pi segue sozinho até a conferência ficar limpa, e o pedido de aprovação da prova espera: uma meta nunca atravessa o portão.
	if (cenario === 'meta') roteiro.videos[SLUG] = {...roteiro.videos[SLUG]!, historico: [...roteiro.videos[SLUG]!.historico!, h(0.5, {tipo: 'meta_definida', sessao: `s-${SLUG}`, condicao: {tipo: 'conferencia_limpa'}})]};
	const ponte = criarPonteDeRoteiro(roteiro, {agendar: tempo.agendar, relogio});
	const store = criarStore({relogio});
	ponte.assinar((m) => store.despachar(m));
	const agir: CenarioPronto['agir'] = async (acao, quanto = 0) => {
		await ponte.enviar(acao);
		tempo.avancar(quanto);
	};
	const slug = ({trabalhando: 'exportacao-em-lote', legado: 'prova-direcao', recemCriado: 'exportacao-em-lote-de-atendimentos', semVoz: 'alertas-por-email', entregue: 'dossie-do-produtor', vazio: ''} as Partial<Record<Cenario, string>>)[cenario] ?? SLUG;
	await ponte.enviar({tipo: 'listar'});
	if (cenario === 'vazio') return {modelo: store.ler(), agora: relogio(), slug, store, ponte, agir};
	if (cenario === 'recemCriado') {
		await ponte.enviar({tipo: 'video_novo', titulo: 'Exportação em lote de atendimentos', pedido: 'Vídeo da exportação em lote do card AT-412, repositório agrotrace-v3'});
		tempo.avancar(ms ?? 5000);
		return {modelo: store.ler(), agora: relogio(), slug, store, ponte, agir};
	}
	store.despachar({tipo: 'local_carregando', slug});
	const r = await ponte.enviar({tipo: 'assinar', slug});
	if (!r.ok) store.despachar({tipo: 'local_erro_de_carga', slug, erro: r.erro});
	// A conversa que já estava em andamento leva uns 4 min de relógio de mentira; o `trabalhando` para no meio do turno.
	tempo.avancar(cenario === 'trabalhando' ? (ms ?? 4500) : 300_000);
	if (cenario === 'veto' || cenario === 'erroDoModelo') {
		const texto = cenario === 'veto' ? 'Renderiza de novo pelo terminal com bash.' : 'Reescreve o plano 3 do tratamento, e se der erro me avise.';
		await ponte.enviar({tipo: 'pedir_mudanca', slug, pedido: pedidoPendente(store, slug), texto});
		tempo.avancar(ms ?? 14_000);
	}
	if (cenario === 'vencido') {
		const e = store.ler().abertos[slug]?.estado;
		if (e) {
			const originais = new Map(Object.values(e.portoes).flatMap((p) => (p?.situacao === 'aprovado' && p.artefato ? [[p.artefato.caminho, p.artefato.hash] as const] : [])));
			store.despachar({tipo: 'snapshot', slug, estado: verificar(e, (c) => (c === TRATAMENTO_MD ? '7be0d4150c11' : (originais.get(c) ?? 'x')))});
		}
	}
	if (cenario === 'parado') {
		store.despachar({tipo: 'local_parada_por_voce', slug, sessao: `s-${slug}`});
	}
	return {modelo: store.ler(), agora: relogio(), slug, store, ponte, agir};
}

export type {Modelo};
export {modeloVazio};
