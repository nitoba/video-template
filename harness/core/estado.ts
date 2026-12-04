import type {Achado, Alvo, Artefato, Briefing, CondicaoMeta, Custo, DadosDoAchado, Evento, Fase, TipoItem, VereditoDaRevisao} from './esquemas';
import {somarCustos, valorDoCusto} from './custos';
import {fechaPorAprovacao, defDaFase, ORDEM_DAS_FASES} from './fases';

export type PortaoEstado =
	| {situacao: 'pendente'; pedido: number; resumo: string; artefato?: Artefato; custo?: Custo}
	| {situacao: 'mudanca'; pedido: number; texto: string}
	| {situacao: 'aprovado'; pedido: number; artefato?: Artefato}
	/** Só `artefatos.verificar` produz; é um aviso, nada é bloqueado por ele. */
	| {situacao: 'vencido'; pedido: number; aprovado: Artefato; atual: string};

/** A revisão de contexto limpo deste render: o seq do item `revisao`, o id dele e o veredito. Um render novo começa sem ela. */
export type RevisaoEstado = {seq: number; item: string; veredito: VereditoDaRevisao};

export type RenderEstado = {seq: number; artefato: Artefato; conferencia?: {seq: number; pendentes: Achado[]}; revisao?: RevisaoEstado};

/** Qual render a fase confere: o completo (com a voz) em `completo`, o da prova nas demais. */
export const alcanceDaFase = (e: Pick<Estado, 'fase'>): 'prova' | 'completo' => (e.fase === 'completo' ? 'completo' : 'prova');

/** O id do item que `render` publica para cada render (o seq é o do `render_feito`): é nele que a revisão comenta. */
export function itemDoRender(alcance: 'prova' | 'completo', renderSeq: number): string {
	return `${alcance === 'completo' ? 'render' : 'prova'}-${renderSeq}`;
}

export type ComentarioAberto = {seq: number; item: string; alvo?: Alvo; texto: string; entregue: boolean; revisao?: DadosDoAchado; respondeA?: number};

/**
 * O comentário como quem o lê pelo texto (o pi, a linha de comando) o vê. O achado do revisor guarda a gravidade e o lugar
 * em campos (`revisao`); aqui eles voltam como prefixo. Um comentário sem `revisao` (de gente, ou de um histórico antigo) sai como está.
 */
export function textoDoComentario(c: {texto: string; revisao?: DadosDoAchado; respondeA?: number}): string {
	const resposta = c.respondeA !== undefined ? `[resposta ao #${c.respondeA}] ` : '';
	if (!c.revisao) return `${resposta}${c.texto}`;
	const r = c.revisao;
	const onde = [r.quadro !== undefined && `quadro ${r.quadro}`, r.em !== undefined && `em ${String(r.em).replace('.', ',')} s`, r.marco && `marco ${r.marco}`].filter(Boolean).join(', ');
	return `${resposta}[revisão · ${r.gravidade.replace('_', ' ')}${onde ? ` · ${onde}` : ''}] ${c.texto}`;
}

export type Estado = {
	slug: string;
	seq: number;
	briefing: Briefing;
	/** A primeira fase não concluída (`completo` quando todas estão). */
	fase: Fase;
	/** Fases já concluídas. Uma conclusão não se desfaz: pedir nova aprovação não volta a fase. */
	concluidas: Fase[];
	portoes: Partial<Record<Fase, PortaoEstado>>;
	custos: {orcamento: Custo | null; aprovado: number; gasto: number};
	geracoes: Record<string, string>;
	/** Gerações começadas e ainda sem fim registrado (a chamada paga pode ter acontecido). Vazio, a não ser durante uma geração ou depois de uma queda. */
	reservas: Record<string, {seq: number; em: string; arquivo: string; custo: Custo}>;
	renders: {prova?: RenderEstado; completo?: RenderEstado};
	itens: Record<string, {seq: number; tipoItem: TipoItem; titulo: string; artefatos: Artefato[]; sessao: string}>;
	comentarios: ComentarioAberto[];
	metas: Record<string, CondicaoMeta>;
	decisoes: {seq: number; texto: string; onde?: string}[];
};

/** Vídeo que já existia antes do harness: sem `historico.jsonl`, só leitura. */
export type Legado = {legado: true; slug: string};
export type VideoEstado = Estado | Legado;

export function ehLegado(v: VideoEstado): v is Legado {
	return 'legado' in v;
}

/** Histórico que não descreve um vídeo possível (referência que não existe, ordem quebrada). */
export class ErroHistorico extends Error {
	override name = 'ErroHistorico';
}

function falha(ev: Evento, motivo: string): never {
	throw new ErroHistorico(`evento ${ev.seq} (${ev.tipo}): ${motivo}`);
}

function exaustivo(ev: never): never {
	throw new ErroHistorico(`tipo de evento desconhecido: ${JSON.stringify(ev)}`);
}

function primeiraNaoConcluida(concluidas: readonly Fase[]): Fase {
	return ORDEM_DAS_FASES.find((f) => !concluidas.includes(f)) ?? ORDEM_DAS_FASES[ORDEM_DAS_FASES.length - 1]!;
}

/** O portão vigente que tem este pedido, com a fase dele. */
function portaoDoPedido(e: Estado, ev: Evento, pedido: number): [Fase, PortaoEstado] {
	const achado = (Object.entries(e.portoes) as [Fase, PortaoEstado][]).find(([, p]) => p.pedido === pedido);
	if (!achado) falha(ev, `não há portão vigente com o pedido ${pedido} (o seq do portao_pedido; um pedido mais novo o substitui)`);
	return achado;
}

function inicial(slug: string, ev: Extract<Evento, {tipo: 'video_criado'}>): Estado {
	return {
		slug,
		seq: ev.seq,
		briefing: ev.briefing,
		fase: 'pedido',
		concluidas: [],
		portoes: {},
		custos: {orcamento: ev.briefing.orcamento ?? null, aprovado: 0, gasto: 0},
		geracoes: {},
		reservas: {},
		renders: {},
		itens: {},
		comentarios: [],
		metas: {},
		decisoes: [],
	};
}

function passo(e: Estado, ev: Evento): Estado {
	switch (ev.tipo) {
		case 'video_criado':
			return falha(ev, 'o vídeo já foi criado; video_criado só abre o histórico');
		case 'briefing_atualizado': {
			const briefing = {...e.briefing, ...ev.campos};
			return {...e, briefing, custos: {...e.custos, orcamento: briefing.orcamento ?? null}};
		}
		case 'fase_concluida':
			return e.concluidas.includes(ev.fase) ? e : {...e, concluidas: [...e.concluidas, ev.fase]};
		case 'portao_pedido': {
			if (defDaFase(ev.fase).portao === null) falha(ev, `a fase ${ev.fase} não tem portão`);
			const pendente: PortaoEstado = {
				situacao: 'pendente',
				pedido: ev.seq,
				resumo: ev.resumo,
				...(ev.artefato && {artefato: ev.artefato}),
				...(ev.custo && {custo: ev.custo}),
			};
			return {...e, portoes: {...e.portoes, [ev.fase]: pendente}};
		}
		case 'portao_aprovado': {
			if (ev.por.tipo === 'agente') falha(ev, 'aprovar é do humano: portao_aprovado não pode ter um agente como autor');
			const [fase, portao] = portaoDoPedido(e, ev, ev.pedido);
			if (portao.situacao !== 'pendente') falha(ev, `o pedido ${ev.pedido} já está "${portao.situacao}", não pendente`);
			const aprovado: PortaoEstado = {
				situacao: 'aprovado',
				pedido: portao.pedido,
				...(portao.artefato && {artefato: portao.artefato}),
			};
			const concluidas = fechaPorAprovacao(fase) && !e.concluidas.includes(fase) ? [...e.concluidas, fase] : e.concluidas;
			return {
				...e,
				concluidas,
				portoes: {...e.portoes, [fase]: aprovado},
				custos: {...e.custos, aprovado: somarCustos(e.custos.aprovado, portao.custo ? valorDoCusto(portao.custo) : 0)},
			};
		}
		case 'mudanca_pedida': {
			const [fase, portao] = portaoDoPedido(e, ev, ev.pedido);
			if (portao.situacao !== 'pendente') falha(ev, `o pedido ${ev.pedido} já está "${portao.situacao}", não pendente`);
			return {...e, portoes: {...e.portoes, [fase]: {situacao: 'mudanca', pedido: portao.pedido, texto: ev.texto}}};
		}
		case 'item_publicado': {
			const itens = {...e.itens, [ev.item]: {seq: ev.seq, tipoItem: ev.tipoItem, titulo: ev.titulo, artefatos: ev.artefatos, sessao: ev.sessao}};
			if ((ev.tipoItem === 'revisao') !== (ev.revisao !== undefined)) falha(ev, 'só o item "revisao" traz o campo `revisao`, e ele sempre o traz');
			if (!ev.revisao) return {...e, itens};
			const alcance = (['prova', 'completo'] as const).find((a) => e.renders[a]?.seq === ev.revisao!.render);
			const render = alcance && e.renders[alcance];
			if (!alcance || !render) falha(ev, `o render ${ev.revisao.render} não é o render vigente de prova nem de completo`);
			if (render.revisao) falha(ev, `o render ${render.seq} já tem a revisão ${render.revisao.seq}; um render novo pede outra`);
			return {...e, itens, renders: {...e.renders, [alcance]: {...render, revisao: {seq: ev.seq, item: ev.item, veredito: ev.revisao.veredito}}}};
		}
		case 'comentario': {
			if (!e.itens[ev.item]) falha(ev, `o item "${ev.item}" não foi publicado`);
			if (ev.respondeA !== undefined) {
				const pai = e.comentarios.find((c) => c.seq === ev.respondeA);
				if (!pai) falha(ev, `o comentário ${ev.respondeA} não está aberto: não há o que responder`);
				if (pai.item !== ev.item) falha(ev, `o comentário ${ev.respondeA} é do item "${pai.item}", não de "${ev.item}"`);
			}
			const aberto: ComentarioAberto = {seq: ev.seq, item: ev.item, texto: ev.texto, entregue: false, ...(ev.alvo && {alvo: ev.alvo}), ...(ev.revisao && {revisao: ev.revisao}), ...(ev.respondeA !== undefined && {respondeA: ev.respondeA})};
			return {...e, comentarios: [...e.comentarios, aberto]};
		}
		case 'comentario_entregue': {
			if (!e.comentarios.some((c) => c.seq === ev.comentario)) falha(ev, `o comentário ${ev.comentario} não está aberto`);
			return {...e, comentarios: e.comentarios.map((c) => (c.seq === ev.comentario ? {...c, entregue: true} : c))};
		}
		case 'comentario_resolvido': {
			if (!e.comentarios.some((c) => c.seq === ev.comentario)) falha(ev, `o comentário ${ev.comentario} não está aberto`);
			return {...e, comentarios: e.comentarios.filter((c) => c.seq !== ev.comentario)};
		}
		case 'meta_definida':
			return {...e, metas: {...e.metas, [ev.sessao]: ev.condicao}};
		case 'meta_encerrada': {
			const {[ev.sessao]: _encerrada, ...metas} = e.metas;
			return {...e, metas};
		}
		case 'veto':
			return e; // fica no histórico para o Estúdio avisar; não muda o estado do vídeo
		case 'decisao':
			return {...e, decisoes: [...e.decisoes, {seq: ev.seq, texto: ev.texto, ...(ev.onde && {onde: ev.onde})}]};
		case 'geracao_reservada': {
			if (ev.chave in e.geracoes) falha(ev, `a chave ${ev.chave} já foi gerada em ${e.geracoes[ev.chave]}; não se gera de novo`);
			if (ev.chave in e.reservas) falha(ev, `a chave ${ev.chave} já está reservada (evento ${e.reservas[ev.chave]!.seq}); não se chama de novo`);
			return {...e, reservas: {...e.reservas, [ev.chave]: {seq: ev.seq, em: ev.em, arquivo: ev.arquivo, custo: ev.custo}}};
		}
		case 'geracao_feita': {
			if (ev.chave in e.geracoes) falha(ev, `a chave ${ev.chave} já foi gerada em ${e.geracoes[ev.chave]}; não se gera de novo`);
			const {[ev.chave]: _feita, ...reservas} = e.reservas;
			return {
				...e,
				geracoes: {...e.geracoes, [ev.chave]: ev.arquivo},
				reservas,
				custos: {...e.custos, gasto: somarCustos(e.custos.gasto, valorDoCusto(ev.custo))},
			};
		}
		case 'geracao_liberada': {
			if (!(ev.chave in e.reservas)) falha(ev, `a chave ${ev.chave} não está reservada: não há o que liberar`);
			const {[ev.chave]: _liberada, ...reservas} = e.reservas;
			return {...e, reservas};
		}
		case 'render_feito':
			return {...e, renders: {...e.renders, [ev.alcance]: {seq: ev.seq, artefato: ev.artefato}}};
		case 'conferencia_feita': {
			const alcance = (['prova', 'completo'] as const).find((a) => e.renders[a]?.seq === ev.render);
			const render = alcance && e.renders[alcance];
			if (!alcance || !render) falha(ev, `o render ${ev.render} não é o render vigente de prova nem de completo`);
			return {...e, renders: {...e.renders, [alcance]: {...render, conferencia: {seq: ev.seq, pendentes: ev.achados}}}};
		}
		case 'achado_respondido': {
			const alcance = (['prova', 'completo'] as const).find((a) => e.renders[a]?.conferencia?.seq === ev.conferencia);
			const render = alcance && e.renders[alcance];
			if (!alcance || !render?.conferencia) falha(ev, `a conferência ${ev.conferencia} não é a vigente`);
			if (!render.conferencia.pendentes.some((a) => a.id === ev.achado)) falha(ev, `o achado "${ev.achado}" não está pendente na conferência ${ev.conferencia}`);
			const pendentes = render.conferencia.pendentes.filter((a) => a.id !== ev.achado);
			return {...e, renders: {...e.renders, [alcance]: {...render, conferencia: {seq: render.conferencia.seq, pendentes}}}};
		}
		default:
			return exaustivo(ev);
	}
}

/** Aplica um evento a um estado, sem alterá-lo: o Estúdio usa o mesmo passo para os eventos que chegam depois do snapshot. */
export function aplicar(e: Estado, ev: Evento): Estado {
	if (ev.seq <= e.seq) falha(ev, `seq ${ev.seq} não é maior que o último (${e.seq})`);
	const proximo = passo(e, ev);
	return {...proximo, seq: ev.seq, fase: primeiraNaoConcluida(proximo.concluidas)};
}

/** Dobra o histórico inteiro. O `slug` vem de fora porque nenhum evento o traz. Lança `ErroHistorico` se o histórico for impossível. */
export function reduzir(eventos: readonly Evento[], slug: string): Estado {
	const [primeiro, ...resto] = eventos;
	if (!primeiro) throw new ErroHistorico('histórico vazio: o primeiro evento deve ser video_criado');
	if (primeiro.tipo !== 'video_criado') falha(primeiro, 'o primeiro evento deve ser video_criado');
	return resto.reduce(aplicar, inicial(slug, primeiro));
}

/** O que uma sessão ainda não leu: comentários abertos e não entregues nos itens que ela publicou. */
export function pendentesDa(e: Estado, sessao: string): ComentarioAberto[] {
	return e.comentarios.filter((c) => !c.entregue && e.itens[c.item]?.sessao === sessao);
}
