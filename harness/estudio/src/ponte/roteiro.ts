/**
 * A ponte de roteiro: implementa `Ponte` sem core, sem pi e sem rede. Guarda um histórico por vídeo (eventos de
 * verdade, com `seq` e `em`, validados pelo `reduzir`/`aplicar` do core) e responde às ações do Estúdio tocando
 * sequências de mensagens com tempos: uma mensagem sua inicia um turno roteirizado, aprovar encolhe a parada e o pi
 * segue, parar cancela o que falta tocar. É o que o app abre por padrão e o que a galeria e os testes usam.
 * Os roteiros em si (os vídeos, as falas) moram em `dados/telas.ts`.
 */
import {aplicar, reduzir, type Estado, type Evento, type EventoNovo, type Autor, type Fase, type Modelo, type Papel} from '../../../core';
import {pedidosPendentes} from '../../../core/videos';
import {CONFIGURACOES_PADRAO, normalizar, validarPastaDoTemplate, type ResultadoDaPasta} from './configuracao';
import {MODELO_PADRAO_DO_PI, type Acao, type ChaveGuardada, type ConfiguracoesDoEstudio, type EventoAgente, type Mensagem, type NavegadorDeCaptura, type Ponte, type ProvedorDoPi, type Resposta, type ResumoNaLista} from './contrato';

/** Um evento a anexar, sem `seq` e `em` (a ponte atribui). O autor padrão é a sessão do vídeo. */
export type EventoParaAnexar = EventoNovo extends infer E ? (E extends EventoNovo ? Omit<E, 'por'> & {por?: Autor} : never) : never;

export type PassoDoRoteiro =
	| {apos: number; ev: EventoAgente}
	| {apos: number; anexar: EventoParaAnexar; humano?: boolean}
	| {apos: number; sessao: {modelo?: Modelo; viva: boolean}};

export interface ContextoDoRoteiro {
	slug: string;
	sessao: string;
	estado: Estado;
	eventos: readonly Evento[];
	agora: number;
}

/** Monta uma lista de passos sabendo o `seq` que cada evento vai ter: `anexar` devolve o número que ele vai receber. */
export class Construtor {
	readonly passos: PassoDoRoteiro[] = [];
	private seq: number;
	constructor(readonly ctx: ContextoDoRoteiro) {
		this.seq = ctx.estado.seq;
	}
	agente(apos: number, ev: EventoAgente): this {
		this.passos.push({apos, ev});
		return this;
	}
	/** Anexa um evento ao histórico e devolve o `seq` dele. */
	anexar(apos: number, anexar: EventoParaAnexar): number {
		this.passos.push({apos, anexar});
		return ++this.seq;
	}
	/** O texto do pi chegando em pedaços, `ritmo` ms entre eles. */
	texto(apos: number, texto: string, ritmo = 70): this {
		const pedacos = texto.match(/\S+\s*/g) ?? [texto];
		const grupos: string[] = [];
		for (let i = 0; i < pedacos.length; i += 3) grupos.push(pedacos.slice(i, i + 3).join(''));
		grupos.forEach((g, i) => this.passos.push({apos: i === 0 ? apos : ritmo, ev: {tipo: 'texto', delta: g}}));
		return this;
	}
	/** Uma chamada de ferramenta inteira: início, linhas de progresso, fim. */
	ferramenta(apos: number, chamada: string, nome: string, args: unknown, opcoes: {progresso?: string[]; duracao?: number; ok?: boolean; resumo?: string; vetada?: {camada: 'ferramenta' | 'extensao_pi' | 'auditoria'; motivo: string}} = {}): this {
		this.passos.push({apos, ev: {tipo: 'ferramenta_inicio', chamada, nome, args}});
		const linhas = opcoes.progresso ?? [];
		const passo = (opcoes.duracao ?? 600) / (linhas.length + 1);
		for (const texto of linhas) this.passos.push({apos: passo, ev: {tipo: 'ferramenta_progresso', chamada, texto}});
		this.passos.push({apos: passo, ev: {tipo: 'ferramenta_fim', chamada, ok: opcoes.ok ?? !opcoes.vetada, resumo: opcoes.resumo ?? 'ok', ...(opcoes.vetada && {vetada: opcoes.vetada})}});
		return this;
	}
	turnoInicio(apos = 0): this {
		return this.agente(apos, {tipo: 'turno_inicio', modelo: PADRAO});
	}
	turnoFim(apos = 100): this {
		return this.agente(apos, {tipo: 'turno_fim'});
	}
}

export const PADRAO: Modelo = {provedor: 'anthropic', id: 'claude-opus-5-5'};

export interface VideoDoRoteiro {
	titulo: string;
	/** Vídeo sem histórico: abre só para leitura. */
	legado?: boolean;
	/** `assinar` responde com este erro (o histórico não abre). */
	erroAoAbrir?: string;
	/** Há uma sessão do pi viva ao abrir. */
	sessao?: boolean;
	/** O que toca ao abrir é um turno de verdade, em tempo real (sem a pressa de `ritmoDaAbertura`). */
	abrirAoVivo?: boolean;
	/** O snapshot já traz o histórico inteiro (sem hora nem autor nos itens); o padrão é mandá-lo por evento. */
	historicoPorSnapshot?: boolean;
	/** Eventos do histórico, em ordem, com há quantos minutos aconteceram. */
	historico?: {haMin: number; evento: EventoParaAnexar}[];
	/** O que toca quando o vídeo abre (a conversa que já estava em andamento). */
	aoAbrir?: (ctx: ContextoDoRoteiro) => PassoDoRoteiro[];
	aoMensagem?: (texto: string, ctx: ContextoDoRoteiro) => PassoDoRoteiro[];
	aoAprovar?: (fase: Fase, ctx: ContextoDoRoteiro) => PassoDoRoteiro[];
	aoPedirMudanca?: (fase: Fase, texto: string, ctx: ContextoDoRoteiro) => PassoDoRoteiro[];
	/** O pi, ao nascer um vídeo por `video_novo`. */
	aoNascer?: (ctx: ContextoDoRoteiro) => PassoDoRoteiro[];
}

export interface Roteiro {
	videos: Record<string, VideoDoRoteiro>;
	/** A ordem da lista, do que o roteiro tem. */
	ordem: string[];
	/** Os arquivos que cada vídeo tem em disco (a ação `arquivos_listar`, o menu "@"), como caminhos relativos à raiz do template. */
	arquivos?: (slug: string) => string[];
	/** Como é um vídeo que nasce de `video_novo`: o slug que valeu e o pedido inteiro, com as escolhas do diálogo (marca, estilo, formato, narração). */
	novoVideo?: (slug: string, pedido: Extract<Acao, {tipo: 'video_novo'}>) => VideoDoRoteiro;
}

export type Agendador = (f: () => void, ms: number) => () => void;
const agendadorPadrao: Agendador = (f, ms) => {
	const id = setTimeout(f, ms);
	return () => clearTimeout(id);
};

export interface OpcoesDaPonte {
	agendar?: Agendador;
	relogio?: () => number;
	/** Multiplica todos os tempos (0 toca tudo de uma vez). */
	ritmo?: number;
	/** Multiplica só o tempo da conversa que já estava em andamento quando o vídeo abre (o app usa um valor pequeno para abrir logo). */
	ritmoDaAbertura?: number;
	/** Ações que a ponte recusa de propósito, com a frase do erro (a janela de verificação força a faixa de erro assim). */
	recusar?: Partial<Record<Acao['tipo'], string>>;
	/** As preferências ao abrir (o padrão do roteiro é um Estúdio já configurado, com o primeiro uso concluído). */
	configuracao?: Partial<ConfiguracoesDoEstudio>;
	provedores?: ProvedorDoPi[];
	chaves?: ChaveGuardada[];
	piEncontrado?: boolean;
	/** A pasta do template em uso ao abrir. */
	raiz?: string;
	/** Quem diz se uma pasta é o template. O padrão é o de verdade, no disco (`validarPastaDoTemplate`). */
	validarPasta?: (pasta: string) => ResultadoDaPasta;
	navegador?: NavegadorDeCaptura;
	sobre?: {nome: string; valor: string}[];
}

export interface PonteDeRoteiro extends Ponte {
	/** O histórico de um vídeo, para os testes. */
	historico(slug: string): readonly Evento[];
}

const HUMANO: Autor = {tipo: 'humano', nome: 'Dono'};

interface DoVideo {
	def: VideoDoRoteiro;
	eventos: Evento[];
	sessao: string;
	/** O modelo da sessão de agora: o das Configurações quando ela nasce, o do composer depois. */
	modelo?: Modelo;
	aberto: boolean;
	emTurno: boolean;
	fila: string[];
	timers: (() => void)[];
}

export function criarPonteDeRoteiro(roteiro: Roteiro, opcoes: OpcoesDaPonte = {}): PonteDeRoteiro {
	const agendar = opcoes.agendar ?? agendadorPadrao;
	const relogio = opcoes.relogio ?? Date.now;
	const ritmo = opcoes.ritmo ?? 1;
	const ritmoDaAbertura = opcoes.ritmoDaAbertura ?? 1;
	const ouvintes = new Set<(m: Mensagem) => void>();
	const videos = new Map<string, DoVideo>();
	const nascidos: string[] = [];
	let fechada = false;
	let config = normalizar({...CONFIGURACOES_PADRAO, primeiroUso: {concluido: true}, ...opcoes.configuracao});
	const provedores = opcoes.provedores ?? [{id: 'anthropic', login: 'oauth'}, {id: 'openai-codex', login: 'oauth'}];
	const chaves = opcoes.chaves ?? [
		{id: 'gemini', rotulo: 'Chave da Gemini API', onde: '~/.config/video-harness/gemini.key', existe: true},
		{id: 'pi', rotulo: 'Login do pi', onde: '~/.pi/agent/auth.json', existe: true},
	];
	let raiz = opcoes.raiz ?? '/home/dono/repos/video-template';
	const validarPasta = opcoes.validarPasta ?? validarPastaDoTemplate;
	const navegador = opcoes.navegador ?? {chrome: '/home/dono/repos/video-template/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell', perfil: '~/.local/share/estudio/navegador', perfilExiste: true};
	const sobre = opcoes.sobre ?? [{nome: 'pi', valor: '1.6.1'}, {nome: 'pi-acp', valor: '0.0.35'}, {nome: 'GPUIX', valor: '0.11.0'}, {nome: 'Remotion', valor: '4.0.539'}];
	let arquivoExiste = config.primeiroUso.concluido;
	const emitirConfig = () => emitir({tipo: 'config', config, provedores, chaves, piEncontrado: opcoes.piEncontrado ?? true, arquivo: '~/.config/video-harness/estudio.json', arquivoExiste, raiz, navegador, sobre});
	/** O modelo com que uma sessão nova nasce: o das Configurações (`padrao-do-pi` é o do pi, que aqui é o `PADRAO`). */
	const modeloDaConfig = (): Modelo => (config.modelo === MODELO_PADRAO_DO_PI ? PADRAO : {provedor: 'anthropic', id: config.modelo});

	const emitir = (m: Mensagem) => {
		for (const o of [...ouvintes]) o(m);
	};

	const sessaoDe = (slug: string) => `s-${slug}`;
	const autorAgente = (slug: string): Autor => ({tipo: 'agente', sessao: {id: sessaoDe(slug), modelo: PADRAO, origem: 'estudio'}});

	function carregar(slug: string): DoVideo | undefined {
		const existente = videos.get(slug);
		if (existente) return existente;
		const def = roteiro.videos[slug];
		if (!def) return undefined;
		const eventos: Evento[] = [];
		const agora = relogio();
		for (const [i, h] of (def.historico ?? []).entries()) {
			eventos.push({por: autorAgente(slug), ...h.evento, seq: i + 1, em: new Date(agora - h.haMin * 60_000).toISOString()} as Evento);
		}
		const v: DoVideo = {def, eventos, sessao: sessaoDe(slug), aberto: false, emTurno: false, fila: [], timers: []};
		videos.set(slug, v);
		return v;
	}

	const estadoDe = (slug: string, v: DoVideo): Estado => reduzir(v.eventos, slug);

	function resumo(slug: string): ResumoNaLista {
		const v = carregar(slug);
		if (!v || v.def.legado || v.eventos.length === 0) return {slug, titulo: slug, legado: true};
		const e = estadoDe(slug, v);
		return {slug, titulo: e.briefing.titulo, legado: false, fase: e.fase, esperando: pedidosPendentes(e).length > 0, gasto: e.custos.gasto};
	}

	const todos = () => [...nascidos, ...roteiro.ordem];
	const emitirLista = () => emitir({tipo: 'lista', videos: todos().map(resumo)});

	function contexto(slug: string, v: DoVideo): ContextoDoRoteiro {
		return {slug, sessao: v.sessao, estado: estadoDe(slug, v), eventos: v.eventos, agora: relogio()};
	}

	function anexar(slug: string, v: DoVideo, novo: EventoParaAnexar, humano = false): Evento {
		const ev = {por: humano ? HUMANO : autorAgente(slug), ...novo, seq: (v.eventos.at(-1)?.seq ?? 0) + 1, em: new Date(relogio()).toISOString()} as Evento;
		// `aplicar` é a validação: um evento impossível lança aqui, no roteiro, e não na tela.
		aplicar(estadoDe(slug, v), ev);
		v.eventos.push(ev);
		emitir({tipo: 'evento', slug, evento: ev});
		return ev;
	}

	/** Toca os passos, cada `apos` contado desde o passo anterior. Ao fim, libera o turno e manda a fila. */
	function tocar(slug: string, v: DoVideo, passos: PassoDoRoteiro[], fator = 1): void {
		if (fechada || passos.length === 0) return;
		v.emTurno = true;
		let t = 0;
		passos.forEach((p, i) => {
			t += p.apos * ritmo * fator;
			const ultimo = i === passos.length - 1;
			const cancelar = agendar(() => {
				if (fechada) return;
				if ('ev' in p) emitir({tipo: 'agente', slug, sessao: v.sessao, ev: p.ev.tipo === 'turno_inicio' && v.modelo ? {...p.ev, modelo: v.modelo} : p.ev});
				else if ('anexar' in p) {
					anexar(slug, v, p.anexar, p.humano);
					emitirLista();
				} else emitir({tipo: 'sessao', slug, sessao: v.sessao, modelo: p.sessao.modelo ?? PADRAO, viva: p.sessao.viva});
				if (ultimo) terminarTurno(slug, v);
			}, t);
			v.timers.push(cancelar);
		});
	}

	function terminarTurno(slug: string, v: DoVideo): void {
		v.emTurno = false;
		v.timers = [];
		const proxima = v.fila.shift();
		if (proxima !== undefined) responder(slug, v, proxima);
	}

	function responder(slug: string, v: DoVideo, texto: string): void {
		const ctx = contexto(slug, v);
		const passos = v.def.aoMensagem?.(texto, ctx) ?? respostaCurta(ctx);
		tocar(slug, v, passos);
	}

	const respostaCurta = (ctx: ContextoDoRoteiro): PassoDoRoteiro[] =>
		new Construtor(ctx)
			.turnoInicio()
			.texto(200, 'Entendi. Nesta fase eu só registro o pedido; quando houver o que fazer com ele, eu aviso aqui.')
			.turnoFim().passos;

	function cancelar(v: DoVideo): void {
		for (const c of v.timers) c();
		v.timers = [];
		v.emTurno = false;
		v.fila = [];
	}

	const dono = (sessao: string): [string, DoVideo] | undefined => {
		for (const [slug, v] of videos) if (v.sessao === sessao) return [slug, v];
		return undefined;
	};

	/** Como a ponte real: a meta que acaba deixa `meta_encerrada` no histórico (e só se havia meta). */
	function encerrarMeta(slug: string, v: DoVideo, sessao: string): void {
		if (!(sessao in estadoDe(slug, v).metas)) return;
		anexar(slug, v, {tipo: 'meta_encerrada', sessao, motivo: 'cancelada'}, true);
	}

	/** Os passos das sessões de papel que ainda não tocaram: não pertencem a nenhum turno da conversa, então `parar` não os corta. */
	const timersDePapel = new Set<() => void>();
	let contadorDePapel = 0;
	const FASES_DO_PAPEL: Record<string, readonly Fase[]> = {revisor: ['prova', 'completo']};

	/**
	 * Uma sessão de papel de mentira: nasce viva, trabalha uns segundos (duas ferramentas e a resposta) e termina, sem tocar na
	 * sessão do vídeo. Vale nas mesmas fases da ponte real (`harness/papeis/<papel>.md`).
	 */
	function tocarPapel(slug: string, v: DoVideo, papel: string, modelo?: Modelo): Resposta {
		const fases = FASES_DO_PAPEL[papel];
		if (!fases) return {ok: false, erro: `não há o papel "${papel}"`};
		const fase = estadoDe(slug, v).fase;
		if (!fases.includes(fase)) return {ok: false, erro: `O papel "${papel}" só roda nas fases ${fases.join(', ')}; o vídeo está em "${fase}".`};
		const id = `papel-${papel}-${slug}-${++contadorDePapel}`;
		const m = modelo ?? PADRAO;
		const agente = (ev: EventoAgente) => emitir({tipo: 'agente', slug, sessao: id, ev});
		const passos: (() => void)[] = [
			() => agente({tipo: 'turno_inicio', modelo: m, papel}),
			() => agente({tipo: 'ferramenta_inicio', chamada: `${papel}-1`, nome: 'folha', args: {alcance: 'prova'}}),
			() => agente({tipo: 'ferramenta_fim', chamada: `${papel}-1`, ok: true, resumo: ''}),
			() => agente({tipo: 'texto', delta: 'Vi a prova inteira contra o tratamento. Nada a registrar neste roteiro.'}),
			() => {
				agente({tipo: 'turno_fim'});
				emitir({tipo: 'sessao', slug, sessao: id, modelo: m, papel: papel as Papel, viva: false});
			},
		];
		emitir({tipo: 'sessao', slug, sessao: id, modelo: m, papel: papel as Papel, viva: true});
		passos.forEach((passo, i) => {
			const cancelar = agendar(() => {
				timersDePapel.delete(cancelar);
				if (!fechada) passo();
			}, (i + 1) * 500 * ritmo);
			timersDePapel.add(cancelar);
		});
		return {ok: true, sessao: id, slug};
	}

	/** Trocar a pasta do template: as sessões se vão e cada vídeo volta a abrir do zero, como numa ponte que reabriu. */
	function trocarRaiz(nova: string): void {
		for (const c of timersDePapel) c();
		timersDePapel.clear();
		for (const v of videos.values()) cancelar(v);
		videos.clear();
		nascidos.length = 0;
		raiz = nova;
	}

	async function enviar(acao: Acao): Promise<Resposta> {
		if (fechada) return {ok: false, erro: 'a ponte está fechada'};
		const recusa = opcoes.recusar?.[acao.tipo];
		if (recusa !== undefined) return {ok: false, erro: recusa};
		switch (acao.tipo) {
			case 'listar':
				emitirLista();
				return {ok: true};
			case 'assinar': {
				const v = carregar(acao.slug);
				if (!v) return {ok: false, erro: `não há vídeo ${acao.slug}`};
				if (v.def.erroAoAbrir) return {ok: false, erro: v.def.erroAoAbrir};
				if (v.def.legado) {
					emitir({tipo: 'snapshot', slug: acao.slug, estado: {legado: true, slug: acao.slug}});
					return {ok: true, slug: acao.slug};
				}
				// Como na reconexão do contrato: o snapshot do `seq` pedido e, depois, os eventos que vieram depois dele. Sem `desde`,
				// o snapshot é só o vídeo criado e todo o histórico chega por evento (com a hora de cada um).
				const desde = acao.desde ?? (v.def.historicoPorSnapshot ? v.eventos.length : 1);
				const dobrados = v.eventos.filter((e) => e.seq <= desde);
				emitir({tipo: 'snapshot', slug: acao.slug, estado: reduzir(dobrados, acao.slug), historico: dobrados});
				for (const e of v.eventos.filter((x) => x.seq > desde)) emitir({tipo: 'evento', slug: acao.slug, evento: e});
				if (v.def.sessao) {
					v.modelo ??= PADRAO;
					emitir({tipo: 'sessao', slug: acao.slug, sessao: v.sessao, modelo: v.modelo, viva: true});
				}
				if (!v.aberto) {
					v.aberto = true;
					const passos = v.def.aoAbrir?.(contexto(acao.slug, v)) ?? [];
					tocar(acao.slug, v, passos, v.def.abrirAoVivo ? 1 : ritmoDaAbertura);
				}
				return {ok: true, slug: acao.slug, sessao: v.def.sessao ? v.sessao : undefined};
			}
			case 'video_novo': {
				const slug =
					acao.slug ??
					acao.titulo
						.toLowerCase()
						.normalize('NFD')
						.replace(/[̀-ͯ]/g, '')
						.replace(/[^a-z0-9]+/g, '-')
						.replace(/^-|-$/g, '');
				if (!slug) return {ok: false, erro: 'o título não gera um nome de pasta: use letras ou números'};
				if (todos().includes(slug)) return {ok: false, erro: `src/videos/${slug} já existe. Escolha outro slug ou abra o existente.`};
				const def = roteiro.novoVideo?.(slug, acao);
				if (!def) return {ok: false, erro: 'este roteiro não cria vídeos novos'};
				roteiro.videos[slug] = def;
				nascidos.unshift(slug);
				const v = carregar(slug)!;
				v.aberto = true;
				emitirLista();
				emitir({tipo: 'snapshot', slug, estado: estadoDe(slug, v), historico: v.eventos});
				v.modelo = acao.modelo ?? modeloDaConfig();
				emitir({tipo: 'sessao', slug, sessao: v.sessao, modelo: v.modelo, viva: true});
				emitir({tipo: 'agente', slug, sessao: v.sessao, ev: {tipo: 'usuario', texto: acao.pedido, quando: 'agora'}});
				tocar(slug, v, def.aoNascer?.(contexto(slug, v)) ?? []);
				return {ok: true, slug, sessao: v.sessao};
			}
			case 'sessao_nova': {
				const v = carregar(acao.slug);
				if (!v) return {ok: false, erro: `não há vídeo ${acao.slug}`};
				// Um papel roda ao lado da conversa, como na ponte real: a sessão do pi e o turno dela ficam como estão.
				if (acao.papel) return tocarPapel(acao.slug, v, acao.papel, acao.modelo);
				cancelar(v);
				v.sessao = `${sessaoDe(acao.slug)}-${v.eventos.length}`;
				v.modelo = acao.modelo ?? modeloDaConfig();
				emitir({tipo: 'sessao', slug: acao.slug, sessao: v.sessao, modelo: v.modelo, viva: true});
				return {ok: true, sessao: v.sessao, slug: acao.slug};
			}
			case 'trocar_modelo': {
				const par = dono(acao.sessao);
				if (!par) return {ok: false, erro: `não há sessão ${acao.sessao}`};
				par[1].modelo = acao.modelo;
				emitir({tipo: 'sessao', slug: par[0], sessao: acao.sessao, modelo: acao.modelo, viva: true});
				return {ok: true, sessao: acao.sessao};
			}
			case 'mensagem': {
				const par = dono(acao.sessao);
				if (!par) return {ok: false, erro: `não há sessão ${acao.sessao}`};
				const [slug, v] = par;
				if (acao.eco !== false) emitir({tipo: 'agente', slug, sessao: v.sessao, ev: {tipo: 'usuario', texto: acao.texto, quando: acao.quando}});
				if (v.emTurno && acao.quando === 'depois') v.fila.push(acao.texto);
				else {
					if (v.emTurno) cancelar(v);
					responder(slug, v, acao.texto);
				}
				return {ok: true, sessao: acao.sessao};
			}
			case 'aprovar': {
				const par = [...videos].find(([, v]) => v.eventos.some((e) => e.seq === acao.pedido && e.tipo === 'portao_pedido'));
				if (!par) return {ok: false, erro: `não há pedido ${acao.pedido}`};
				const [slug, v] = par;
				const pendente = pedidosPendentes(estadoDe(slug, v)).find((p) => p.pedido === acao.pedido);
				if (!pendente) return {ok: false, erro: `o pedido ${acao.pedido} não está pendente`};
				anexar(slug, v, {tipo: 'portao_aprovado', pedido: acao.pedido}, true);
				emitirLista();
				cancelar(v);
				tocar(slug, v, v.def.aoAprovar?.(pendente.fase, contexto(slug, v)) ?? []);
				return {ok: true, slug};
			}
			case 'pedir_mudanca': {
				const par = [...videos].find(([, v]) => v.eventos.some((e) => e.seq === acao.pedido && e.tipo === 'portao_pedido'));
				if (!par) return {ok: false, erro: `não há pedido ${acao.pedido}`};
				const [slug, v] = par;
				const pendente = pedidosPendentes(estadoDe(slug, v)).find((p) => p.pedido === acao.pedido);
				if (!pendente) return {ok: false, erro: `o pedido ${acao.pedido} não está pendente`};
				anexar(slug, v, {tipo: 'mudanca_pedida', pedido: acao.pedido, texto: acao.texto}, true);
				emitirLista();
				cancelar(v);
				tocar(slug, v, v.def.aoPedirMudanca?.(pendente.fase, acao.texto, contexto(slug, v)) ?? []);
				return {ok: true, slug};
			}
			case 'comentar': {
				const {slug} = acao;
				const v = videos.get(slug);
				if (!v?.eventos.some((e) => e.tipo === 'item_publicado' && e.item === acao.item)) return {ok: false, erro: `o vídeo ${slug} não tem o item ${acao.item}`};
				const ev = anexar(slug, v, {tipo: 'comentario', item: acao.item, texto: acao.texto, ...(acao.alvo && {alvo: acao.alvo}), ...(acao.respondeA !== undefined && {respondeA: acao.respondeA})}, true);
				const cancelarEntrega = agendar(() => {
					if (!fechada) anexar(slug, v, {tipo: 'comentario_entregue', comentario: ev.seq, sessao: v.sessao});
				}, 500 * ritmo);
				v.timers.push(cancelarEntrega);
				return {ok: true, slug};
			}
			case 'meta': {
				const par = dono(acao.sessao);
				if (!par) return {ok: false, erro: `não há sessão ${acao.sessao}`};
				anexar(par[0], par[1], {tipo: 'meta_definida', sessao: acao.sessao, condicao: acao.condicao}, true);
				return {ok: true};
			}
			case 'meta_cancelar': {
				const par = dono(acao.sessao);
				if (!par) return {ok: false, erro: `não há sessão ${acao.sessao}`};
				encerrarMeta(par[0], par[1], acao.sessao);
				return {ok: true};
			}
			case 'parar': {
				const par = dono(acao.sessao);
				if (!par) return {ok: false, erro: `não há sessão ${acao.sessao}`};
				cancelar(par[1]);
				encerrarMeta(par[0], par[1], acao.sessao);
				return {ok: true};
			}
			case 'desfazer_veto':
			case 'veto_manter':
				return {ok: true};
			case 'arquivos_listar': {
				if (!carregar(acao.slug)) return {ok: false, erro: `não há vídeo ${acao.slug}`};
				return {ok: true, slug: acao.slug, arquivos: roteiro.arquivos?.(acao.slug) ?? []};
			}
			case 'config_ler':
				emitirConfig();
				return {ok: true};
			case 'config_gravar': {
				let parcial = acao.config;
				let nova: string | undefined;
				if (parcial.pastaDoTemplate !== undefined) {
					const pasta = validarPasta(parcial.pastaDoTemplate);
					if (!pasta.ok) return {ok: false, erro: pasta.erro};
					parcial = {...parcial, pastaDoTemplate: pasta.raiz};
					if (pasta.raiz !== raiz) nova = pasta.raiz;
				}
				config = normalizar({...config, ...parcial, primeiroUso: {...config.primeiroUso, ...parcial.primeiroUso}});
				arquivoExiste = true;
				if (nova) trocarRaiz(nova);
				emitirConfig();
				if (nova) emitirLista();
				return {ok: true};
			}
			case 'pasta_validar': {
				const pasta = validarPasta(acao.pasta);
				return pasta.ok ? {ok: true} : {ok: false, erro: pasta.erro};
			}
		}
	}

	return {
		enviar,
		assinar(ouvinte) {
			ouvintes.add(ouvinte);
			return () => void ouvintes.delete(ouvinte);
		},
		async fechar() {
			fechada = true;
			for (const c of timersDePapel) c();
			timersDePapel.clear();
			for (const v of videos.values()) cancelar(v);
			ouvintes.clear();
		},
		historico: (slug) => videos.get(slug)?.eventos ?? [],
	};
}
