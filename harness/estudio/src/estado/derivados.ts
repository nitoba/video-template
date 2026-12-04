// Do modelo de tela para as props dos componentes. Funções puras: recebem o modelo, devolvem dados no formato de
// `dados/moldura.ts`, `dados/chat.ts` e `componentes/midia/tipos.ts`. Quem sabe desenhar são os componentes; aqui só se
// decide o que mostrar.
import {pedidosPendentes} from '../../../core/videos';
import type {CondicaoMeta, Evento, Fase} from './tipos-do-core';
import {
	FASES,
	type AchadoDeConferencia,
	type AchadoDeRevisao,
	type CabecalhoDados,
	type DetalheDoItemDados,
	type EstadoDoPi,
	type FaseId,
	type Gravidade,
	type ItemDoFeedDados,
	type ResumoDeFase,
	type StatusDoPi,
	type TipoDeItem,
	type VideoDaLista,
} from '../dados/moldura';
import type {PoseDoBroto} from '../componentes/base/broto';
import type {ComentarioDoVideo} from '../componentes/midia/tipos';
import type {Arquivos} from './arquivos';
import {formatarData, formatarDolares, formatarDuracao, formatarHora, formatarQuando, hashCurto, janelaCurta, nomeDoModelo} from './formatos';
import type {Chamada, ItemPublicado, ModeloDeTela, ParadaRegistro, SessaoNoModelo, VideoNoModelo} from './modelo';

// ---------------------------------------------------------------------------------------------------------------
// Sessão e status do pi

export const sessaoAtivaDe = (v: VideoNoModelo | undefined): SessaoNoModelo | undefined => (v?.sessaoAtiva ? v.sessoes[v.sessaoAtiva] : undefined);

/** Sessões de papel (o revisor) vivas e trabalhando: a faixa "esperando outra sessão". */
export const sessoesDePapelTrabalhando = (v: VideoNoModelo): SessaoNoModelo[] => Object.values(v.sessoes).filter((s) => s.papel && s.viva && s.turno);

export const chamadaRodando = (s: SessaoNoModelo | undefined): Chamada | undefined => {
	for (const b of [...(s?.blocos ?? [])].reverse()) {
		if (b.tipo !== 'ferramentas') continue;
		const c = [...b.chamadas].reverse().find((x) => x.status === 'rodando');
		if (c) return c;
	}
	return undefined;
};

export const paradasPendentesDe = (v: VideoNoModelo | undefined) => (v?.estado ? pedidosPendentes(v.estado) : []);

export interface StatusCompleto extends StatusDoPi {
	pose: PoseDoBroto;
}

/** O que o pi está fazendo por este vídeo, e a pose do Broto que diz isso. */
export function statusDoPi(v: VideoNoModelo | undefined, agora: number): StatusCompleto {
	const s = sessaoAtivaDe(v);
	if (!v || v.carga === 'erro') return {estado: 'parado', pose: 'falhou'};
	const ultimo = s?.blocos.at(-1);
	if (ultimo?.tipo === 'pi' && ultimo.estado === 'erro') return {estado: 'parado', detalhe: 'erro', pose: 'falhou'};
	if (s?.turno) {
		const c = chamadaRodando(s);
		if (c) return {estado: 'trabalhando', detalhe: `${c.nome} ${formatarDuracao(agora - c.inicio)}`, pose: 'trabalhando'};
		return {estado: 'trabalhando', detalhe: 'pensando', pose: 'pensando'};
	}
	if (s?.paradaPorVoce) return {estado: 'pronto', pose: 'ocioso'};
	if (paradasPendentesDe(v).length > 0) return {estado: 'espera', pose: 'espera'};
	if (!s?.viva) return {estado: 'pronto', pose: 'dormindo'};
	if (v.estado?.concluidas.includes('completo')) return {estado: 'pronto', pose: 'comemorando'};
	return {estado: 'pronto', pose: 'ocioso'};
}

// ---------------------------------------------------------------------------------------------------------------
// Lateral

const faseDaLista = (fase: Fase, esperando: boolean): FaseId | 'entregue' => (fase === 'completo' && !esperando ? 'entregue' : fase);

/** A lista da lateral: o resumo que a ponte mandou, melhorado pelo que sabemos dos vídeos já abertos. */
export function videosDaLateral(m: ModeloDeTela): VideoDaLista[] {
	return (m.videos ?? []).map((r): VideoDaLista => {
		if (r.legado) return {legado: true, slug: r.slug, titulo: r.slug};
		if ('ilegivel' in r) return {legado: false, ilegivel: true, slug: r.slug, titulo: r.titulo, erro: r.erro};
		const v = m.abertos[r.slug];
		const fase = v?.estado?.fase ?? r.fase;
		const esperando = v?.estado ? paradasPendentesDe(v).length > 0 : r.esperando;
		const trabalhando = Object.values(v?.sessoes ?? {}).some((s) => s.turno !== null);
		const pi: EstadoDoPi = esperando ? 'espera' : trabalhando ? 'trabalhando' : 'pronto';
		return {legado: false, slug: r.slug, titulo: v?.estado?.briefing.titulo ?? r.titulo, fase: faseDaLista(fase, esperando), pi};
	});
}

/** O gasto de voz, em dólares, em todos os vídeos da lista (só informação: não há orçamento nem limite). */
export const gastoDaVozNoTotal = (m: ModeloDeTela): number => (m.videos ?? []).reduce((soma, r) => soma + (r.legado || 'ilegivel' in r ? 0 : r.gasto), 0);

/** A meta da sessão que conversa agora, se há (`meta_definida` sem `meta_encerrada` no histórico). */
export function metaDaSessao(v: VideoNoModelo | undefined): CondicaoMeta | undefined {
	const sessao = v?.sessaoAtiva;
	return sessao ? v?.estado?.metas[sessao] : undefined;
}

/** "até o próximo portão": o que a meta espera, para o chip de meta. */
export function textoDaMeta(c: CondicaoMeta): string {
	switch (c.tipo) {
		case 'proximo_portao':
			return 'até o próximo portão';
		case 'conferencia_limpa':
			return 'até a conferência ficar limpa';
		case 'comentarios_resolvidos':
			return `até resolver os comentários de ${c.item}`;
	}
}

// ---------------------------------------------------------------------------------------------------------------
// Cabeçalho

export function cabecalhoDoVideo(v: VideoNoModelo, tituloDaLista: string | undefined, agora: number): CabecalhoDados {
	if (v.carga === 'legado') return {titulo: tituloDaLista ?? v.slug, marca: 'agrotrace', legado: true};
	const e = v.estado;
	const titulo = e?.briefing.titulo ?? tituloDaLista ?? v.slug;
	if (!e) {
		const status = statusDoPi(v, agora);
		return {titulo, marca: 'agrotrace', ...(v.carga === 'erro' && {pi: {estado: status.estado, pose: status.pose, detalhe: 'o vídeo não abriu'}, semTrilha: true})};
	}
	const vencido = (Object.entries(e.portoes) as [Fase, NonNullable<(typeof e.portoes)[Fase]>][]).find(([, p]) => p.situacao === 'vencido');
	const status = statusDoPi(v, agora);
	return {
		titulo,
		marca: e.briefing.marca,
		fase: e.fase,
		pi: {estado: status.estado, pose: status.pose, ...(status.detalhe && {detalhe: status.detalhe})},
		...(e.custos.gasto > 0 && {custo: {gasto: e.custos.gasto}}),
		semVoz: !e.briefing.narracao,
		...(vencido && vencido[1].situacao === 'vencido' && {aprovacaoVencida: {artefato: vencido[0], de: hashCurto(vencido[1].aprovado.hash), para: hashCurto(vencido[1].atual)}}),
	};
}

/** O popover de cada fase: o que o histórico sabe dela. */
export function resumosDasFases(v: VideoNoModelo): Partial<Record<FaseId, ResumoDeFase>> {
	const e = v.estado;
	if (!e) return {};
	const por = (ev: Evento) => (ev.por.tipo === 'humano' ? 'você' : (ev.por.sessao.papel ?? 'o pi'));
	const hora = (ev: Evento) => formatarHora(Date.parse(ev.em));
	const resumos: Partial<Record<FaseId, ResumoDeFase>> = {};
	const criado = v.eventos.find((ev) => ev.tipo === 'video_criado');
	for (const f of FASES) {
		const linhas: string[] = [];
		if (f.id === 'pedido' && e.concluidas.includes('pedido')) {
			linhas.push(criado ? `Pedido em ${formatarData(Date.parse(criado.em))} às ${hora(criado)}` : 'Pedido registrado', `Escrito por ${criado ? por(criado) : 'você'}`);
		}
		const portao = e.portoes[f.id as Fase];
		if (portao) {
			const pediu = v.eventos.find((ev) => ev.tipo === 'portao_pedido' && ev.seq === portao.pedido);
			const aprovou = v.eventos.find((ev) => ev.tipo === 'portao_aprovado' && ev.pedido === portao.pedido);
			const base = pediu ? `Pedido ${portao.pedido} às ${hora(pediu)}` : `Pedido ${portao.pedido}`;
			if (portao.situacao === 'pendente') linhas.push(`${base} · esperando a sua aprovação`);
			else if (portao.situacao === 'mudanca') linhas.push(`${base} · você pediu mudança`);
			else linhas.push(aprovou ? `${base} · aprovado por ${por(aprovou)} às ${hora(aprovou)}` : `${base} · aprovado`);
			const artefato = portao.situacao === 'pendente' || portao.situacao === 'aprovado' ? portao.artefato : portao.situacao === 'vencido' ? portao.aprovado : undefined;
			if (artefato) linhas.push(`${artefato.caminho.split('/').at(-1)} · ${hashCurto(artefato.hash)}`);
		}
		if (f.id === 'tratamento' && e.decisoes.length > 0) linhas.push(`${e.decisoes.length} ${e.decisoes.length === 1 ? 'decisão registrada' : 'decisões registradas'}`);
		if (f.id === 'prova' && e.renders.prova) linhas.push(`Render ${e.renders.prova.seq}`, ...(e.renders.prova.conferencia ? [`${e.renders.prova.conferencia.pendentes.length} achados sem resposta`] : []));
		if (f.id === 'narracao' && e.custos.gasto > 0) linhas.push(`${formatarDolares(e.custos.gasto)} gastos`);
		if (linhas.length === 0 && e.concluidas.includes(f.id as Fase)) linhas.push('Concluída');
		if (linhas.length > 0) resumos[f.id] = {linhas};
	}
	return resumos;
}

// ---------------------------------------------------------------------------------------------------------------
// Feed

const TIPO_DO_ITEM: Record<ItemPublicado['tipoItem'], TipoDeItem> = {
	tratamento: 'tratamento',
	storyboard: 'tratamento',
	tela: 'tela',
	folha: 'folha',
	prova: 'prova',
	render: 'render',
	conferencia: 'conferencia',
	revisao: 'revisao',
};

/** `prova-31` é "render 31"; `folha-marcos` é "marcos"; `tratamento-v2` não tem referência. */
function referenciaDoItem(i: ItemPublicado): string | undefined {
	const n = /^(?:prova|render|conferencia)-(\d+)$/.exec(i.id)?.[1];
	if (n) return `render ${n}`;
	if (i.revisao) return `render ${i.revisao.render}`;
	if (i.tipoItem === 'folha' || i.tipoItem === 'tela') return i.id.replace(/^(folha|tela)-/, '');
	return undefined;
}

const MINIATURA_DE_ITEM = (v: VideoNoModelo, i: ItemPublicado, arquivos: Arquivos): string | undefined => {
	for (const a of i.artefatos) {
		const imagem = arquivos.imagem(a.caminho);
		if (imagem) return imagem;
	}
	// O quadro do meio do trecho que a prova mostra: o desenho usa o quadro 126 (o marco painel).
	return i.tipoItem === 'prova' || i.tipoItem === 'render' ? arquivos.quadro(v.slug, 126) : undefined;
};

function achadosDaConferencia(v: VideoNoModelo, render: number): {total: number; abertos: number} | undefined {
	const feita = [...v.eventos].reverse().find((ev): ev is Extract<Evento, {tipo: 'conferencia_feita'}> => ev.tipo === 'conferencia_feita' && ev.render === render);
	if (!feita) return undefined;
	const alcance = (['prova', 'completo'] as const).find((a) => v.estado?.renders[a]?.seq === render);
	const pendentes = alcance ? v.estado?.renders[alcance]?.conferencia?.pendentes.length : undefined;
	return {total: feita.achados.length, abertos: pendentes ?? feita.achados.length};
}

/** O feed do vídeo, do mais novo para o mais antigo. */
export function itensDoFeed(v: VideoNoModelo, arquivos: Arquivos, agora: number): ItemDoFeedDados[] {
	const comentariosPorItem = new Map<string, number>();
	for (const c of (v.estado?.comentarios ?? []).filter((x) => x.alvo && x.respondeA === undefined)) comentariosPorItem.set(c.item, (comentariosPorItem.get(c.item) ?? 0) + 1);
	return [...v.itens]
		.sort((a, b) => b.seq - a.seq)
		.map((i): ItemDoFeedDados => {
			const render = /^(?:conferencia)-(\d+)$/.exec(i.id)?.[1];
			const achados = render ? achadosDaConferencia(v, Number(render)) : i.revisao ? contarRevisao(v, i) : undefined;
			const hash = i.artefatos[0]?.hash;
			return {
				id: i.id,
				tipo: TIPO_DO_ITEM[i.tipoItem],
				referencia: referenciaDoItem(i),
				titulo: i.titulo,
				autor: i.autor,
				hora: i.em ? formatarQuando(i.em, agora) : '',
				extras: hash && i.tipoItem !== 'folha' && i.tipoItem !== 'conferencia' && i.tipoItem !== 'revisao' ? [hashCurto(hash, i.tipoItem === 'tratamento' ? 8 : 4)] : undefined,
				miniatura: MINIATURA_DE_ITEM(v, i, arquivos),
				novo: i.novo,
				comentarios: i.tipoItem === 'revisao' || i.tipoItem === 'conferencia' ? undefined : comentariosPorItem.get(i.id),
				veredito: i.revisao?.veredito,
				achados,
			};
		});
}

// ---------------------------------------------------------------------------------------------------------------
// Detalhe do item

const GRAVIDADES: Record<string, Gravidade> = {alta: 'alta', media: 'media', 'média': 'media', baixa: 'baixa', nao_verificavel: 'nao_verificavel', 'nao verificavel': 'nao_verificavel', 'não verificável': 'nao_verificavel'};

/**
 * Os históricos de antes do campo `revisao` do comentário guardam a gravidade e o lugar no texto, num de dois formatos:
 * "[revisão · alta · quadro 126, em 4,2 s, marco gancho] texto" (o core) e "[alta] q126 4,2 s painel: texto" (o desenho antigo).
 * Comentário novo traz tudo em campos, e `achadosDaRevisao` nem chega aqui.
 */
export function lerAchadoDoRevisor(texto: string): {gravidade: Gravidade; quadro?: number; em?: number; marco?: string; texto: string} {
	const doCore = /^\[revisão · ([^\]·]+?)(?: · ([^\]]+))?\]\s*(.*)$/s.exec(texto);
	if (doCore) {
		const onde = doCore[2] ?? '';
		const quadro = /quadro (\d+)/.exec(onde)?.[1];
		const em = /em (\d+(?:,\d+)?) s/.exec(onde)?.[1];
		return {gravidade: GRAVIDADES[doCore[1]!.trim().toLowerCase()] ?? 'media', quadro: quadro ? Number(quadro) : undefined, em: em ? Number(em.replace(',', '.')) : undefined, marco: /marco (\S+)/.exec(onde)?.[1], texto: doCore[3] ?? ''};
	}
	const m = /^\[([^\]]+)\]\s*(?:q(\d+))?\s*(?:(\d+(?:[.,]\d+)?)\s*s)?\s*(?:([a-z][\w-]*):)?\s*(.*)$/s.exec(texto);
	if (!m) return {gravidade: 'media', texto};
	return {
		gravidade: GRAVIDADES[m[1]!.toLowerCase()] ?? 'media',
		quadro: m[2] ? Number(m[2]) : undefined,
		em: m[3] ? Number(m[3].replace(',', '.')) : undefined,
		marco: m[4],
		texto: m[5] ?? '',
	};
}

type ComentarioDeEvento = Extract<Evento, {tipo: 'comentario'}>;

function achadosDaRevisao(v: VideoNoModelo, i: ItemPublicado, arquivos?: Arquivos): AchadoDeRevisao[] {
	if (!i.revisao) return [];
	const itemDoRender = [`prova-${i.revisao.render}`, `render-${i.revisao.render}`];
	const comentarios = v.eventos.filter((ev): ev is ComentarioDeEvento => ev.tipo === 'comentario' && itemDoRender.includes(ev.item) && ev.por.tipo === 'agente' && ev.por.sessao.papel === 'revisor');
	const atual = Math.max(v.estado?.renders.prova?.seq ?? 0, v.estado?.renders.completo?.seq ?? 0);
	return comentarios.map((c): AchadoDeRevisao => {
		const l = c.revisao ? {gravidade: c.revisao.gravidade, quadro: c.revisao.quadro, em: c.revisao.em, marco: c.revisao.marco, texto: c.texto} : lerAchadoDoRevisor(c.texto);
		const resolvido = v.eventos.some((ev) => ev.tipo === 'comentario_resolvido' && ev.comentario === c.seq);
		const entregue = v.eventos.find((ev) => ev.tipo === 'comentario_entregue' && ev.comentario === c.seq);
		const quadro = l.quadro ?? c.alvo?.quadro;
		return {
			id: `c${c.seq}`,
			gravidade: l.gravidade,
			texto: l.texto,
			quadro,
			em: l.em ?? (quadro !== undefined ? quadro / 30 : 0),
			marco: l.marco ?? c.alvo?.marco,
			situacao: resolvido ? {tipo: 'resolvido', render: atual} : entregue ? {tipo: 'entregue', hora: formatarHora(Date.parse(entregue.em))} : {tipo: 'aberto'},
			miniatura: quadro !== undefined ? arquivos?.quadro(v.slug, quadro) : undefined,
		};
	});
}

const contarRevisao = (v: VideoNoModelo, i: ItemPublicado): {total: number} | undefined => {
	const total = achadosDaRevisao(v, i).length;
	return total > 0 ? {total} : undefined;
};

/** As seções `## ` de um texto em Markdown. O que vem antes do primeiro `##` entra como a seção do título. */
export function secoesDoMarkdown(texto: string): {titulo: string; texto: string}[] {
	const secoes: {titulo: string; linhas: string[]}[] = [];
	for (const linha of texto.split('\n')) {
		const t = /^#{1,3}\s+(.*)$/.exec(linha);
		if (t) secoes.push({titulo: t[1]!.trim(), linhas: []});
		else secoes.at(-1)?.linhas.push(linha);
	}
	return secoes.map((s) => ({titulo: s.titulo, texto: s.linhas.join('\n').trim()})).filter((s) => s.texto !== '');
}

const tituloDoItem = (i: ItemPublicado, ref: string | undefined) => (ref && (i.tipoItem === 'revisao' || i.tipoItem === 'conferencia' || i.tipoItem === 'prova' || i.tipoItem === 'render') ? `${i.titulo} · ${ref}` : i.titulo);

/** O detalhe dos itens que abrem no painel. Prova e render abrem no player, não aqui. */
export function detalheDoItem(v: VideoNoModelo, itemId: string, arquivos: Arquivos, agora: number): DetalheDoItemDados | undefined {
	const i = v.itens.find((x) => x.id === itemId);
	if (!i || i.tipoItem === 'prova' || i.tipoItem === 'render') return undefined;
	const ref = referenciaDoItem(i);
	const titulo = tituloDoItem(i, ref);
	const renderAtual = Math.max(v.estado?.renders.prova?.seq ?? 0, v.estado?.renders.completo?.seq ?? 0);
	const hashes = i.artefatos[0] ? hashCurto(i.artefatos[0].hash) : undefined;
	const meta = [i.autor, i.em ? formatarQuando(i.em, agora) : undefined, hashes].filter(Boolean).join(' · ');
	const ausente = i.artefatos.find((a) => !arquivos.existe(a.caminho));
	if (v.carga === 'carregando') return {titulo, situacao: {tipo: 'carregando'}};
	if (ausente && i.tipoItem !== 'conferencia' && i.tipoItem !== 'revisao') return {titulo, meta, situacao: {tipo: 'arquivoAusente', caminho: ausente.caminho, substituidoPor: renderAtual}};
	if (i.revisao && i.revisao.render !== renderAtual) return {titulo, meta: `${meta} · ${i.revisao.veredito}`, situacao: {tipo: 'antigo', render: i.revisao.render, atual: renderAtual}};
	switch (i.tipoItem) {
		case 'revisao': {
			const achados = achadosDaRevisao(v, i, arquivos);
			return {titulo, meta: `${meta} · ${achados.length} achados`, situacao: {tipo: 'pronto', conteudo: {tipo: 'revisao', veredito: i.revisao?.veredito, achados, selecionado: achados.find((a) => a.situacao.tipo !== 'resolvido')?.id}}};
		}
		case 'conferencia': {
			const render = Number(/-(\d+)$/.exec(i.id)?.[1]);
			const feita = [...v.eventos].reverse().find((ev): ev is Extract<Evento, {tipo: 'conferencia_feita'}> => ev.tipo === 'conferencia_feita' && ev.render === render);
			const achados = (feita?.achados ?? []).map((a): AchadoDeConferencia => {
				const resp = v.eventos.find((ev): ev is Extract<Evento, {tipo: 'achado_respondido'}> => ev.tipo === 'achado_respondido' && ev.conferencia === feita?.seq && ev.achado === a.id);
				return {id: a.id, texto: a.texto, ...(resp && {resposta: {texto: resp.resposta, hora: formatarHora(Date.parse(resp.em))}})};
			});
			return {titulo, meta: `${meta} · ${achados.length} achados`, situacao: {tipo: 'pronto', conteudo: {tipo: 'conferencia', achados}}};
		}
		case 'folha': {
			const quadros = i.artefatos.flatMap((a) => {
				const imagem = arquivos.imagem(a.caminho);
				if (!imagem) return [];
				const s = Number(/-(\d+(?:\.\d+)?)\.(?:jpe?g|png)$/i.exec(a.caminho)?.[1] ?? 0);
				return [{quadro: Math.round(s * 30), em: s, miniatura: imagem}];
			});
			return {titulo, meta: `${meta} · ${quadros.length} quadros`, situacao: {tipo: 'pronto', conteudo: {tipo: 'folha', quadros}}};
		}
		case 'tela': {
			const imagem = i.artefatos.map((a) => arquivos.imagem(a.caminho)).find(Boolean);
			if (!imagem) return {titulo, meta, situacao: {tipo: 'arquivoAusente', caminho: i.artefatos[0]?.caminho ?? '', substituidoPor: renderAtual}};
			return {titulo, meta, situacao: {tipo: 'pronto', conteudo: {tipo: 'tela', imagem, abreviacoes: arquivos.abreviacoes(i.id)}}};
		}
		case 'tratamento':
		case 'storyboard': {
			const texto = i.artefatos[0] ? arquivos.texto(i.artefatos[0].caminho) : undefined;
			const secoes = texto ? secoesDoMarkdown(texto) : [];
			return {titulo, meta, situacao: {tipo: 'pronto', conteudo: {tipo: 'tratamento', secoes: secoes.slice(0, 2), secoesOcultas: Math.max(0, secoes.length - 2)}}};
		}
	}
}

// ---------------------------------------------------------------------------------------------------------------
// Player

export type RenderDoPlayer = {caminho: string; titulo: string; hash: string; item?: string};

/**
 * O render que o player abre: o do item aberto, ou o mais recente do feed. Sem item de render no feed (o pi pediu o portão da
 * prova direto, sem rodar `render`), o do estado: o render vigente e, depois, o artefato `.mp4` do portão (de `completo` e
 * então de `prova`). Por último, `out/<slug>.mp4`. Só o render do feed tem `item`: é nele que se comenta.
 * Com `arquivos`, um candidato cujo arquivo sumiu dá a vez ao seguinte; só o item que a pessoa abriu vale mesmo sem arquivo
 * (foi ele que ela pediu, e o player diz que falta).
 */
export function renderDoPlayer(v: VideoNoModelo, itemAberto?: string, arquivos?: Pick<Arquivos, 'existe'>): RenderDoPlayer | undefined {
	const doItem = (i: ItemPublicado): RenderDoPlayer | undefined => {
		const a = i.artefatos[0];
		if (!a) return undefined;
		const ref = referenciaDoItem(i);
		return {caminho: a.caminho, titulo: `${i.tipoItem === 'prova' ? 'Prova' : 'Render'}${ref ? ` · ${ref}` : ''}`, hash: hashCurto(a.hash), item: i.id};
	};
	const ehRender = (i: ItemPublicado) => i.tipoItem === 'prova' || i.tipoItem === 'render';
	const daVez = itemAberto ? v.itens.find((i) => i.id === itemAberto && ehRender(i)) : undefined;
	const pedido = daVez && doItem(daVez);
	if (pedido) return pedido;
	const existe = (r: RenderDoPlayer | undefined): r is RenderDoPlayer => r !== undefined && (!arquivos || arquivos.existe(r.caminho));
	const doFeed = [...v.itens].reverse().filter(ehRender).map(doItem);
	return [...doFeed, ...rendersDoEstado(v), ...(arquivos ? [renderNoDisco(v.slug)] : [])].find(existe);
}

const ehMp4 = (caminho: string) => /\.mp4$/i.test(caminho);

/** Os renders que o estado conhece, na ordem em que valem: de cada alcance (completo, depois prova), o vigente e o do portão. */
function rendersDoEstado(v: VideoNoModelo): RenderDoPlayer[] {
	const e = v.estado;
	if (!e) return [];
	return (['completo', 'prova'] as const).flatMap((alcance): RenderDoPlayer[] => {
		const nome = alcance === 'completo' ? 'Render completo' : 'Prova';
		const achados: RenderDoPlayer[] = [];
		const render = e.renders[alcance];
		if (render && ehMp4(render.artefato.caminho)) achados.push({caminho: render.artefato.caminho, titulo: `${nome} · render ${render.seq}`, hash: hashCurto(render.artefato.hash)});
		const p = e.portoes[alcance];
		const artefato = p?.situacao === 'vencido' ? p.aprovado : p && 'artefato' in p ? p.artefato : undefined;
		if (p && artefato && ehMp4(artefato.caminho)) {
			const situacao = p.situacao === 'pendente' ? 'esperando aprovação' : p.situacao === 'vencido' ? 'aprovada, mudou depois' : 'aprovada';
			// Vencida: o arquivo que o player abre é o de agora, não o que foi aprovado.
			achados.push({caminho: artefato.caminho, titulo: `${nome} ${situacao}`, hash: hashCurto(p.situacao === 'vencido' ? p.atual : artefato.hash)});
		}
		return achados;
	});
}

/** `out/<slug>.mp4`: só entra quando há como saber se o arquivo existe. */
function renderNoDisco(slug: string): RenderDoPlayer {
	const caminho = `out/${slug}.mp4`;
	return {caminho, titulo: caminho, hash: ''};
}

/**
 * Os comentários do estado que estão presos num quadro do item, no formato do player. Uma resposta (`respondeA`) não é um ponto
 * novo: entra na conversa do comentário que ela responde, com a resposta do pi a ela, na ordem do histórico.
 */
export function comentariosDoPlayer(v: VideoNoModelo, item: string | undefined, agora: number): ComentarioDoVideo[] {
	if (!v.estado || !item) return [];
	const hora = (ev: Evento | undefined) => formatarHora(ev ? Date.parse(ev.em) : agora);
	return v.estado.comentarios
		.filter((c) => c.item === item && c.alvo && c.respondeA === undefined)
		.map((c, n): ComentarioDoVideo => {
			const respostas = v.eventos.filter((e): e is ComentarioDeEvento => e.tipo === 'comentario' && e.respondeA === c.seq);
			const daConversa = new Set([c.seq, ...respostas.map((r) => r.seq)]);
			const resolucoes = v.eventos.filter((e): e is Extract<Evento, {tipo: 'comentario_resolvido'}> => e.tipo === 'comentario_resolvido' && daConversa.has(e.comentario));
			const mensagens = [
				{seq: c.seq, id: `m${c.seq}`, autor: 'voce' as const, hora: hora(v.eventos.find((e) => e.seq === c.seq)), texto: c.texto},
				...respostas.map((r) => ({seq: r.seq, id: `m${r.seq}`, autor: r.por.tipo === 'agente' ? ('pi' as const) : ('voce' as const), hora: hora(r), texto: r.texto})),
				...resolucoes.map((r) => ({seq: r.seq, id: `r${r.seq}`, autor: 'pi' as const, hora: hora(r), texto: r.como, situacao: 'entregue'})),
			].sort((a, b) => a.seq - b.seq);
			return {
				id: `c${c.seq}`,
				numero: n + 1,
				quadro: c.alvo!.quadro,
				x: c.alvo!.x,
				y: c.alvo!.y,
				alvo: c.alvo!.elemento ? {arquivo: c.alvo!.elemento.arquivo.split('/').at(-1)!, linha: c.alvo!.elemento.linha, componente: c.alvo!.elemento.componente.replace(/[<>]/g, '')} : undefined,
				mensagens: mensagens.map(({seq: _seq, ...m}) => m),
			};
		});
}

// ---------------------------------------------------------------------------------------------------------------
// Conversa e paradas

/** Quanto do contexto já foi usado, no formato do composer. */
export function contextoDoComposer(s: SessaoNoModelo | undefined): {percentual: number; rotulo: string} {
	if (!s?.contexto) return {percentual: 0, rotulo: 'sem uso ainda'};
	const p = s.contexto.usado / s.contexto.janela;
	return {percentual: Math.min(1, p), rotulo: `${Math.round(p * 100)}% de ${janelaCurta(s.contexto.janela)}`};
}

export const rotuloDaFase = (fase: string): string => FASES.find((f) => f.id === fase)?.rotulo ?? fase;

/** As paradas que entram na conversa antes do bloco de número `i` (a posição em que foram pedidas). */
export function paradasAntesDe(v: VideoNoModelo, i: number, total: number): ParadaRegistro[] {
	return v.paradas.filter((p) => Math.min(p.apos, total) === i);
}

export {nomeDoModelo};
