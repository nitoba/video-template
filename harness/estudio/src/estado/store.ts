// O store: aplica as `Mensagem`s da ponte (e as ações locais) sobre o `ModeloDeTela`. Puro: sem React, sem relógio
// próprio (o tempo entra por `opcoes.relogio`, para os testes). O estado do vídeo é sempre o do core: `aplicar` a cada
// `evento`. Só a conversa em curso (o `EventoAgente`) é efêmera e mora aqui.
import {aplicar, ehLegado} from '../../../core/estado';
import type {Estado, Evento, EventoAgente, Mensagem} from './tipos-do-core';
import {
	modeloVazio,
	type AcaoLocal,
	type Bloco,
	type Chamada,
	type ItemPublicado,
	type ModeloDeTela,
	type ParadaRegistro,
	type SessaoNoModelo,
	type VideoNoModelo,
} from './modelo';

export type Relogio = () => number;

export interface Store {
	ler(): ModeloDeTela;
	assinar(ouvinte: () => void): () => void;
	despachar(entrada: Mensagem | AcaoLocal): void;
}

export function criarStore(opcoes: {relogio?: Relogio; inicial?: ModeloDeTela} = {}): Store {
	const relogio = opcoes.relogio ?? Date.now;
	let modelo = opcoes.inicial ?? modeloVazio();
	const ouvintes = new Set<() => void>();
	return {
		ler: () => modelo,
		assinar(ouvinte) {
			ouvintes.add(ouvinte);
			return () => void ouvintes.delete(ouvinte);
		},
		despachar(entrada) {
			const proximo = aplicarEntrada(modelo, entrada, relogio());
			if (proximo === modelo) return;
			modelo = proximo;
			for (const o of [...ouvintes]) o();
		},
	};
}

// ---------------------------------------------------------------------------------------------------------------
// Entrada

export function aplicarEntrada(m: ModeloDeTela, entrada: Mensagem | AcaoLocal, agora: number): ModeloDeTela {
	switch (entrada.tipo) {
		case 'lista':
			return {...m, videos: entrada.videos};
		case 'snapshot':
			return aplicarSnapshot(m, entrada.slug, entrada.estado, agora, entrada.historico, entrada.desfaziveis);
		case 'evento':
			return aplicarEvento(m, entrada.slug, entrada.evento, agora);
		case 'agente':
			return noVideo(m, entrada.slug, (v) => aplicarAgente(v, entrada.sessao, entrada.ev, agora));
		case 'sessao':
			return noVideo(m, entrada.slug, (v) => aplicarSessao(v, entrada));
		case 'config': {
			const {tipo: _tipo, ...config} = entrada;
			// A pasta do template mudou: os vídeos, as sessões e as conversas eram da outra raiz. Fica só o que o Estúdio sabe de si.
			if (m.config && m.config.raiz !== config.raiz) return {...modeloVazio(), config};
			return {...m, config};
		}
		default:
			return aplicarLocal(m, entrada, agora);
	}
}

const videoNovo = (slug: string): VideoNoModelo => ({slug, carga: 'carregando', itens: [], paradas: [], vetos: [], sessoes: {}, eventos: []});

function noVideo(m: ModeloDeTela, slug: string, f: (v: VideoNoModelo) => VideoNoModelo): ModeloDeTela {
	const antes = m.abertos[slug] ?? videoNovo(slug);
	const depois = f(antes);
	if (depois === antes && m.abertos[slug]) return m;
	return {...m, abertos: {...m.abertos, [slug]: depois}};
}

// ---------------------------------------------------------------------------------------------------------------
// Snapshot e eventos

function aplicarSnapshot(m: ModeloDeTela, slug: string, estado: Estado | {legado: true; slug: string}, agora: number, historico: readonly Evento[] = [], desfaziveis: readonly number[] = []): ModeloDeTela {
	return noVideo(m, slug, (v) => {
		if (ehLegado(estado)) return {...v, carga: 'legado', erroDeCarga: undefined, estado: undefined};
		// A hora e o autor vêm do histórico do snapshot (ou de um evento que já chegou); o que só o `Estado` conhece entra sem hora.
		const doHistorico = new Map(historico.flatMap((ev) => (ev.tipo === 'item_publicado' ? [[ev.item, ev] as const] : [])));
		const conhecidos = new Map(v.itens.map((i) => [i.id, i]));
		const itens = Object.entries(estado.itens)
			.map(([id, i]): ItemPublicado => {
				const ev = doHistorico.get(id);
				const em = ev ? Date.parse(ev.em) || 0 : 0;
				return conhecidos.get(id) ?? {id, seq: i.seq, tipoItem: i.tipoItem, titulo: i.titulo, artefatos: i.artefatos, sessao: i.sessao, em, autor: ev ? NOME_DO_AUTOR(ev.por) : 'pi', ...(ev?.revisao && {revisao: ev.revisao}), novo: false};
			})
			.sort((a, b) => a.seq - b.seq);
		const horaDe = (seq: number) => Date.parse(historico.find((ev) => ev.seq === seq)?.em ?? '') || 0;
		const decisoes = new Map(historico.flatMap((ev) => (ev.tipo === 'portao_aprovado' || ev.tipo === 'mudanca_pedida' ? [[ev.pedido, ev] as const] : [])));
		const paradas = [...v.paradas];
		for (const [fase, p] of Object.entries(estado.portoes)) {
			if (!p || paradas.some((r) => r.pedido === p.pedido)) continue;
			const pedido = historico.find((ev) => ev.seq === p.pedido);
			const resumo = pedido?.tipo === 'portao_pedido' ? pedido.resumo : '';
			const pediuEm = horaDe(p.pedido);
			const decisao = decisoes.get(p.pedido);
			if (p.situacao === 'mudanca') paradas.push({pedido: p.pedido, fase, resumo, pediuEm, apos: 0, decisao: {tipo: 'mudanca', em: decisao ? Date.parse(decisao.em) || 0 : 0, texto: p.texto}});
			else if (p.situacao === 'pendente') paradas.push({pedido: p.pedido, fase, resumo: p.resumo, artefato: p.artefato, custo: p.custo, pediuEm: pediuEm || agora, apos: 0});
			else paradas.push({pedido: p.pedido, fase, resumo, artefato: p.situacao === 'aprovado' ? p.artefato : undefined, pediuEm, apos: 0, decisao: {tipo: 'aprovada', em: decisao ? Date.parse(decisao.em) || 0 : 0}});
		}
		// Os vetos do passado já foram vistos e voltam dispensados, menos os que a ponte ainda sabe desfazer: esses seguem com o botão até a pessoa escolher.
		const vetos = [...v.vetos];
		for (const ev of historico) {
			if (ev.tipo === 'veto' && !vetos.some((x) => x.veto === ev.seq)) {
				vetos.push({veto: ev.seq, sessao: ev.sessao, ferramenta: ev.ferramenta, motivo: ev.motivo, camada: ev.camada, em: Date.parse(ev.em) || 0, dispensado: !(ev.camada === 'auditoria' && desfaziveis.includes(ev.seq))});
			}
		}
		const eventos = v.eventos.length > 0 ? v.eventos : [...historico];
		return {...v, carga: 'pronto', erroDeCarga: undefined, estado, itens, paradas, vetos, eventos};
	});
}

const NOME_DO_AUTOR = (por: Evento['por']): string => (por.tipo === 'agente' ? (por.sessao.papel ?? 'pi') : por.nome);

function aplicarEvento(m: ModeloDeTela, slug: string, ev: Evento, agora: number): ModeloDeTela {
	const atual = m.abertos[slug];
	// Sem snapshot ainda não há o que dobrar; evento já visto (reconexão com `desde`) é descartado.
	if (!atual?.estado || ev.seq <= atual.estado.seq) return m;
	return noVideo(m, slug, (v) => {
		const estado = aplicar(v.estado!, ev);
		const em = Date.parse(ev.em) || agora;
		let proximo: VideoNoModelo = {...v, estado, eventos: [...v.eventos, ev]};
		switch (ev.tipo) {
			case 'item_publicado': {
				const item: ItemPublicado = {
					id: ev.item,
					seq: ev.seq,
					tipoItem: ev.tipoItem,
					titulo: ev.titulo,
					artefatos: ev.artefatos,
					sessao: ev.sessao,
					em,
					autor: NOME_DO_AUTOR(ev.por),
					revisao: ev.revisao,
					novo: agora - em < 120_000,
				};
				proximo = {...proximo, itens: [...proximo.itens.filter((i) => i.id !== ev.item), item].sort((a, b) => a.seq - b.seq)};
				break;
			}
			case 'portao_pedido': {
				const ativa = proximo.sessaoAtiva ? proximo.sessoes[proximo.sessaoAtiva] : undefined;
				const registro: ParadaRegistro = {pedido: ev.seq, fase: ev.fase, resumo: ev.resumo, artefato: ev.artefato, custo: ev.custo, pediuEm: em, apos: ativa?.blocos.length ?? 0};
				proximo = {...proximo, paradas: [...proximo.paradas, registro]};
				break;
			}
			case 'portao_aprovado':
				proximo = {...proximo, paradas: decidir(proximo.paradas, ev.pedido, {tipo: 'aprovada', em})};
				break;
			case 'mudanca_pedida':
				proximo = {...proximo, paradas: decidir(proximo.paradas, ev.pedido, {tipo: 'mudanca', em, texto: ev.texto})};
				break;
			case 'veto':
				proximo = {...proximo, vetos: [...proximo.vetos, {veto: ev.seq, sessao: ev.sessao, ferramenta: ev.ferramenta, motivo: ev.motivo, camada: ev.camada, em, dispensado: false}]};
				break;
			default:
				break;
		}
		return proximo;
	});
}

const decidir = (paradas: ParadaRegistro[], pedido: number, decisao: NonNullable<ParadaRegistro['decisao']>): ParadaRegistro[] =>
	paradas.map((p) => (p.pedido === pedido ? {...p, decisao} : p));

// ---------------------------------------------------------------------------------------------------------------
// Sessões e a conversa

const sessaoNova = (id: string, modelo: SessaoNoModelo['modelo'], papel?: string, viva = true): SessaoNoModelo => ({id, modelo, papel, viva, blocos: [], turno: null, fila: [], proximo: 1, turnos: 0});

function aplicarSessao(v: VideoNoModelo, msg: Extract<Mensagem, {tipo: 'sessao'}>): VideoNoModelo {
	const antiga = v.sessoes[msg.sessao] ?? sessaoNova(msg.sessao, msg.modelo, msg.papel, msg.viva);
	const sessao: SessaoNoModelo = {...antiga, modelo: msg.modelo, papel: msg.papel, viva: msg.viva, turno: msg.viva ? antiga.turno : null};
	let sessaoAtiva = v.sessaoAtiva;
	if (!msg.papel) {
		if (msg.viva) sessaoAtiva = msg.sessao;
		else if (sessaoAtiva === msg.sessao) sessaoAtiva = undefined;
	}
	return {...v, sessoes: {...v.sessoes, [msg.sessao]: sessao}, sessaoAtiva};
}

function naSessao(v: VideoNoModelo, id: string, f: (s: SessaoNoModelo) => SessaoNoModelo): VideoNoModelo {
	const antiga = v.sessoes[id];
	// Uma sessão que só aparece pela conversa nasce com o modelo do primeiro turno (ou do padrão) e vale como a ativa.
	const base = antiga ?? sessaoNova(id, {provedor: 'anthropic', id: 'claude-opus-5-5'});
	const sessao = f(base);
	return {...v, sessoes: {...v.sessoes, [id]: sessao}, sessaoAtiva: v.sessaoAtiva ?? (sessao.papel ? undefined : id)};
}

const idDeBloco = (s: SessaoNoModelo, prefixo: string): [string, SessaoNoModelo] => [`${s.id}:${prefixo}${s.proximo}`, {...s, proximo: s.proximo + 1}];

/** Fecha o texto que ainda chegava (o pi passou a chamar uma ferramenta, ou o turno acabou). */
const fecharTexto = (blocos: Bloco[], estado: 'concluida' | 'parada', agora: number): Bloco[] =>
	blocos.map((b) => (b.tipo !== 'pi' || b.estado !== 'escrevendo' ? b : {...b, estado, ...(estado === 'parada' && {paradaEm: agora})}));

/** Os tokens do turno vão na última mensagem do pi dele (a resposta), mesmo que o turno tenha terminado numa ferramenta. */
function comTokensDoTurno(blocos: Bloco[], turno: number, tokens: number | undefined): Bloco[] {
	if (tokens === undefined) return blocos;
	const i = blocos.findLastIndex((b) => b.tipo === 'pi' && b.turno === turno && b.estado === 'concluida');
	return i < 0 ? blocos : blocos.map((b, j) => (j === i ? {...b, tokens} : b));
}

/** A mensagem do usuário na conversa. Com um turno em curso, ou pedindo `depois`, ela espera na fila até o turno acabar. */
function comMensagemDoUsuario(s: SessaoNoModelo, texto: string, quando: 'agora' | 'depois', agora: number): SessaoNoModelo {
	const [bid, s2] = idDeBloco(s, 'u');
	const fila = quando === 'depois' || s.turno !== null;
	return {...s2, paradaPorVoce: undefined, fila: fila ? [...s2.fila, texto] : s2.fila, blocos: [...s2.blocos, {tipo: 'usuario', id: bid, texto, em: agora, fila}]};
}

function aplicarAgente(v: VideoNoModelo, id: string, ev: EventoAgente, agora: number): VideoNoModelo {
	return naSessao(v, id, (s) => {
		switch (ev.tipo) {
			case 'usuario':
				return comMensagemDoUsuario(s, ev.texto, ev.quando, agora);
			case 'turno_inicio': {
				const turnos = s.turnos + 1;
				return {...s, modelo: ev.modelo, turnos, paradaPorVoce: undefined, plano: undefined, turno: {numero: turnos, modelo: ev.modelo, papel: ev.papel, inicio: agora, contextoNoInicio: s.contexto?.usado}};
			}
			case 'texto': {
				const t = s.turno;
				const ultimo = s.blocos.at(-1);
				if (ultimo?.tipo === 'pi' && ultimo.estado === 'escrevendo' && ultimo.turno === (t?.numero ?? 0)) {
					return {...s, blocos: [...s.blocos.slice(0, -1), {...ultimo, texto: ultimo.texto + ev.delta}]};
				}
				const [bid, s2] = idDeBloco(s, 'b');
				const novo: Bloco = {tipo: 'pi', id: bid, turno: t?.numero ?? 0, modelo: t?.modelo ?? s.modelo, em: agora, texto: ev.delta, estado: 'escrevendo'};
				return {...s2, blocos: [...fecharTexto(s2.blocos, 'concluida', agora), novo]};
			}
			case 'raciocinio': {
				const ultimo = s.blocos.at(-1);
				if (ultimo?.tipo === 'raciocinio') return {...s, blocos: [...s.blocos.slice(0, -1), {...ultimo, texto: ultimo.texto + ev.delta}]};
				const [bid, s2] = idDeBloco(s, 'r');
				return {...s2, blocos: [...s2.blocos, {tipo: 'raciocinio', id: bid, turno: s.turno?.numero ?? 0, texto: ev.delta}]};
			}
			case 'plano':
				return {...s, plano: ev.passos};
			case 'ferramenta_inicio': {
				const chamada: Chamada = {id: ev.chamada, nome: ev.nome, args: ev.args, status: 'rodando', progresso: [], inicio: agora};
				const blocos = fecharTexto(s.blocos, 'concluida', agora);
				const ultimo = blocos.at(-1);
				if (ultimo?.tipo === 'ferramentas' && ultimo.turno === (s.turno?.numero ?? 0)) {
					return {...s, blocos: [...blocos.slice(0, -1), {...ultimo, chamadas: [...ultimo.chamadas, chamada]}]};
				}
				const [bid, s2] = idDeBloco(s, 'f');
				return {...s2, blocos: [...blocos, {tipo: 'ferramentas', id: bid, turno: s.turno?.numero ?? 0, chamadas: [chamada]}]};
			}
			case 'ferramenta_progresso':
				return {...s, blocos: naChamada(s.blocos, ev.chamada, (c) => ({...c, progresso: [...c.progresso, ev.texto]}))};
			case 'ferramenta_fim':
				return {
					...s,
					blocos: naChamada(s.blocos, ev.chamada, (c) => ({
						...c,
						status: ev.vetada ? 'vetada' : ev.ok ? 'concluida' : 'falhou',
						resumo: ev.resumo,
						fim: agora,
						...(ev.vetada && {veto: ev.vetada}),
					})),
				};
			case 'contexto':
				return {...s, contexto: {usado: ev.usado, janela: ev.janela}};
			case 'turno_fim': {
				// O pi-acp só diz quanto do contexto está usado, ao fim do turno: os tokens da resposta são o que o contexto cresceu.
				// Sem leitura anterior (a primeira resposta da sessão) o contexto começou vazio.
				const inicial = s.turno?.contextoNoInicio ?? 0;
				const tokens = s.turno && s.contexto && s.contexto.usado > inicial ? s.contexto.usado - inicial : undefined;
				const blocos = comTokensDoTurno(fecharTexto(s.blocos, 'concluida', agora), s.turno?.numero ?? 0, tokens);
				return {...s, turno: null, fila: [], blocos: blocos.map((b) => (b.tipo === 'usuario' && b.fila ? {...b, fila: false} : b))};
			}
			case 'erro': {
				const blocos = fecharCamadas(s.blocos);
				const ultimo = blocos.at(-1);
				if (ultimo?.tipo === 'pi' && ultimo.estado === 'escrevendo') {
					return {...s, turno: null, blocos: [...blocos.slice(0, -1), {...ultimo, estado: 'erro', erro: ev.texto}]};
				}
				const [bid, s2] = idDeBloco(s, 'b');
				return {...s2, turno: null, blocos: [...blocos, {tipo: 'pi', id: bid, turno: s.turno?.numero ?? 0, modelo: s.turno?.modelo ?? s.modelo, em: agora, texto: '', estado: 'erro', erro: ev.texto}]};
			}
		}
	});
}

/** Chamadas que ficaram rodando quando o turno caiu viram falhas (ninguém vai terminá-las). */
const fecharCamadas = (blocos: Bloco[]): Bloco[] =>
	blocos.map((b) => (b.tipo === 'ferramentas' ? {...b, chamadas: b.chamadas.map((c): Chamada => (c.status === 'rodando' ? {...c, status: 'falhou', resumo: 'interrompida'} : c))} : b));

function naChamada(blocos: Bloco[], chamada: string, f: (c: Chamada) => Chamada): Bloco[] {
	for (let i = blocos.length - 1; i >= 0; i--) {
		const b = blocos[i]!;
		if (b.tipo !== 'ferramentas' || !b.chamadas.some((c) => c.id === chamada)) continue;
		const novo: Bloco = {...b, chamadas: b.chamadas.map((c) => (c.id === chamada ? f(c) : c))};
		return [...blocos.slice(0, i), novo, ...blocos.slice(i + 1)];
	}
	return blocos;
}

// ---------------------------------------------------------------------------------------------------------------
// Ações locais

function aplicarLocal(m: ModeloDeTela, a: AcaoLocal, agora: number): ModeloDeTela {
	switch (a.tipo) {
		case 'local_carregando':
			return noVideo(m, a.slug, (v) => (v.carga === 'pronto' || v.carga === 'legado' ? v : {...v, carga: 'carregando', erroDeCarga: undefined}));
		case 'local_erro_de_carga':
			return noVideo(m, a.slug, (v) => ({...v, carga: 'erro', erroDeCarga: a.erro}));
		case 'local_parada_por_voce':
			return noVideo(m, a.slug, (v) =>
				naSessao(v, a.sessao, (s) => ({...s, turno: null, paradaPorVoce: {em: agora}, blocos: fecharCamadas(fecharTexto(s.blocos, 'parada', agora))})),
			);
		case 'local_continuar':
			return noVideo(m, a.slug, (v) => naSessao(v, a.sessao, (s) => ({...s, paradaPorVoce: undefined})));
		case 'local_fila_removida':
			return noVideo(m, a.slug, (v) => naSessao(v, a.sessao, (s) => ({...s, fila: [], blocos: s.blocos.filter((b) => !(b.tipo === 'usuario' && b.fila))})));
		case 'local_item_visto':
			return noVideo(m, a.slug, (v) => ({...v, itens: v.itens.map((i) => (i.id === a.item && i.novo ? {...i, novo: false} : i))}));
		case 'local_veto_dispensado':
			return noVideo(m, a.slug, (v) => ({...v, vetos: v.vetos.map((x) => (x.veto === a.veto ? {...x, dispensado: true} : x))}));
		case 'local_falha_de_acao':
			return {...m, falha: {titulo: a.titulo, texto: a.texto}};
		case 'local_falha_dispensada':
			return m.falha ? {...m, falha: undefined} : m;
		case 'local_arquivos':
			// Só o vídeo que já está aberto guarda a lista; uma resposta que chega depois de a pasta trocar não cria vídeo do nada.
			return m.abertos[a.slug] ? noVideo(m, a.slug, (v) => (mesmaLista(v.arquivos, a.arquivos) ? v : {...v, arquivos: a.arquivos})) : m;
	}
}

const mesmaLista = (a: readonly string[] | undefined, b: readonly string[]) => a !== undefined && a.length === b.length && a.every((x, i) => x === b[i]);
