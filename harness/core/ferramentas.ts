import {existsSync, statSync} from 'node:fs';
import {join, posix} from 'node:path';
import Type from 'typebox';
import {executorReal, novo, render, folha, conferir, type Ambiente, type Executor} from './acoes';
import {gerarAndamento, registrar, registrarVeto} from './andamento';
import {AUSENTE, artefatoDe, hasherDoDisco, verificar} from './artefatos';
import {contextoDaFase} from './contexto';
import {sessaoId} from './autores';
import {Briefing, CondicaoMeta, Gravidade, interpretar, TipoItem, VereditoDaRevisao, type Autor, type Custo, type Evento, type EventoNovo} from './esquemas';
import {alcanceDaFase, itemDoRender, pendentesDa, reduzir, textoDoComentario, type Estado} from './estado';
import {caminhoDoArtefato, defDaFase, ORDEM_DAS_FASES, type NomeFerramenta} from './fases';
import {carregar, ler, RAIZ_PADRAO, temHistorico} from './historico';
import {arquivoDaChave, podeUsar} from './regras';
import {estimarNarracao, formatarDolares, somarCustos, textoDoCusto, valorDoCusto} from './custos';
import {CONFIG_DA_NARRACAO, estimarDoDisco, gerarNoGemini, lerChave, lerNarracao} from './narracao';
import {renderParaRevisar, rodarPapel} from './papel';
import {capturarTela, DESCRICAO_DA_CAPTURA, ParametrosDaTela, RecusaDaCaptura, type AbrirNavegador} from './telas';
import {descreverAlvo, descreverElemento, textoDoPonto, type ProvedorDeQuadros} from '../dom/ponto';
import {provedorDoProcesso} from '../dom/provedor';

// Dependências e contexto

/** Tudo o que uma ferramenta toca fora do histórico: os testes trocam o executor e o fetch por falsos. */
export type Deps = {
	raiz: string;
	executar: Executor;
	fetch: typeof globalThis.fetch;
	arquivoDaChave: string;
	/** O navegador de `tela_capturar`. Sem ele, o do Estúdio (`HARNESS_NAVEGADOR`) ou um headless próprio; os testes passam um falso. */
	navegador?: AbrirNavegador;
	/** Quem abre um quadro do vídeo no navegador (`elemento_no_ponto`). O padrão é o Chrome do Remotion, uma sessão por vídeo; os testes passam um falso. */
	quadros?: ProvedorDeQuadros;
};

export function depsPadrao(raiz = RAIZ_PADRAO): Deps {
	return {raiz, executar: executorReal, fetch: globalThis.fetch, arquivoDaChave: arquivoDaChave()};
}

type EventoSemAutor = EventoNovo extends infer E ? (E extends EventoNovo ? Omit<E, 'por'> : never) : never;

/** `estado()` e `eventos()` leem o disco a cada chamada: depois de um `anexar`, o estado já é o novo. */
export type Ctx = {
	slug: string;
	autor: Autor;
	deps: Deps;
	sinal?: AbortSignal;
	progresso(texto: string): void;
	estado(): Estado;
	eventos(): Evento[];
	anexar(evento: EventoSemAutor): Evento;
};

export type Retorno = {texto: string; dados: unknown; aviso?: string};

/** Uma regra de gasto ou de portão que a ferramenta recusa: vira evento `veto`. Um erro comum é só uma falha. */
export class Recusa extends Error {
	override name = 'Recusa';
}

export type DefFerramenta<P extends Type.TSchema = Type.TSchema> = {
	nome: NomeFerramenta;
	descricao: string;
	parametros: P;
	executar(ctx: Ctx, p: Type.Static<P>): Promise<Retorno>;
};

function definir<P extends Type.TSchema>(def: DefFerramenta<P>): DefFerramenta<P> {
	return def;
}

// Utilidades

const FaseParam = Type.Enum(ORDEM_DAS_FASES);
const nenhum = Type.Object({}, {additionalProperties: false});
const uma = (n: number, singular: string, plural: string) => `${n} ${n === 1 ? singular : plural}`;

function caminhoDeRepositorio(caminho: string): string {
	const p = posix.normalize(caminho.replaceAll('\\', '/'));
	if (p.startsWith('/') || p === '..' || p.startsWith('../')) throw new Error(`"${caminho}" não está dentro do repositório; passe o caminho relativo à raiz.`);
	return p;
}

function ambiente(ctx: Ctx): Ambiente {
	return {raiz: ctx.deps.raiz, executar: ctx.deps.executar, sinal: ctx.sinal, aoEscrever: ctx.progresso};
}

// As ferramentas

const videoEstado = definir({
	nome: 'video_estado',
	descricao: 'Mostra o estado do vídeo (fase, portões, renders, comentários), o contexto da fase com as seções do guia e os comentários que você ainda não leu.',
	parametros: nenhum,
	async executar(ctx) {
		const eventos = ctx.eventos();
		const estado = verificar(reduzir(eventos, ctx.slug), hasherDoDisco(ctx.deps.raiz));
		const pendentes = ctx.autor.tipo === 'agente' ? pendentesDa(estado, ctx.autor.sessao.id) : [];
		for (const c of pendentes) ctx.anexar({tipo: 'comentario_entregue', comentario: c.seq, sessao: sessaoId(ctx.autor)});
		const contexto = contextoDaFase(estado, {raiz: ctx.deps.raiz, ferramentas: FERRAMENTAS.map((f) => f.nome)});
		const naoLidos = pendentes.length
			? `\n\nComentários que você ainda não tinha lido (agora marcados como lidos):\n${pendentes.map((c) => `- #${c.seq} em ${c.item}${c.alvo ? ` [${descreverAlvo(c.alvo)}]` : ''}: ${textoDoComentario(c)}`).join('\n')}`
			: '';
		return {texto: `${contexto}\n\n---\n\n${gerarAndamento(estado, eventos)}${naoLidos}`, dados: {estado, pendentes, contexto}};
	},
});

const videoCriar = definir({
	nome: 'video_criar',
	descricao: 'Cria um vídeo novo (roda `bun run novo`): pasta, composição, trilha inicial e histórico. O briefing nasce com padrões; complete com briefing_atualizar.',
	parametros: Type.Object(
		{
			slug: Type.String({pattern: '^[a-z0-9]+(-[a-z0-9]+)*$', description: 'Nome da pasta, em kebab-case.'}),
			marca: Type.Optional(Type.String({description: 'Id da marca em src/brands (agrotrace, pectrace...).'})),
			titulo: Type.Optional(Type.String()),
			estilo: Type.Optional(Type.Union([Type.Literal('papel'), Type.Literal('luz')], {description: 'Direção visual (guia, "Estilos"): papel (padrão) ou luz (componentes soltos e luz da marca, o do performance-dev).'})),
			vertical: Type.Optional(Type.Boolean({description: 'Formato vertical 1080×1920.'})),
			narracao: Type.Optional(Type.Boolean({description: 'false cria o vídeo sem voz (o briefing nasce com narração: não). Sem isto, com voz.'})),
		},
		{additionalProperties: false},
	),
	async executar(ctx, p) {
		await novo(ambiente(ctx), p);
		if (!temHistorico(p.slug, ctx.deps.raiz)) throw new Error(`bun run novo terminou mas src/videos/${p.slug}/historico.jsonl não existe.`);
		const estado = ctx.estado();
		const padroes = estado.briefing.padroesAplicados;
		return {
			texto: `Vídeo ${p.slug} criado (marca ${estado.briefing.marca}). Fase atual: ${estado.fase}.\nO briefing nasceu com estes padrões; confirme com quem pediu e corrija com briefing_atualizar:\n${padroes.map((x) => `- ${x}`).join('\n')}`,
			dados: {estado},
		};
	},
});

const briefingAtualizar = definir({
	nome: 'briefing_atualizar',
	descricao: 'Atualiza campos do briefing do vídeo (pedido, feature, marca, narração, público, duração, siglas...). Só os campos enviados mudam.',
	parametros: Type.Object({campos: Type.Partial(Briefing)}, {additionalProperties: false}),
	async executar(ctx, {campos}) {
		const chaves = Object.keys(campos);
		const desconhecidos = chaves.filter((k) => !(k in Briefing.properties));
		if (desconhecidos.length) throw new Error(`Campos que o briefing não tem: ${desconhecidos.join(', ')}. Os campos são ${Object.keys(Briefing.properties).join(', ')}.`);
		if (!chaves.length) throw new Error('Nenhum campo para atualizar.');
		if (campos.orcamento) throw new Error('Não há mais orçamento por vídeo: a aprovação de cada geração é o limite. Só `orcamento: null` é aceito, para tirar um orçamento antigo.');
		ctx.anexar({tipo: 'briefing_atualizado', campos});
		return {texto: `Briefing atualizado: ${chaves.join(', ')}.`, dados: {briefing: ctx.estado().briefing}};
	},
});

const faseConcluir = definir({
	nome: 'fase_concluir',
	descricao: 'Conclui a fase atual quando ela não fecha com aprovação (pedido, pasta, material; telas depois da confirmação; narração depois do custo aprovado).',
	parametros: Type.Object({fase: FaseParam}, {additionalProperties: false}),
	async executar(ctx, {fase}) {
		ctx.anexar({tipo: 'fase_concluida', fase});
		const e = ctx.estado();
		return {texto: `Fase "${fase}" concluída. Agora o vídeo está em "${e.fase}".`, dados: {fase: e.fase}};
	},
});

const portaoPedir = definir({
	nome: 'portao_pedir',
	descricao:
		'Pede a aprovação (ou a confirmação, ou o custo) do portão de uma fase. O core calcula o hash do artefato que quem aprova vai ver. Depois de pedir, termine o turno: quem aprova é o humano.',
	parametros: Type.Object({fase: FaseParam, resumo: Type.String({description: 'O que quem aprova precisa saber para decidir, em poucas linhas.'})}, {additionalProperties: false}),
	async executar(ctx, {fase, resumo}) {
		const portao = defDaFase(fase).portao;
		if (!portao) throw new Error(`A fase ${fase} não tem portão.`);
		let artefato: {caminho: string; hash: string} | undefined;
		let custo: Custo | undefined;
		let chaves: string[] | undefined;

		if (portao.tipo === 'aprovacao') {
			const caminho = caminhoDoArtefato(fase, ctx.slug, ctx.estado().briefing.narracao)!;
			artefato = artefatoDe(ctx.deps.raiz, caminho);
			if (artefato.hash === AUSENTE) throw new Error(`O artefato do portão, ${caminho}, ainda não existe. Produza-o e peça de novo.`);
		}
		if (portao.tipo === 'custo') {
			const estimativa = estimarDoDisco(ctx.deps.raiz, ctx.slug);
			custo = {servico: 'gemini', dolares: estimativa.dolares};
			chaves = estimativa.falas.map((f) => f.chave);
			// Não há mais orçamento por vídeo: a checagem só vale para o orçamento que um histórico antigo deixou gravado.
			const {orcamento, gasto} = ctx.estado().custos;
			if (orcamento && somarCustos(gasto, valorDoCusto(custo)) > valorDoCusto(orcamento)) {
				throw new Recusa(`A estimativa (${textoDoCusto(custo)}) passa do orçamento antigo do briefing (${textoDoCusto(orcamento)}, já gastos ${gasto}). Reduza a narração ou peça a quem aprova para tirar o orçamento (briefing_atualizar com orcamento null).`);
			}
		}
		const pedido = ctx.anexar({tipo: 'portao_pedido', fase, resumo, ...(artefato && {artefato}), ...(custo && {custo}), ...(chaves && {chaves})});
		const o = artefato ? ` para ${artefato.caminho} (${artefato.hash.slice(0, 8)})` : custo ? ` de ${textoDoCusto(custo)}` : '';
		// A revisão só precisa existir para o portão abrir; um "refazer" não o fecha, mas quem aprova precisa saber.
		const revisao = fase === 'completo' ? ctx.estado().renders.completo?.revisao : undefined;
		const comoAprovar = ctx.autor.tipo === 'agente' && ctx.autor.sessao.origem === 'estudio' ? 'pelo cartão de parada no Estúdio' : `\`bun run harness aprovar ${ctx.slug} ${pedido.seq}\``;
		return {
			...(revisao?.veredito === 'refazer' && {aviso: `A revisão de contexto limpo (${revisao.seq}) pediu para refazer este render. Os achados dela estão nos comentários; diga a quem aprova o que foi corrigido e o que ficou.`}),
			texto: `Pedido ${pedido.seq} do portão "${fase}"${o} registrado. Termine o turno: a aprovação vem do humano (${comoAprovar}).`,
			dados: {pedido: pedido.seq, artefato, custo},
		};
	},
});

const decisaoRegistrar = definir({
	nome: 'decisao_registrar',
	descricao: 'Registra uma decisão ou um pedido de quem aprova no diário do vídeo (ANDAMENTO.md), com o arquivo onde ela mudou algo.',
	parametros: Type.Object({texto: Type.String(), onde: Type.Optional(Type.String())}, {additionalProperties: false}),
	async executar(ctx, {texto, onde}) {
		const ev = ctx.anexar({tipo: 'decisao', texto, ...(onde && {onde})});
		return {texto: `Decisão ${ev.seq} registrada.`, dados: {seq: ev.seq}};
	},
});

const itemPublicar = definir({
	nome: 'item_publicar',
	descricao:
		'Publica um item para quem aprova ver (tratamento, storyboard, tela, folha, prova, render, conferência), com os arquivos que o compõem. Quem publica recebe os comentários do item.',
	parametros: Type.Object(
		{
			tipoItem: TipoItem,
			titulo: Type.String(),
			artefatos: Type.Array(Type.String(), {description: 'Caminhos relativos à raiz do repositório, como out/folha-x.jpg.'}),
			item: Type.Optional(Type.String({description: 'Id do item, para publicar de novo o mesmo (o "depois" de um comentário). Sem ele, o core cria um.'})),
		},
		{additionalProperties: false},
	),
	async executar(ctx, p) {
		if (p.tipoItem === 'revisao') throw new Error('O item "revisao" só nasce de revisao_registrar, que o liga ao render revisado.');
		const artefatos = p.artefatos.map((c) => artefatoDe(ctx.deps.raiz, caminhoDeRepositorio(c)));
		const faltam = artefatos.filter((a) => a.hash === AUSENTE).map((a) => a.caminho);
		if (faltam.length) throw new Error(`Estes arquivos não existem: ${faltam.join(', ')}.`);
		const item = p.item ?? `${p.tipoItem}-${ctx.estado().seq + 1}`;
		ctx.anexar({tipo: 'item_publicado', item, tipoItem: p.tipoItem, titulo: p.titulo, artefatos, sessao: sessaoId(ctx.autor)});
		return {texto: `Item "${item}" publicado (${uma(artefatos.length, 'arquivo', 'arquivos')}).`, dados: {item}};
	},
});

const comentarioResolver = definir({
	nome: 'comentario_resolver',
	descricao: 'Marca um comentário como resolvido, dizendo como. De preferência publique antes um item novo com o "depois" e passe o id dele em `item`.',
	parametros: Type.Object({comentario: Type.Integer(), como: Type.String(), item: Type.Optional(Type.String())}, {additionalProperties: false}),
	async executar(ctx, {comentario, como, item}) {
		if (item && !ctx.estado().itens[item]) throw new Error(`O item "${item}" não foi publicado. Publique-o com item_publicar antes.`);
		ctx.anexar({tipo: 'comentario_resolvido', comentario, como, ...(item && {item})});
		return {texto: `Comentário ${comentario} resolvido.`, dados: {restantes: ctx.estado().comentarios.length}};
	},
});

const metaDefinir = definir({
	nome: 'meta_definir',
	descricao: 'Define até quando você segue sem parar para conversar: até o próximo portão, até a conferência ficar limpa, ou até resolver os comentários de um item. Nunca atravessa um portão.',
	parametros: Type.Object({condicao: CondicaoMeta}, {additionalProperties: false}),
	async executar(ctx, {condicao}) {
		ctx.anexar({tipo: 'meta_definida', sessao: sessaoId(ctx.autor), condicao});
		return {texto: `Meta definida: ${condicao.tipo}.`, dados: {condicao}};
	},
});

const telaCapturar = definir({
	nome: 'tela_capturar',
	descricao: DESCRICAO_DA_CAPTURA,
	parametros: ParametrosDaTela,
	async executar(ctx, p) {
		try {
			return await capturarTela(ctx, p);
		} catch (erro) {
			if (erro instanceof RecusaDaCaptura) throw new Recusa(erro.message);
			throw erro;
		}
	},
});

const folhaTool = definir({
	nome: 'folha',
	descricao: 'Monta uma folha de quadros do vídeo (`bun run folha`): nos tempos da música pedidos, ou uma linha por marco. Devolve o caminho da imagem.',
	parametros: Type.Object(
		{
			tempos: Type.Optional(Type.Array(Type.Number(), {minItems: 1, description: 'Tempos da música, como em bun run folha <slug> 5 22 90.'})),
			marcos: Type.Optional(Type.Array(Type.String(), {description: 'Nomes de marcos; lista vazia = todos.'})),
		},
		{additionalProperties: false},
	),
	async executar(ctx, p) {
		if ((p.tempos === undefined) === (p.marcos === undefined)) throw new Error('Passe `tempos` ou `marcos` (um dos dois).');
		const {arquivo} = await folha(ambiente(ctx), ctx.slug, p.tempos ? {tempos: p.tempos} : {marcos: p.marcos ?? []});
		return {texto: `Folha em ${arquivo}. Olhe a imagem antes de seguir.`, dados: {arquivo}};
	},
});

const renderTool = definir({
	nome: 'render',
	descricao: 'Renderiza o vídeo (`bun run render`; no alcance "completo" também mistura a voz com `bun run narrar`) e registra o arquivo e o hash. Leva minutos.',
	parametros: Type.Object({alcance: Type.Enum(['prova', 'completo'] as const)}, {additionalProperties: false}),
	async executar(ctx, {alcance}) {
		if (alcance === 'completo' && ctx.estado().fase !== 'completo') {
			throw new Error(`O render completo só existe na fase "completo" (a voz entra depois da narração); o vídeo está em "${ctx.estado().fase}". Use alcance "prova".`);
		}
		const {arquivo} = await render(ambiente(ctx), ctx.slug, alcance, ctx.estado().briefing.narracao);
		const artefato = artefatoDe(ctx.deps.raiz, arquivo);
		const ev = ctx.anexar({tipo: 'render_feito', alcance, artefato});
		// Todo render é um item do feed: quem o publica recebe os comentários dele (a revisão comenta aqui).
		const item = itemDoRender(alcance, ev.seq);
		ctx.anexar({tipo: 'item_publicado', item, tipoItem: alcance === 'completo' ? 'render' : 'prova', titulo: `Render ${alcance}: ${arquivo}`, artefatos: [artefato], sessao: sessaoId(ctx.autor)});
		return {texto: `Render ${alcance} pronto: ${arquivo} (${artefato.hash.slice(0, 8)}, evento ${ev.seq}, item ${item}). Rode conferir${alcance === 'completo' ? ' e peça a revisão com revisao_pedir antes de pedir a aprovação' : ''}.`, dados: {arquivo, artefato, render: ev.seq, item}};
	},
});

const conferirTool = definir({
	nome: 'conferir',
	descricao: 'Mede o MP4 do último render (`conferir` e `audio`, em JSON) e registra os achados. Cada achado tem um id e precisa de resposta (achado_responder).',
	parametros: nenhum,
	async executar(ctx) {
		const e = ctx.estado();
		const alcance = alcanceDaFase(e);
		const render = e.renders[alcance];
		if (!render) throw new Error(`Ainda não há render "${alcance}" registrado. Rode render('${alcance}') antes.`);
		const {conferir: doMp4, audio} = await conferir(ambiente(ctx), ctx.slug, render.artefato.caminho);
		const achados = [...doMp4.achados, ...audio.achados];
		const ev = ctx.anexar({tipo: 'conferencia_feita', render: render.seq, achados});
		const onde = (a: (typeof achados)[number]) => `${a.marco ? `, perto de ${a.marco}` : ''}${a.quadro !== undefined ? `, quadro ${a.quadro}` : ''}${a.elemento ? `, ${descreverElemento(a.elemento)}` : ''}`;
		const linhas = achados.map((a) => `- \`${a.id}\` (${a.origem}${onde(a)}): ${a.texto}`);
		const dom = doMp4.dom?.ok === false ? `\nA medida no DOM (texto cortado, contraste, área segura) não rodou: ${doMp4.dom.erro ?? 'sem motivo'}. Rode de novo ou diga a quem aprova.` : '';
		return {
			texto: `Conferência ${ev.seq} do render ${alcance}: ${uma(achados.length, 'achado', 'achados')}.${achados.length ? `\n${linhas.join('\n')}\nResponda a cada um com achado_responder: "planejado, porque..." ou a correção.` : ''}${dom}`,
			dados: {conferencia: ev.seq, achados, conferir: doMp4, audio},
			...(dom && {aviso: `A medida no DOM não rodou: ${doMp4.dom?.erro ?? 'sem motivo'}.`}),
		};
	},
});

const elementoNoPonto = definir({
	nome: 'elemento_no_ponto',
	descricao:
		'Diz qual JSX desenhou um ponto de um quadro do vídeo (arquivo, linha, coluna e o componente), para achar onde mexer a partir de "o botão no quadro 126". x e y são pixels da composição (os mesmos do MP4), ou frações de 0 a 1 da largura e da altura, como o Estúdio grava o alvo de um comentário. Abre a composição naquele quadro no Chrome do Remotion; a primeira chamada de um código novo gera o pacote (~15 s), as seguintes levam menos de um segundo. Conteúdo de canvas (Skia, three, Lottie) aponta o componente que segura o canvas.',
	parametros: Type.Object({quadro: Type.Integer({minimum: 0}), x: Type.Number({minimum: 0}), y: Type.Number({minimum: 0})}, {additionalProperties: false}),
	async executar(ctx, {quadro, x, y}) {
		const quadros = ctx.deps.quadros ?? provedorDoProcesso(ctx.deps.raiz, ctx.deps.executar);
		const r = await quadros.elementoNoPonto(ctx.slug, quadro, x, y);
		return {texto: textoDoPonto(r, quadro), dados: {...r, quadro}};
	},
});

const achadoResponder = definir({
	nome: 'achado_responder',
	descricao: 'Responde a um achado da conferência vigente: "planejado, porque..." ou o que foi corrigido.',
	parametros: Type.Object({achado: Type.String({description: 'O id do achado, como parado@12.35.'}), resposta: Type.String()}, {additionalProperties: false}),
	async executar(ctx, {achado, resposta}) {
		const e = ctx.estado();
		const conferencia = e.renders[alcanceDaFase(e)]?.conferencia;
		if (!conferencia) throw new Error('Não há conferência vigente. Rode conferir primeiro.');
		ctx.anexar({tipo: 'achado_respondido', conferencia: conferencia.seq, achado, resposta});
		const restam = ctx.estado().renders[alcanceDaFase(e)]?.conferencia?.pendentes.length ?? 0;
		return {texto: `Achado ${achado} respondido. ${restam ? `Faltam ${restam}.` : 'Não falta nenhum.'}`, dados: {restam}};
	},
});

const narracaoEstimar = definir({
	nome: 'narracao_estimar',
	descricao: 'Estima o custo da narração a partir de narracao.json (falas × duas tomadas, pela duração de cada fala e o texto enviado), em dólares. Não gasta nada.',
	parametros: nenhum,
	async executar(ctx) {
		const e = ctx.estado();
		const estimativa = estimarDoDisco(ctx.deps.raiz, ctx.slug);
		const feitas = estimativa.falas.filter((f) => f.chave in e.geracoes);
		const restante = estimativa.falas.filter((f) => !(f.chave in e.geracoes)).reduce((s, f) => somarCustos(s, f.dolares), 0);
		return {
			texto: `${uma(estimativa.falas.length, 'geração', 'gerações')} (cada fala em duas tomadas), ${formatarDolares(estimativa.dolares)} no total. Já geradas: ${feitas.length}. Falta gastar: ${formatarDolares(restante)}. Peça a aprovação com portao_pedir('narracao').`,
			dados: {...estimativa, jaGeradas: feitas.length, dolaresRestantes: restante},
		};
	},
});

/**
 * As tomadas reservadas sem fim registrado cujo WAV foi gravado depois da reserva: a chamada foi paga e o arquivo existe, só faltou
 * registrar. Registra cada uma (com o custo da reserva) e devolve os arquivos. Um WAV mais velho que a reserva é de outra tomada e não conta.
 */
function conciliarIncertas(ctx: Ctx): string[] {
	const conciliadas: string[] = [];
	for (const [chave, r] of Object.entries(ctx.estado().reservas)) {
		const caminho = join(ctx.deps.raiz, r.arquivo);
		if (!existsSync(caminho)) continue;
		const info = statSync(caminho);
		if (info.size === 0 || info.mtimeMs < Date.parse(r.em)) continue;
		ctx.anexar({tipo: 'geracao_feita', chave, arquivo: r.arquivo, custo: r.custo});
		conciliadas.push(r.arquivo);
	}
	return conciliadas;
}

/** Gerações em andamento neste processo (raiz e vídeo): duas chamadas ao mesmo tempo pagariam as mesmas falas duas vezes. */
const gerando = new Set<string>();

const narracaoGerar = definir({
	nome: 'narracao_gerar',
	descricao:
		'Gera as tomadas da narração no Gemini (TTS), só depois do custo aprovado, só as que estavam na estimativa e ainda não existem. Cada chamada cobra: nunca repete uma.',
	parametros: nenhum,
	async executar(ctx) {
		const estado = ctx.estado();
		const narracao = lerNarracao(ctx.deps.raiz, ctx.slug);
		const estimativa = estimarNarracao(narracao, CONFIG_DA_NARRACAO, CONFIG_DA_NARRACAO.tomadas);
		const pedidoSeq = estado.portoes.narracao?.pedido;
		const aprovado = ctx.eventos().find((e) => e.tipo === 'portao_pedido' && e.seq === pedidoSeq);
		if (aprovado?.tipo !== 'portao_pedido' || !aprovado.custo) throw new Recusa("Não há custo aprovado para a narração. Peça com portao_pedir('narracao') e termine o turno.");
		if (Math.abs(valorDoCusto(aprovado.custo) - estimativa.dolares) > 1e-6) {
			throw new Recusa(`A narração mudou desde o custo aprovado (aprovado ${textoDoCusto(aprovado.custo)}, hoje ${textoDoCusto(estimativa)}). Peça nova aprovação com portao_pedir('narracao').`);
		}
		// A aprovação vale para as gerações que quem aprovou viu, não para qualquer pedido do mesmo preço (trocar a voz não muda o total).
		if (!aprovado.chaves) throw new Recusa(`O custo aprovado (pedido ${aprovado.seq}) não diz quais gerações cobre. Peça nova aprovação com portao_pedir('narracao').`);
		const aprovadas = new Set(aprovado.chaves);
		if (aprovadas.size !== estimativa.falas.length || estimativa.falas.some((f) => !aprovadas.has(f.chave))) {
			throw new Recusa(`As gerações de hoje não são as que foram aprovadas no pedido ${aprovado.seq} (texto, voz, estilo ou tomadas mudaram, mesmo com o total igual). Peça nova aprovação com portao_pedir('narracao').`);
		}
		const id = `${ctx.deps.raiz}:${ctx.slug}`;
		if (gerando.has(id)) throw new Recusa(`Já há uma geração da narração de ${ctx.slug} em andamento. Espere ela terminar: chamar de novo cobraria as mesmas falas duas vezes.`);
		const conciliadas = conciliarIncertas(ctx);
		const incertas = Object.values(ctx.estado().reservas);
		if (incertas.length) {
			const chaves = Object.keys(ctx.estado().reservas);
			throw new Recusa(
				`${uma(incertas.length, 'tomada está incerta', 'tomadas estão incertas')}: a geração começou e não terminou (o processo caiu ou a rede falhou), e não sei se o Gemini cobrou. Não gero de novo sozinho.\n${incertas.map((r) => `- ${r.arquivo}`).join('\n')}\nPergunte à pessoa. Se ela quiser gerar de novo (pode cobrar outra vez), ela roda no terminal: ${chaves.map((c) => `\`bun run harness liberar ${ctx.slug} ${c}\``).join(', ')}.`,
			);
		}
		const atual = ctx.estado();
		const faltam = estimativa.falas.filter((f) => !(f.chave in atual.geracoes));
		const novos = faltam.reduce((s, f) => somarCustos(s, f.dolares), 0);
		if (somarCustos(atual.custos.gasto, novos) > atual.custos.aprovado + 1e-6) {
			throw new Recusa(`Gerar o que falta (${formatarDolares(novos)}) passa do aprovado (${formatarDolares(atual.custos.aprovado)}, já gastos ${formatarDolares(atual.custos.gasto)}). Peça nova aprovação.`);
		}
		const textoConciliadas = conciliadas.length ? `${uma(conciliadas.length, 'tomada incerta tinha', 'tomadas incertas tinham')} o WAV gravado e ${conciliadas.length === 1 ? 'foi registrada' : 'foram registradas'} sem chamar de novo: ${conciliadas.join(', ')}.\n` : '';
		if (!faltam.length) {
			return {texto: `${textoConciliadas}Nada a gerar: as ${estimativa.falas.length} tomadas já existem (${Object.values(atual.geracoes).length} arquivos registrados).`, dados: {geradas: [], conciliadas, arquivos: atual.geracoes}};
		}
		const chaveDaApi = lerChave(ctx.deps.arquivoDaChave);
		gerando.add(id);
		const geradas = await gerarNoGemini({
			raiz: ctx.deps.raiz,
			slug: ctx.slug,
			falas: faltam,
			narracao,
			chaveDaApi,
			fetch: ctx.deps.fetch,
			sinal: ctx.sinal,
			progresso: ctx.progresso,
			aoReservar: (g) => ctx.anexar({tipo: 'geracao_reservada', chave: g.chave, arquivo: g.arquivo, custo: {servico: 'gemini', dolares: g.dolares}}),
			aoGerar: (g) => ctx.anexar({tipo: 'geracao_feita', chave: g.chave, arquivo: g.arquivo, custo: {servico: 'gemini', dolares: g.dolares}}),
			aoRecusar: (chave, motivo) => ctx.anexar({tipo: 'geracao_liberada', chave, motivo: `o Gemini recusou: ${motivo}`}),
		}).finally(() => gerando.delete(id));
		const gasto = geradas.reduce((s, g) => somarCustos(s, g.dolares), 0);
		return {
			texto: `${textoConciliadas}${uma(geradas.length, 'tomada gerada', 'tomadas geradas')} (${formatarDolares(gasto)}) em public/${ctx.slug}/voz/raw/. Ouça as falas com siglas: não há verificação automática de pronúncia.`,
			dados: {geradas, dolares: gasto},
		};
	},
});

const AchadoDaRevisao = Type.Object(
	{
		quadro: Type.Optional(Type.Integer({minimum: 0, description: 'Número do quadro do MP4.'})),
		em: Type.Optional(Type.Number({minimum: 0, description: 'Segundos no MP4, no lugar do quadro.'})),
		marco: Type.Optional(Type.String({description: 'O marco da timeline, quando souber.'})),
		texto: Type.String({minLength: 3, description: 'O que está errado, concreto, em uma ou duas frases.'}),
		gravidade: Gravidade,
	},
	{additionalProperties: false},
);

/** Quantas revisões de contexto limpo um alcance recebe antes de o que sobrar ir para a pessoa decidir no portão. */
export const RODADAS_DE_REVISAO = 2;

const revisaoPedir = definir({
	nome: 'revisao_pedir',
	descricao:
		'Pede a revisão final de contexto limpo do render vigente (o guia exige antes de entregar: quem construiu o vídeo não o julga). Roda outra sessão do pi, só de leitura, com o papel revisor; os achados voltam como comentários do item do render e você os recebe aqui. Leva minutos e chama um modelo.',
	parametros: Type.Object({modelo: Type.Optional(Type.String({description: 'provedor/id, como anthropic/claude-opus-5-5. Sem ele, o padrão do papel.'}))}, {additionalProperties: false}),
	async executar(ctx, {modelo}) {
		const e = ctx.estado();
		const {alcance, item, ...render} = renderParaRevisar(e, ctx.deps.raiz);

		const antes = e.seq;
		const r = await rodarPapel({papel: 'revisor', slug: ctx.slug, modelo}, {raiz: ctx.deps.raiz, executar: ctx.deps.executar, sinal: ctx.sinal, progresso: ctx.progresso});
		const depois = ctx.estado();
		if (depois.renders[alcance]?.seq !== render.seq) {
			throw new Error(`Um render novo (${depois.renders[alcance]?.seq}) chegou enquanto o revisor julgava o render ${render.seq}; o veredito não vale para ele. Peça a revisão do render novo.`);
		}
		const revisao = depois.renders[alcance]?.revisao;
		if (!revisao) {
			throw new Error(`A sessão revisora terminou sem registrar a revisão (revisao_registrar).${r.erroDoModelo ? ` O modelo devolveu um erro: ${r.erroDoModelo}` : ''}${r.resposta ? ` Ela disse: ${r.resposta}` : ''} Nada foi registrado; peça de novo.`);
		}
		const achados = depois.comentarios.filter((c) => c.seq > antes && c.item === item);
		// Quem publicou o render recebe os achados já aqui (e não de novo no próximo video_estado); outra sessão, ou a linha de comando, só os deixa no feed.
		const minha = depois.itens[item]?.sessao === sessaoId(ctx.autor);
		if (minha) for (const c of achados) ctx.anexar({tipo: 'comentario_entregue', comentario: c.seq, sessao: sessaoId(ctx.autor)});
		const linhas = achados.map((c) => `- #${c.seq}: ${textoDoComentario(c)}`);
		// Cada revisor abre de contexto limpo e sempre acha o que mudar: sem um teto, corrigir, renderizar e revisar de novo não termina.
		const rodada = Object.keys(depois.itens).filter((id) => id.startsWith('revisao-') && depois.itens[itemDoRender(alcance, Number(id.slice('revisao-'.length)))]).length;
		const proximoPasso =
			revisao.veredito === 'refazer' && rodada >= RODADAS_DE_REVISAO
				? `Esta foi a rodada ${rodada} de revisão do ${alcance}, o teto. Não renderize nem peça outra revisão: responda a cada comentário com comentario_resolver (o que fica para depois, diga que fica) e peça a aprovação com portao_pedir, listando no resumo os achados que a pessoa precisa decidir.`
				: 'Corrija o que for ✗ e responda a cada comentário com comentario_resolver; um render novo pede outra revisão.';
		return {
			texto: `Revisão ${revisao.seq} do render ${render.seq}: ${revisao.veredito}, ${uma(achados.length, 'achado', 'achados')}.${achados.length ? `\n${linhas.join('\n')}` : ''}\n${minha ? proximoPasso : `Os achados foram para a sessão que publicou o render (${depois.itens[item]?.sessao}); ela os recebe no próximo video_estado.`}`,
			dados: {revisao: revisao.seq, veredito: revisao.veredito, achados: achados.map((c) => ({comentario: c.seq, texto: c.texto, ...(c.revisao && {gravidade: c.revisao.gravidade})})), resposta: r.resposta},
		};
	},
});

const revisaoRegistrar = definir({
	nome: 'revisao_registrar',
	descricao:
		'Só do papel revisor. Registra o resultado da revisão do render vigente: o veredito (entregar ou refazer) e os achados, cada um com o lugar (quadro ou segundos), o marco, o texto e a gravidade. Cada achado vira um comentário no item do render, que chega a quem o publicou. Chame uma vez, ao terminar.',
	parametros: Type.Object({veredito: VereditoDaRevisao, achados: Type.Array(AchadoDaRevisao)}, {additionalProperties: false}),
	async executar(ctx, {veredito, achados}) {
		const e = ctx.estado();
		const alcance = alcanceDaFase(e);
		const render = e.renders[alcance];
		if (!render) throw new Error(`Ainda não há render "${alcance}" registrado para revisar.`);
		const item = itemDoRender(alcance, render.seq);
		if (!e.itens[item]) throw new Error(`O render ${render.seq} não tem item no feed; não há onde comentar.`);
		if (render.revisao) throw new Error(`O render ${render.seq} já tem a revisão ${render.revisao.seq}. Cada render recebe uma só.`);
		// O veredito vale para o render que esta sessão abriu para ver, e só se o arquivo ainda é o mesmo: outra sessão pode renderizar no meio.
		const julgado = ctx.autor.tipo === 'agente' ? ctx.autor.sessao.render : undefined;
		if (!julgado) throw new Recusa('Esta sessão de revisão não está presa a um render: só revisao_pedir (ou o Estúdio) abre o revisor, já presa ao render que ele vai julgar. Termine sem registrar.');
		if (julgado.seq !== render.seq) {
			throw new Recusa(`Você revisou o render ${julgado.seq}, e o vigente agora é o ${render.seq} (outro render chegou enquanto você revisava). O veredito não vale para outro render: termine sem registrar.`);
		}
		if (render.artefato.hash !== julgado.hash || hasherDoDisco(ctx.deps.raiz)(render.artefato.caminho) !== julgado.hash) {
			throw new Recusa(`${render.artefato.caminho} mudou desde que a revisão começou (um render novo está sendo feito): o que você viu pode não ser o render ${render.seq}. Termine sem registrar.`);
		}
		achados.forEach((a, i) => {
			if (a.quadro !== undefined && a.em !== undefined) throw new Error(`Achado ${i + 1}: passe o quadro ou os segundos, não os dois.`);
			if (a.quadro === undefined && a.em === undefined && !a.marco) throw new Error(`Achado ${i + 1}: diga onde (quadro, em ou marco). Um achado sem lugar não dá para corrigir.`);
		});
		if (veredito === 'entregar' && achados.some((a) => a.gravidade === 'alta')) {
			throw new Error('O veredito "entregar" não cabe com um achado de gravidade alta. Use "refazer", ou reveja a gravidade.');
		}

		// Os comentários entram antes do item da revisão: se algo falhar no meio, a revisão ainda não existe e o portão segue fechado.
		for (const a of achados) {
			ctx.anexar({tipo: 'comentario', item, texto: a.texto, revisao: {gravidade: a.gravidade, ...(a.quadro !== undefined && {quadro: a.quadro}), ...(a.em !== undefined && {em: a.em}), ...(a.marco && {marco: a.marco})}});
		}
		const titulo = `Revisão do render ${render.seq}: ${veredito}, ${uma(achados.length, 'achado', 'achados')}`;
		const ev = ctx.anexar({tipo: 'item_publicado', item: `revisao-${render.seq}`, tipoItem: 'revisao', titulo, artefatos: [render.artefato], sessao: sessaoId(ctx.autor), revisao: {render: render.seq, veredito}});
		return {texto: `${titulo}. Registrada (evento ${ev.seq}). Pode terminar.`, dados: {revisao: ev.seq, veredito, achados: achados.length}};
	},
});

// A lista

/** A definição única: o pi, a linha de comando e (depois) o Estúdio registram esta lista. Em que fases cada uma existe vem de `FERRAMENTAS_FASES`, em fases.ts. */
export const FERRAMENTAS: readonly DefFerramenta[] = [
	videoEstado,
	videoCriar,
	briefingAtualizar,
	faseConcluir,
	portaoPedir,
	decisaoRegistrar,
	itemPublicar,
	comentarioResolver,
	metaDefinir,
	telaCapturar,
	elementoNoPonto,
	folhaTool,
	renderTool,
	conferirTool,
	achadoResponder,
	narracaoEstimar,
	narracaoGerar,
	revisaoPedir,
	revisaoRegistrar,
];

// O despacho

export type Uso = {
	/** O vídeo da sessão. `video_criar` traz o seu próprio. */
	slug?: string;
	autor: Autor;
	deps: Deps;
	sinal?: AbortSignal;
	progresso?: (texto: string) => void;
};

export type Resultado =
	| ({ok: true} & Retorno)
	/** `recusada`: uma regra (portão, fase, gasto) disse não; sem ela, foi uma falha comum. */
	| {ok: false; motivo: string; recusada: boolean};

const falhou = (motivo: string): Resultado => ({ok: false, motivo, recusada: false});

function mensagem(erro: unknown): string {
	return erro instanceof Error ? erro.message : String(erro);
}

/**
 * Como toda ferramenta roda: valida os argumentos, confere `podeUsar` com o estado de agora, executa e devolve o resultado.
 * Um agente que for recusado (por `podeUsar` ou por uma regra de gasto) deixa um evento `veto`; erro comum, não.
 */
export async function usarFerramenta(nome: string, entrada: unknown, uso: Uso): Promise<Resultado> {
	const def = FERRAMENTAS.find((f) => f.nome === nome);
	if (!def) return falhou(`Ferramenta desconhecida: ${nome}. As que existem: ${FERRAMENTAS.map((f) => f.nome).join(', ')}.`);

	const bruta = nome === 'video_criar' && uso.slug && typeof entrada === 'object' && entrada !== null && !('slug' in entrada) ? {slug: uso.slug, ...entrada} : entrada;
	let params: unknown;
	try {
		params = interpretar(def.parametros, bruta ?? {}, nome);
	} catch (erro) {
		return falhou(mensagem(erro));
	}
	const slug = nome === 'video_criar' ? (params as {slug: string}).slug : uso.slug;
	if (!slug) return falhou('Nenhum vídeo nesta sessão. Abra um com /video continuar <slug> ou crie um com video_criar.');

	const {raiz} = uso.deps;
	const existe = existsSync(join(raiz, 'src', 'videos', slug));
	if (!existe && nome !== 'video_criar') return falhou(`O vídeo "${slug}" não existe (src/videos/${slug}). Crie-o com video_criar.`);
	const cria = nome === 'video_criar' && !existe;
	const ctx = contextoDe(slug, uso);

	const registrarVetoDoAgente = (motivo: string) => {
		if (uso.autor.tipo !== 'agente' || !temHistorico(slug, raiz)) return;
		try {
			registrarVeto(slug, uso.autor, {ferramenta: nome, motivo, camada: 'ferramenta'}, {raiz});
		} catch {
			// o veto vale mesmo que não dê para registrá-lo (trava de outro processo)
		}
	};

	try {
		if (!cria) {
			const veredito = podeUsar(carregar(slug, raiz), nome as NomeFerramenta, params, uso.autor);
			if (!veredito.ok) {
				registrarVetoDoAgente(veredito.motivo);
				return {ok: false, motivo: veredito.motivo, recusada: true};
			}
		}
		return {ok: true, ...(await def.executar(ctx, params))};
	} catch (erro) {
		if (erro instanceof Recusa) {
			registrarVetoDoAgente(erro.message);
			return {ok: false, motivo: erro.message, recusada: true};
		}
		return falhou(mensagem(erro));
	}
}

function contextoDe(slug: string, uso: Uso): Ctx {
	const {raiz} = uso.deps;
	return {
		slug,
		autor: uso.autor,
		deps: uso.deps,
		sinal: uso.sinal,
		progresso: uso.progresso ?? (() => {}),
		estado() {
			const e = carregar(slug, raiz);
			if ('legado' in e) throw new Error(`O vídeo ${slug} é legado (sem historico.jsonl).`);
			return e;
		},
		eventos: () => ler(slug, raiz),
		anexar: (evento) => registrar(slug, {...evento, por: uso.autor} as EventoNovo, {raiz}),
	};
}
