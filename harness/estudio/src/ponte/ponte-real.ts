/**
 * A ponte real do Estúdio: liga as telas ao core (histórico, regras, auditoria) e ao pi (pelo pi-acp, um processo por sessão).
 * Tudo roda no mesmo processo Bun. Contrato: `contrato.ts`; desenho: docs/harness/desenho.md ("Contrato Estúdio ↔ core").
 *
 * O que a ponte decide, e não o agente:
 * - aprovar, pedir mudança e comentar gravam direto no core, como humano; depois a ponte manda uma mensagem à sessão
 *   (os comandos de extensão do pi, `/aprovar` e companhia, nunca fecham o turno pelo ACP);
 * - a auditoria roda no fim de cada turno (snapshot antes, `mudancasEntre` + `auditar` depois) e só avisa; desfazer é uma ação
 *   que a tela pede depois de perguntar ao humano;
 * - o pi nasce sem a chave da Gemini API no ambiente;
 * - uma meta manda "segue" no fim do turno, mas nunca atravessa um portão; ao acabar (cancelada, cumprida, desistida) grava `meta_encerrada`;
 * - as sessões novas nascem com o modelo e o raciocínio de `estudio.json`; trocar a pasta do template fecha as sessões vivas e reabre
 *   tudo (vigias, adaptador, Chrome dos quadros) na raiz nova.
 */
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {
	aprovar,
	carregar,
	ehLegado,
	executorReal,
	hasherDoDisco,
	diretorioDaChave,
	humano,
	ler,
	listarVideos,
	pedidosPendentes,
	novo,
	registrar,
	registrarVeto,
	statusDoGit,
	temHistorico,
	verificar,
	type Autor,
	type Estado,
	type Evento,
	type Executor,
	type LeitorDeStatus,
	type Modelo,
	type MotivoDaMeta,
	type Papel,
} from '../../../core';
import {carregarPapeis, papelPorNome} from '../../../core/papeis';
import type {ProvedorDeQuadros} from '../../../dom/ponto';
import {criarProvedor} from '../../../dom/provedor';
import {
	arquivoDasConfiguracoes,
	chavesGuardadas,
	configuracoesExistem,
	gravarConfiguracoes,
	lerConfiguracoes,
	navegadorDeCaptura,
	pastaDoPi,
	piEncontrado,
	provedoresDoPi,
	sobreDoEstudio,
	validarPastaDoTemplate,
	versaoDoPi,
} from './configuracao';
import {MODELO_DO_PAPEL, MODELO_PADRAO_DO_PI, type Acao, type ConfiguracoesDoEstudio, type EventoAgente, type Mensagem, type Ponte, type Resposta, type ResumoNaLista} from './contrato';
import {arquivosDoVideo} from './arquivos-do-video';
import {executorDoPi} from './executor-do-pi';
import {Fila} from './fila';
import {condicaoVale, decidirMeta, type Meta} from './meta';
import {Normalizador, type AtualizacaoAcp} from './normalizar';
import {exporNavegadorDoEstudio, type NavegadorExposto} from './servidor-do-navegador';
import {adaptadorReal, ambienteDoPi, type CriarAdaptador, type ProcessoAcp} from './sessao-acp';
import {executarSessaoDePapel} from './sessao-de-papel';
import {esquecerDesfazer, guardarDesfazer, lerDesfazer, mudouDesdeOTurno, vetosDesfaziveis} from './desfazer-guardado';
import {abrirTurno, fecharTurno, restaurar, type TurnoAberto} from './turno-auditado';
import {criarVigia, type Vigia} from './vigia';

/** O modelo de uma sessão quando `estudio.json` não diz outro (decisão de 26/11/2026). */
export const MODELO_PADRAO: Modelo = {provedor: 'anthropic', id: 'claude-opus-5-5'};


export type OpcoesDaPonte = {
	/** A raiz do repositório quando `estudio.json` não guarda uma pasta do template (ou a guardada não vale mais). */
	raiz: string;
	/** Roda `bun run novo` (e, sem `executarPapel`, o pi dos papéis). O padrão é o `executorReal` do core. */
	executar?: Executor;
	/** O adaptador do pi. O padrão é o pi-acp deste pacote, com a extensão `harness/pi/index.ts`. */
	criarAdaptador?: CriarAdaptador;
	/** Manda sobre o modelo de `estudio.json` (testes, e quem embute a ponte). Sem ele, as sessões novas nascem com o modelo gravado. */
	modeloPadrao?: Modelo;
	/** O ambiente do Estúdio. O do pi nasce dele, sem a chave da Gemini API. */
	env?: Record<string, string | undefined>;
	/** Variáveis a mais para o pi-acp padrão (o diretório de agente do pi, nos testes). */
	extrasDoPi?: Record<string, string>;
	pastaDasSessoes?: string;
	/** Como o disco é lido pela auditoria. O padrão é o `git status`. */
	status?: LeitorDeStatus;
	/** Quem aprova. O padrão é o usuário do sistema. */
	humano?: Autor;
	intervaloDaVigiaMs?: number;
	/** Como o navegador da aba Produto chega ao pi (`HARNESS_NAVEGADOR`). O padrão sobe o servidor local na primeira sessão. */
	expor?: () => Promise<NavegadorExposto>;
	/** Onde ficam `estudio.json` e `gemini.key` (o padrão é `~/.config/video-harness`) e o diretório de agente do pi (o padrão é `~/.pi/agent`). */
	pastas?: {configuracao?: string; pi?: string};
	/**
	 * Quem diz qual JSX desenhou o ponto de um comentário (`elemento_no_ponto`). O padrão é o Chrome do Remotion quando a raiz é um projeto
	 * do Remotion (tem `remotion.config.ts`); `false` desliga. Passa dos 2 s, o comentário é gravado sem o elemento.
	 */
	quadros?: ProvedorDeQuadros | false;
	/** Quanto esperar o elemento antes de gravar o comentário sem ele. */
	esperaDoElementoMs?: number;
};

/**
 * O que a meta manda no fim do turno. Não pode parecer a pessoa: um "segue" seco foi lido como "sim" a uma pergunta aberta, e o agente
 * trocou um plano aprovado sozinho. Esta mensagem diz que é automática e que não responde nada.
 */
export const SEGUE_DA_META =
	'[Meta automática do Estúdio, não é a pessoa] Siga com o que já está aprovado. Esta mensagem não responde a nenhuma pergunta sua: ' +
	'o que você perguntou continua sem resposta. Se só a pessoa pode decidir (trocar um plano aprovado, escolher uma alternativa), ' +
	'não decida sozinho: registre a pergunta e termine o turno.';

/** O comentário não espera o Chrome: sem resposta nesse tempo ele é gravado sem o elemento, e a sessão aberta fica pronta para o próximo. */
const ESPERA_DO_ELEMENTO_MS = 2000;

type Turno = {
	auditoria?: TurnoAberto;
	seqInicial: number;
	chamadas: Map<string, string>;
	produziu: boolean;
	retentou: boolean;
};

type Viva = {
	id: string;
	slug: string;
	modelo: Modelo;
	proc: ProcessoAcp;
	normalizador: Normalizador;
	fila: Fila;
	ocupada: boolean;
	fechada: boolean;
	meta?: Meta;
	turno?: Turno;
	/** A pasta do template mudou: nada mais desta sessão chega às telas. */
	descartada?: boolean;
};

type DePapel = {id: string; slug: string; papel: string; modelo: Modelo; controle: AbortController};

const mensagemDe = (erro: unknown): string => (erro instanceof Error ? erro.message : String(erro));

/** `Validação do cartão` vira `validacao-do-cartao`: o slug da pasta do vídeo. */
export function slugificar(titulo: string): string {
	const s = titulo
		.normalize('NFKD')
		.replace(/[̀-ͯ]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 40)
		.replace(/-+$/, '');
	return s || 'video';
}

const modeloDeTexto = (texto: string): Modelo => {
	const i = texto.indexOf('/');
	return i < 0 ? {provedor: 'desconhecido', id: texto} : {provedor: texto.slice(0, i), id: texto.slice(i + 1)};
};

/** O modelo gravado nas Configurações: `claude-opus-5-5` é da Anthropic; `provedor/id` diz o provedor (quem pôs à mão no `estudio.json`). */
const modeloGravado = (texto: string): Modelo => (texto.includes('/') ? modeloDeTexto(texto) : {provedor: MODELO_PADRAO.provedor, id: texto});

export function criarPonteReal(opcoes: OpcoesDaPonte): Ponte {
	return new PonteReal(opcoes);
}

class PonteReal implements Ponte {
	private raiz: string;
	private readonly executarNovo: Executor;
	private readonly executarPapel: Executor;
	private criar: CriarAdaptador;
	private readonly opcoes: OpcoesDaPonte;
	private readonly modeloPadrao?: Modelo;
	private readonly env: Record<string, string | undefined>;
	private readonly status: LeitorDeStatus;
	private readonly autorHumano: Autor;
	private readonly intervaloMs: number | undefined;
	private readonly expor: () => Promise<NavegadorExposto>;
	private navegadorExposto?: Promise<NavegadorExposto>;
	private readonly pastaDasChaves: string;
	private readonly pastaDoPi: string;
	private readonly arquivoDaConfig: string;
	private quadros: ProvedorDeQuadros | null;
	private readonly esperaDoElementoMs: number;
	/** A versão do pi, que se descobre uma vez e depois da primeira `config`: o texto `procurando` até lá. */
	private versaoDoPi?: string | 'procurando';

	private readonly ouvintes = new Set<(m: Mensagem) => void>();
	/** Os vídeos assinados, do mais antigo ao mais recente (a ordem decide a que vídeo um item solto pertence). */
	private readonly vigias = new Map<string, Vigia>();
	private readonly sessoes = new Map<string, Viva>();
	private readonly papeis = new Map<string, DePapel>();
	/** As aprovações que a ponte gravou: a auditoria do turno não as trata como suspeitas. */
	private readonly aprovadasAqui = new Set<string>();
	private contadorDePapel = 0;
	private fechado = false;

	constructor(o: OpcoesDaPonte) {
		this.opcoes = o;
		this.raiz = o.raiz;
		this.executarNovo = o.executar ?? executorReal;
		this.executarPapel = o.executar ?? executorDoPi;
		this.env = o.env ?? process.env;
		this.status = o.status ?? statusDoGit;
		this.autorHumano = o.humano ?? humano();
		this.intervaloMs = o.intervaloDaVigiaMs;
		this.expor = o.expor ?? (() => exporNavegadorDoEstudio());
		this.pastaDasChaves = o.pastas?.configuracao ?? diretorioDaChave();
		this.pastaDoPi = o.pastas?.pi ?? pastaDoPi(this.env);
		this.arquivoDaConfig = arquivoDasConfiguracoes(this.pastaDasChaves);
		this.modeloPadrao = o.modeloPadrao;
		this.esperaDoElementoMs = o.esperaDoElementoMs ?? ESPERA_DO_ELEMENTO_MS;
		// A pasta do template que o dono escolheu vale se ainda for um template; senão, a da opção (e a tela mostra qual está em uso).
		const gravada = lerConfiguracoes(this.arquivoDaConfig).pastaDoTemplate;
		const pasta = gravada ? validarPastaDoTemplate(gravada) : undefined;
		if (pasta?.ok) this.raiz = pasta.raiz;
		this.quadros = this.quadrosPara(this.raiz);
		this.criar = this.adaptadorPara(this.raiz);
	}

	private quadrosPara(raiz: string): ProvedorDeQuadros | null {
		const o = this.opcoes;
		if (o.quadros === false) return null;
		return o.quadros ?? (existsSync(join(raiz, 'remotion.config.ts')) ? criarProvedor({raiz, executar: this.executarNovo}) : null);
	}

	private adaptadorPara(raiz: string): CriarAdaptador {
		const o = this.opcoes;
		return o.criarAdaptador ?? adaptadorReal({extensao: join(raiz, 'harness', 'pi', 'index.ts'), extras: o.extrasDoPi, pastaDasSessoes: o.pastaDasSessoes});
	}

	assinar(ouvinte: (m: Mensagem) => void): () => void {
		this.ouvintes.add(ouvinte);
		return () => void this.ouvintes.delete(ouvinte);
	}

	async enviar(acao: Acao): Promise<Resposta> {
		if (this.fechado) return {ok: false, erro: 'A ponte já foi fechada.'};
		try {
			return await this.tratar(acao);
		} catch (erro) {
			return {ok: false, erro: mensagemDe(erro)};
		}
	}

	async fechar(): Promise<void> {
		if (this.fechado) return;
		this.fechado = true;
		for (const v of this.vigias.values()) v.parar();
		this.vigias.clear();
		void this.quadros?.fechar().catch(() => {});
		for (const p of this.papeis.values()) p.controle.abort();
		const fechando = [...this.sessoes.values()].map((s) => {
			s.fechada = true;
			s.fila.limpar();
			return s.proc.fechar().catch(() => {});
		});
		this.sessoes.clear();
		await Promise.all(fechando);
		this.ouvintes.clear();
		await (await this.navegadorExposto?.catch(() => undefined))?.parar();
	}

	// As ações

	private async tratar(a: Acao): Promise<Resposta> {
		switch (a.tipo) {
			case 'listar':
				this.emitir({tipo: 'lista', videos: this.lista()});
				return {ok: true};
			case 'assinar':
				return this.assinarVideo(a.slug, a.desde);
			case 'video_novo':
				return this.videoNovo(a);
			case 'sessao_nova':
				return a.papel ? this.sessaoDePapel(a.slug, a.papel, a.modelo) : this.sessaoNova(a.slug, a.modelo);
			case 'trocar_modelo':
				return this.trocarModelo(a.sessao, a.modelo);
			case 'mensagem':
				return this.mensagem(a.sessao, a.texto, a.quando, a.eco);
			case 'comentar':
				return this.comentar(a);
			case 'aprovar':
				return this.aprovarPortao(a.slug, a.pedido);
			case 'pedir_mudanca':
				return this.pedirMudanca(a.slug, a.pedido, a.texto);
			case 'meta':
				return this.definirMeta(a.sessao, a.condicao);
			case 'parar':
				return this.parar(a.sessao);
			case 'desfazer_veto':
				return this.desfazerVeto(a.slug, a.veto);
			case 'veto_manter':
				esquecerDesfazer(this.pastaDasChaves, this.raiz, a.slug, a.veto);
				return {ok: true, slug: a.slug};
			case 'config_ler':
				this.emitirConfig(lerConfiguracoes(this.arquivoDaConfig));
				return {ok: true};
			case 'pasta_validar': {
				const pasta = validarPastaDoTemplate(a.pasta);
				return pasta.ok ? {ok: true} : {ok: false, erro: pasta.erro};
			}
			case 'config_gravar':
				return this.gravarConfig(a.config);
			case 'meta_cancelar':
				return this.cancelarMeta(a.sessao);
			case 'arquivos_listar': {
				const arquivos = arquivosDoVideo(this.raiz, a.slug);
				return arquivos ? {ok: true, slug: a.slug, arquivos} : {ok: false, erro: `Não há o vídeo ${a.slug} em src/videos/.`};
			}
		}
	}

	/** As preferências com o que o pi tem de login e onde as chaves estão guardadas: nomes e caminhos, nunca o conteúdo. */
	private emitirConfig(config: ConfiguracoesDoEstudio): void {
		if (this.versaoDoPi === undefined) {
			this.versaoDoPi = 'procurando';
			void versaoDoPi(this.env).then((v) => {
				this.versaoDoPi = v;
				if (!this.fechado) this.emitirConfig(lerConfiguracoes(this.arquivoDaConfig));
			});
		}
		this.emitir({
			tipo: 'config',
			config,
			provedores: provedoresDoPi(this.pastaDoPi),
			chaves: chavesGuardadas(this.pastaDasChaves, this.pastaDoPi),
			piEncontrado: piEncontrado(this.pastaDoPi, this.env),
			arquivo: this.arquivoDaConfig,
			arquivoExiste: configuracoesExistem(this.arquivoDaConfig),
			raiz: this.raiz,
			navegador: navegadorDeCaptura(this.env),
			sobre: sobreDoEstudio(this.raiz, this.versaoDoPi),
		});
	}

	/**
	 * Grava as preferências. A pasta do template é a única que pode ser recusada: se não for um template, nada é gravado e o erro volta para o
	 * campo. Se for outra pasta, as sessões vivas se fecham e a ponte reabre na raiz nova, e só então a `config` (com a `raiz` nova) e a lista.
	 */
	private async gravarConfig(parcial: Partial<ConfiguracoesDoEstudio>): Promise<Resposta> {
		let nova: string | undefined;
		if (parcial.pastaDoTemplate !== undefined) {
			const pasta = validarPastaDoTemplate(parcial.pastaDoTemplate);
			if (!pasta.ok) return {ok: false, erro: pasta.erro};
			parcial = {...parcial, pastaDoTemplate: pasta.raiz};
			if (pasta.raiz !== this.raiz) nova = pasta.raiz;
		}
		const gravada = gravarConfiguracoes(this.arquivoDaConfig, parcial);
		if (nova) await this.trocarRaiz(nova);
		this.emitirConfig(gravada);
		if (nova) this.emitir({tipo: 'lista', videos: this.lista()});
		return {ok: true};
	}

	/** Fecha tudo o que era da raiz antiga (sessões, papéis, vigias, o Chrome dos quadros) e passa a usar a nova. */
	private async trocarRaiz(raiz: string): Promise<void> {
		for (const p of this.papeis.values()) p.controle.abort();
		this.papeis.clear();
		const fechando = [...this.sessoes.values()].map((s) => {
			s.descartada = true;
			s.fechada = true;
			s.meta = undefined;
			s.fila.limpar();
			return s.proc.fechar().catch(() => {});
		});
		this.sessoes.clear();
		for (const v of this.vigias.values()) v.parar();
		this.vigias.clear();
		void this.quadros?.fechar().catch(() => {});
		await Promise.all(fechando);
		this.aprovadasAqui.clear();
		this.raiz = raiz;
		this.quadros = this.quadrosPara(raiz);
		this.criar = this.adaptadorPara(raiz);
	}

	private lista(): ResumoNaLista[] {
		return listarVideos(this.raiz).map((v): ResumoNaLista =>
			v.legado
				? {slug: v.slug, titulo: v.slug, legado: true}
				: 'ilegivel' in v
					? {slug: v.slug, titulo: v.slug, legado: false, ilegivel: true, erro: v.erro}
					: {slug: v.slug, titulo: v.titulo, legado: false, fase: v.fase, esperando: v.esperando, gasto: v.gasto},
		);
	}

	/** Snapshot e depois os eventos novos. Com `desde`, quem reconecta já tem o estado: só os eventos depois dele. */
	private assinarVideo(slug: string, desde?: number): Resposta {
		const estado = carregar(slug, this.raiz);
		if (ehLegado(estado)) {
			this.emitir({tipo: 'snapshot', slug, estado: {legado: true, slug}});
			return {ok: true, slug};
		}
		this.vigias.get(slug)?.verificarAgora();
		const eventos = ler(slug, this.raiz);
		const ultimo = eventos.at(-1)?.seq ?? 0;
		if (desde !== undefined && desde >= 1 && desde <= ultimo) {
			for (const ev of eventos) if (ev.seq > desde) this.emitir({tipo: 'evento', slug, evento: ev});
		} else {
			this.emitir({tipo: 'snapshot', slug, estado: verificar(carregar(slug, this.raiz) as Estado, hasherDoDisco(this.raiz)), historico: eventos, desfaziveis: vetosDesfaziveis(this.pastaDasChaves, this.raiz, slug)});
		}
		this.vigiar(slug, ultimo, true);
		for (const s of this.sessoes.values()) if (s.slug === slug) this.anunciar(s);
		for (const p of this.papeis.values()) if (p.slug === slug) this.emitir({tipo: 'sessao', slug, sessao: p.id, modelo: p.modelo, papel: p.papel, viva: true});
		return {ok: true, slug};
	}

	private async videoNovo(a: Extract<Acao, {tipo: 'video_novo'}>): Promise<Resposta> {
		const {pedido, titulo, modelo, marca, estilo, vertical, narracao} = a;
		const existe = (s: string) => existsSync(join(this.raiz, 'src', 'videos', s));
		let slug: string;
		if (a.slug !== undefined) {
			// O slug que a pessoa escolheu (ou editou) vale como veio: se já existe, ela decide outro, a ponte não renomeia por baixo.
			if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.slug)) throw new Error(`O slug "${a.slug}" não serve de nome de pasta: use letras minúsculas, números e hífens.`);
			if (existe(a.slug)) throw new Error(`src/videos/${a.slug} já existe. Escolha outro slug ou abra o existente.`);
			slug = a.slug;
		} else {
			const base = slugificar(titulo);
			slug = base;
			for (let n = 2; existe(slug); n++) slug = `${base}-${n}`;
		}
		await novo({raiz: this.raiz, executar: this.executarNovo}, {slug, titulo, ...(marca && {marca}), ...(estilo && {estilo}), ...(vertical && {vertical}), ...(narracao === false && {narracao})});
		if (!temHistorico(slug, this.raiz)) throw new Error(`bun run novo terminou, mas src/videos/${slug}/historico.jsonl não existe.`);
		registrar(slug, {tipo: 'briefing_atualizado', por: this.autorHumano, campos: {pedido}}, {raiz: this.raiz});
		this.vigias.get(slug)?.verificarAgora();
		this.emitir({tipo: 'lista', videos: this.lista()});
		let s: Viva;
		try {
			s = await this.abrirSessao(slug, modelo);
		} catch (erro) {
			throw new Error(`O vídeo ${slug} foi criado, mas a sessão do pi não abriu: ${mensagemDe(erro)}`);
		}
		this.agente(s, {tipo: 'usuario', texto: pedido, quando: 'agora'});
		this.iniciarTurno(s, pedido);
		return {ok: true, sessao: s.id, slug};
	}

	private async sessaoNova(slug: string, modelo?: Modelo): Promise<Resposta> {
		this.exigirEscrita(slug);
		const existente = [...this.sessoes.values()].find((s) => s.slug === slug);
		if (existente) throw new Error(`O vídeo ${slug} já tem uma sessão viva (${existente.id}); só uma sessão por vez escreve num vídeo.`);
		const s = await this.abrirSessao(slug, modelo);
		return {ok: true, sessao: s.id, slug};
	}

	private async sessaoDePapel(slug: string, papel: Papel, modelo?: Modelo): Promise<Resposta> {
		this.exigirEscrita(slug);
		const def = papelPorNome(carregarPapeis(this.raiz), papel);
		const doRevisor = lerConfiguracoes(this.arquivoDaConfig).modeloDoRevisor;
		const m = modelo ?? (papel === 'revisor' && doRevisor !== MODELO_DO_PAPEL ? modeloGravado(doRevisor) : modeloDeTexto(def.modelo));
		const p: DePapel = {id: `papel-${papel}-${slug}-${++this.contadorDePapel}`, slug, papel, modelo: m, controle: new AbortController()};
		this.papeis.set(p.id, p);
		this.garantirVigia(slug);
		this.emitir({tipo: 'sessao', slug, sessao: p.id, modelo: m, papel, viva: true});
		void executarSessaoDePapel({
			papel,
			slug,
			modelo: m,
			deps: {raiz: this.raiz, executar: this.executarPapel, sinal: p.controle.signal},
			emitir: (ev) => this.emitir({tipo: 'agente', slug, sessao: p.id, ev}),
		}).finally(() => {
			if (this.papeis.get(p.id) !== p) return; // a pasta do template mudou: este papel não é mais de ninguém
			this.vigias.get(slug)?.verificarAgora();
			this.papeis.delete(p.id);
			this.emitir({tipo: 'sessao', slug, sessao: p.id, modelo: m, papel, viva: false});
		});
		return {ok: true, sessao: p.id, slug};
	}

	private async trocarModelo(id: string, modelo: Modelo): Promise<Resposta> {
		const s = this.viva(id);
		if (s.ocupada) throw new Error('A sessão está no meio de um turno: espere ele acabar (ou pare) para trocar o modelo.');
		await s.proc.trocarModelo(modelo);
		s.modelo = modelo;
		this.anunciar(s);
		return {ok: true, sessao: id, slug: s.slug};
	}

	/**
	 * `depois` espera o turno atual acabar. `agora`, com um turno em curso, o corta (`session/cancel`) e a mensagem sai em
	 * seguida: o pi-acp só enfileira, não tem como interromper e falar por cima.
	 */
	private async mensagem(id: string, texto: string, quando: 'agora' | 'depois', eco = true): Promise<Resposta> {
		const s = this.viva(id);
		if (eco) this.agente(s, {tipo: 'usuario', texto, quando});
		if (!s.ocupada) this.iniciarTurno(s, texto);
		else if (quando === 'depois') s.fila.depois(texto);
		else {
			s.fila.agora(texto);
			await s.proc.cancelar();
		}
		return {ok: true, sessao: id, slug: s.slug};
	}

	private async comentar({slug, item, texto, alvo, respondeA}: Extract<Acao, {tipo: 'comentar'}>): Promise<Resposta> {
		this.exigirEscrita(slug);
		if (!(item in (carregar(slug, this.raiz) as Estado).itens)) throw new Error(`O vídeo ${slug} não tem o item "${item}".`);
		const alvoCompleto = await this.comElemento(slug, item, alvo);
		const evento = registrar(slug, {tipo: 'comentario', por: this.autorHumano, item, texto, ...(alvoCompleto && {alvo: alvoCompleto}), ...(respondeA !== undefined && {respondeA})}, {raiz: this.raiz});
		this.vigias.get(slug)?.verificarAgora();
		// Quem publicou o item recebe na hora, se estiver viva; senão lê no próximo video_estado (`pendentesDa`). A mensagem não
		// leva o texto: video_estado entrega e marca `comentario_entregue`, e assim o comentário não aparece duas vezes.
		const dono = (carregar(slug, this.raiz) as Estado).itens[item]?.sessao;
		this.avisar(slug, dono, `Comentário novo (#${evento.seq}) em ${item}. Chame video_estado para ler e responda com comentario_resolver.`, false);
		return {ok: true, slug};
	}

	/**
	 * Põe no alvo o JSX que desenhou o ponto (`elemento_no_ponto`), para o comentário chegar como "Video.tsx:142, `<CardValidacao>`, quadro 126".
	 * Só vale para um quadro do vídeo (item `prova` ou `render`). Se o Chrome não responde em `esperaDoElementoMs` (a primeira vez de um código novo
	 * gera o pacote, ~15 s) ou falha, grava sem o elemento; o que ele terminar fica de sessão aberta para o próximo comentário.
	 */
	private async comElemento(slug: string, item: string, alvo: Extract<Acao, {tipo: 'comentar'}>['alvo']): Promise<Extract<Acao, {tipo: 'comentar'}>['alvo']> {
		if (!alvo || alvo.elemento || !this.quadros) return alvo;
		const tipo = (carregar(slug, this.raiz) as Estado).itens[item]?.tipoItem;
		if (tipo !== 'prova' && tipo !== 'render') return alvo;
		const achar = this.quadros.elementoNoPonto(slug, alvo.quadro, alvo.x, alvo.y).then(
			(r) => r.elemento,
			() => null,
		);
		let relogio: ReturnType<typeof setTimeout> | undefined;
		const desistir = new Promise<null>((ok) => (relogio = setTimeout(() => ok(null), this.esperaDoElementoMs)));
		const elemento = await Promise.race([achar, desistir]);
		clearTimeout(relogio);
		return elemento ? {...alvo, elemento} : alvo;
	}

	private async aprovarPortao(slug: string, pedido: number): Promise<Resposta> {
		const antes = ler(slug, this.raiz).find((e) => e.seq === pedido);
		const aprovado = aprovar(slug, pedido, this.autorHumano, {raiz: this.raiz});
		this.aprovadasAqui.add(`${slug}:${aprovado.seq}`);
		this.vigias.get(slug)?.verificarAgora();
		const fase = antes?.tipo === 'portao_pedido' ? antes.fase : 'seguinte';
		const quemPediu = antes?.tipo === 'portao_pedido' && antes.por.tipo === 'agente' ? antes.por.sessao.id : undefined;
		this.avisar(slug, quemPediu, `Portão ${fase} aprovado, siga.`);
		return {ok: true, slug};
	}

	private async pedirMudanca(slug: string, pedido: number, texto: string): Promise<Resposta> {
		this.exigirEscrita(slug);
		const antes = ler(slug, this.raiz).find((e) => e.seq === pedido);
		registrar(slug, {tipo: 'mudanca_pedida', por: this.autorHumano, pedido, texto}, {raiz: this.raiz});
		this.vigias.get(slug)?.verificarAgora();
		const fase = antes?.tipo === 'portao_pedido' ? antes.fase : 'pedido';
		const quemPediu = antes?.tipo === 'portao_pedido' && antes.por.tipo === 'agente' ? antes.por.sessao.id : undefined;
		this.avisar(slug, quemPediu, `Mudança pedida no portão ${fase}: ${texto}`);
		return {ok: true, slug};
	}

	/**
	 * Com um turno em curso, a meta vale a partir do fim dele (lá ela é avaliada). Com o pi parado, ela é avaliada já: se a condição já
	 * vale, ou se um portão espera você, não há o que seguir e a pessoa fica sabendo por quê; senão o pi segue na hora.
	 */
	private async definirMeta(id: string, condicao: Meta['condicao']): Promise<Resposta> {
		const s = this.viva(id);
		this.exigirEscrita(s.slug);
		const parado = !s.ocupada && s.fila.tamanho === 0;
		if (parado) {
			const estado = carregar(s.slug, this.raiz) as Estado;
			if (condicaoVale(estado, condicao)) throw new Error('A condição da meta já vale agora: não há o que o pi seguir fazendo.');
			const pendente = pedidosPendentes(estado)[0];
			if (pendente) {
				throw new Error(`O portão "${pendente.fase}" (pedido ${pendente.pedido}) espera você, e uma meta nunca atravessa portão. Aprove ou peça mudança, e defina a meta depois.`);
			}
		}
		registrar(s.slug, {tipo: 'meta_definida', por: this.autorHumano, sessao: s.id, condicao}, {raiz: this.raiz});
		this.vigias.get(s.slug)?.verificarAgora();
		s.meta = {condicao, semProgresso: 0};
		if (parado && decidirMeta(carregar(s.slug, this.raiz) as Estado, s.meta).acao === 'segue') this.iniciarTurno(s, SEGUE_DA_META);
		return {ok: true, sessao: id, slug: s.slug};
	}

	private async cancelarMeta(id: string): Promise<Resposta> {
		const s = this.viva(id);
		this.encerrarMeta(s, 'cancelada');
		return {ok: true, sessao: id, slug: s.slug};
	}

	/** A meta da sessão acabou: o pi deixa de seguir sozinho e o histórico guarda por quê (assim a tela some com o aviso de meta). */
	private encerrarMeta(s: Viva, motivo: MotivoDaMeta): void {
		s.meta = undefined;
		try {
			const estado = carregar(s.slug, this.raiz);
			if (ehLegado(estado) || !(s.id in estado.metas)) return;
			registrar(s.slug, {tipo: 'meta_encerrada', por: this.autorHumano, sessao: s.id, motivo}, {raiz: this.raiz});
			this.vigias.get(s.slug)?.verificarAgora();
		} catch (erro) {
			this.agente(s, {tipo: 'erro', texto: `Não consegui registrar o fim da meta: ${mensagemDe(erro)}`});
		}
	}

	private async parar(id: string): Promise<Resposta> {
		const papel = this.papeis.get(id);
		if (papel) {
			papel.controle.abort();
			return {ok: true, sessao: id, slug: papel.slug};
		}
		const s = this.viva(id);
		s.fila.limpar();
		this.encerrarMeta(s, 'cancelada');
		if (s.ocupada) await s.proc.cancelar();
		return {ok: true, sessao: id, slug: s.slug};
	}

	private async desfazerVeto(slug: string, seq: number): Promise<Resposta> {
		this.exigirEscrita(slug);
		const veto = ler(slug, this.raiz).find((ev) => ev.seq === seq);
		if (veto?.tipo !== 'veto' || veto.camada !== 'auditoria') throw new Error(`O evento ${seq} de ${slug} não é um veto da auditoria.`);
		const caminho = veto.motivo.slice(0, Math.max(veto.motivo.indexOf(': '), 0));
		const guardado = caminho ? lerDesfazer(this.pastaDasChaves, this.raiz, slug, seq) : undefined;
		if (!guardado) {
			throw new Error(`Não há o que desfazer no veto ${seq}: ele não aponta um arquivo, ou o Estúdio não guardou o estado de antes (use \`git diff -- <arquivo>\` e \`git checkout -- <arquivo>\`).`);
		}
		if (mudouDesdeOTurno(this.raiz, guardado)) {
			throw new Error(`${caminho} mudou depois do turno do veto ${seq}: voltar ao que era antes apagaria o que veio depois. Confira com \`git diff -- ${caminho}\` e desfaça à mão o que for preciso.`);
		}
		restaurar(this.raiz, caminho, guardado.restauro);
		registrar(slug, {tipo: 'decisao', por: this.autorHumano, texto: `Veto ${seq} desfeito: ${caminho} voltou ao que era antes do turno.`, onde: caminho}, {raiz: this.raiz});
		esquecerDesfazer(this.pastaDasChaves, this.raiz, slug, seq);
		this.vigias.get(slug)?.verificarAgora();
		return {ok: true, slug};
	}

	// Vídeos e vigias

	private exigirEscrita(slug: string): void {
		if (ehLegado(carregar(slug, this.raiz))) throw new Error(`O vídeo ${slug} é legado (sem historico.jsonl): só leitura. Crie um vídeo novo para trabalhar com o agente.`);
	}

	private vigiar(slug: string, desde: number, recente = false): Vigia {
		let v = this.vigias.get(slug);
		if (v && recente) {
			this.vigias.delete(slug);
			this.vigias.set(slug, v); // o assinado agora passa a ser o mais recente
		}
		if (!v) {
			v = criarVigia({slug, raiz: this.raiz, desde, intervaloMs: this.intervaloMs, aoEvento: (evento) => this.emitir({tipo: 'evento', slug, evento})});
			this.vigias.set(slug, v);
		}
		return v;
	}

	/** Todo vídeo com sessão viva é vigiado, mesmo que nenhuma tela o tenha assinado: os vetos e itens do pi precisam chegar. */
	private garantirVigia(slug: string): void {
		if (!this.vigias.has(slug) && temHistorico(slug, this.raiz)) this.vigiar(slug, ler(slug, this.raiz).at(-1)?.seq ?? 0);
	}

	// Sessões do pi

	private async abrirSessao(slug: string, modelo?: Modelo): Promise<Viva> {
		let s: Viva | undefined;
		// O modelo e o raciocínio são os gravados agora: mudar nas Configurações vale para a próxima sessão, sem reiniciar.
		const config = lerConfiguracoes(this.arquivoDaConfig);
		const escolhido = modelo ?? this.modeloPadrao ?? (config.modelo === MODELO_PADRAO_DO_PI ? undefined : modeloGravado(config.modelo));
		const proc = await this.criar({
			cwd: this.raiz,
			env: ambienteDoPi(this.env, (await (this.navegadorExposto ??= this.expor().catch(() => ({env: {}, parar: async () => {}})))).env), // sem o servidor local, a ferramenta usa o navegador próprio do terminal
			modelo: escolhido,
			raciocinio: config.raciocinio,
			slug,
			aoAtualizar: (u) => s && this.aoAtualizar(s, u),
			aoSair: (motivo) => s && this.aoSair(s, motivo),
		});
		s = {id: proc.id, slug, modelo: proc.modelo() ?? escolhido ?? MODELO_PADRAO, proc, normalizador: new Normalizador(), fila: new Fila(), ocupada: false, fechada: false};
		this.sessoes.set(s.id, s);
		this.garantirVigia(slug);
		this.anunciar(s);
		return s;
	}

	private viva(id: string): Viva {
		const s = this.sessoes.get(id);
		if (s) return s;
		if (this.papeis.has(id)) throw new Error(`A sessão ${id} é de um papel automático: ela não conversa.`);
		throw new Error(`Não há sessão viva ${id}.`);
	}

	private anunciar(s: Viva): void {
		if (s.descartada) return;
		this.emitir({tipo: 'sessao', slug: s.slug, sessao: s.id, modelo: s.modelo, viva: !s.fechada});
	}

	private aoSair(s: Viva, motivo: string): void {
		if (s.fechada) return;
		s.fechada = true;
		s.fila.limpar();
		this.encerrarMeta(s, 'desistiu');
		this.sessoes.delete(s.id);
		this.emitir({tipo: 'agente', slug: s.slug, sessao: s.id, ev: {tipo: 'erro', texto: motivo}});
		this.anunciar(s);
		void s.proc.fechar().catch(() => {}); // recolhe o pi que o adaptador possa ter deixado
	}

	/**
	 * Manda uma mensagem à sessão que pediu o portão ou publicou o item (ou, na falta dela, à sessão viva do vídeo). Sem sessão
	 * viva não há o que mandar: o agente lê o estado no próximo `video_estado`. Ocupada, a mensagem espera o turno acabar.
	 */
	private avisar(slug: string, sessaoId: string | undefined, texto: string, qualquerSessao = true): void {
		const doVideo = [...this.sessoes.values()].filter((s) => s.slug === slug);
		const alvo = (sessaoId ? this.sessoes.get(sessaoId) : undefined) ?? (qualquerSessao && doVideo.length === 1 ? doVideo[0] : undefined);
		if (!alvo || alvo.fechada) return;
		if (alvo.ocupada) alvo.fila.depois(texto);
		else this.iniciarTurno(alvo, texto);
	}

	// O turno

	private iniciarTurno(s: Viva, texto: string): void {
		const seqInicial = ler(s.slug, this.raiz).at(-1)?.seq ?? 0;
		let auditoria: TurnoAberto | undefined;
		try {
			auditoria = abrirTurno(this.raiz, s.slug, this.status);
		} catch (erro) {
			this.agente(s, {tipo: 'erro', texto: `Sem auditoria neste turno: ${mensagemDe(erro)}`});
		}
		s.ocupada = true;
		s.turno = {auditoria, seqInicial, chamadas: new Map(), produziu: false, retentou: false};
		this.agente(s, {tipo: 'turno_inicio', modelo: s.modelo});
		s.proc
			.prompt(texto)
			.then(
				(parada) => this.fimDoTurno(s, parada),
				(erro) => this.fimDoTurno(s, erro instanceof Error ? erro : new Error(String(erro))),
			)
			.catch((erro) => this.agente(s, {tipo: 'erro', texto: `Falha ao fechar o turno: ${mensagemDe(erro)}`}));
	}

	private aoAtualizar(s: Viva, u: AtualizacaoAcp): void {
		if (s.descartada) return;
		for (const ev of s.normalizador.normalizar(u)) {
			const turno = s.turno;
			if (!s.ocupada && (ev.tipo === 'texto' || ev.tipo === 'raciocinio')) continue; // o aviso de atualização do adaptador, fora de turno
			if (turno) {
				if (ev.tipo === 'texto' || ev.tipo === 'ferramenta_inicio') turno.produziu = true;
				if (ev.tipo === 'ferramenta_inicio') turno.chamadas.set(ev.chamada, ev.nome);
				if (ev.tipo === 'erro' && /^Retrying/.test(ev.texto)) turno.retentou = true;
			}
			if (ev.tipo === 'ferramenta_fim' && !ev.ok && turno) {
				const vetada = this.vetoDaChamada(s, turno, turno.chamadas.get(ev.chamada), ev.resumo);
				this.agente(s, vetada ? {...ev, vetada} : ev);
				continue;
			}
			this.agente(s, ev);
		}
	}

	/** Uma ferramenta que falhou foi vetada? O veto já está no histórico (a ferramenta ou a extensão o gravaram antes de recusar). */
	private vetoDaChamada(s: Viva, turno: Turno, nome: string | undefined, resumo: string): Extract<EventoAgente, {tipo: 'ferramenta_fim'}>['vetada'] {
		if (!nome || !resumo) return undefined;
		const lido = resumo.replace(/…$/, '');
		let eventos: Evento[];
		try {
			eventos = ler(s.slug, this.raiz);
		} catch {
			return undefined;
		}
		for (const ev of eventos.reverse()) {
			if (ev.seq <= turno.seqInicial) break;
			if (ev.tipo === 'veto' && ev.sessao === s.id && ev.ferramenta === nome && (ev.motivo.includes(lido) || lido.includes(ev.motivo))) return {camada: ev.camada, motivo: ev.motivo};
		}
		return undefined;
	}

	private fimDoTurno(s: Viva, resultado: string | Error): void {
		if (s.descartada) return;
		s.ocupada = false;
		const turno = s.turno;
		const cancelado = resultado === 'cancelled';
		const falhou = resultado instanceof Error || (!cancelado && turno?.retentou === true && !turno.produziu);
		if (resultado instanceof Error) {
			if (!s.fechada) this.agente(s, {tipo: 'erro', texto: resultado.message});
		} else if (falhou) {
			this.agente(s, {tipo: 'erro', texto: 'O modelo não respondeu: o provedor falhou nas tentativas do pi.'});
		}
		if (turno?.auditoria) this.auditar(s, turno);
		this.agente(s, {tipo: 'turno_fim'});
		this.vigias.get(s.slug)?.verificarAgora();
		if (s.fechada) return;

		const proxima = s.fila.proxima();
		if (proxima !== undefined) return this.iniciarTurno(s, proxima);
		let estado: ReturnType<typeof carregar>;
		try {
			estado = carregar(s.slug, this.raiz);
		} catch {
			return;
		}
		// Uma meta que o próprio agente definiu (`meta_definir`) vale como a que o Estúdio definiu: o histórico é quem diz.
		if (!s.meta && !ehLegado(estado) && estado.metas[s.id]) s.meta = {condicao: estado.metas[s.id]!, semProgresso: 0};
		if (!s.meta) return;
		if (cancelado) return this.encerrarMeta(s, 'cancelada'); // quem parou o agente encerra a meta
		if (falhou) return this.encerrarMeta(s, 'desistiu'); // e um provedor que caiu também
		const decisao = decidirMeta(estado as Estado, s.meta);
		if (decisao.acao === 'segue') return this.iniciarTurno(s, SEGUE_DA_META);
		if (decisao.acao === 'cumprida') this.encerrarMeta(s, 'cumprida');
		if (decisao.acao === 'desistiu') {
			this.encerrarMeta(s, 'desistiu');
			this.agente(s, {tipo: 'erro', texto: decisao.motivo});
		}
		// 'espera_portao': a meta fica; o turno que a aprovação abrir a retoma
	}

	/** Vira evento `veto` (camada auditoria) o que mudou no disco contra as regras, e a aprovação que ninguém da ponte fez. */
	private auditar(s: Viva, turno: Turno): void {
		let estado: Estado;
		try {
			const e = carregar(s.slug, this.raiz);
			if (ehLegado(e)) return;
			estado = e;
		} catch {
			return;
		}
		const agente: Autor = {tipo: 'agente', sessao: {id: s.id, modelo: s.modelo, origem: 'estudio'}};
		const eventos = ler(s.slug, this.raiz).filter((e) => e.seq > turno.seqInicial);
		// A extensão do pi audita o mesmo turno com o mesmo texto: o que ela já registrou não se repete.
		const registrado = (motivo: string) => eventos.find((e) => e.tipo === 'veto' && e.camada === 'auditoria' && e.motivo === motivo)?.seq;
		/** O seq do veto deste turno com este motivo: o que a extensão já gravou, ou o que a ponte grava agora. */
		const vetar = (motivo: string): number | undefined => {
			const ja = registrado(motivo);
			if (ja !== undefined) return ja;
			try {
				return registrarVeto(s.slug, agente, {ferramenta: 'auditoria', motivo, camada: 'auditoria'}, {raiz: this.raiz}).seq;
			} catch (erro) {
				this.agente(s, {tipo: 'erro', texto: `Não consegui registrar o veto da auditoria (${motivo}): ${mensagemDe(erro)}`});
				return undefined;
			}
		};

		try {
			if (turno.auditoria) {
				for (const v of fecharTurno(this.raiz, turno.auditoria, estado, this.status).vetos) {
					const seq = vetar(v.motivo);
					if (seq === undefined) continue; // sem o evento não há botão de desfazer
					try {
						guardarDesfazer(this.pastaDasChaves, this.raiz, s.slug, seq, {caminho: v.caminho, depois: v.depois, restauro: v.restauro});
					} catch (erro) {
						this.agente(s, {tipo: 'erro', texto: `Não consegui guardar o estado de antes de ${v.caminho}; desfazer o veto não vai funcionar (use git): ${mensagemDe(erro)}`});
					}
				}
			}
		} catch (erro) {
			this.agente(s, {tipo: 'erro', texto: `A auditoria do turno falhou: ${mensagemDe(erro)}`});
		}
		for (const ev of eventos) {
			if (ev.tipo === 'portao_aprovado' && !this.aprovadasAqui.has(`${s.slug}:${ev.seq}`)) {
				vetar(`aprovação ${ev.seq} entrou no histórico durante o turno sem passar pelo /aprovar desta sessão`);
			}
		}
	}

	// Saída

	private agente(s: Viva, ev: EventoAgente): void {
		if (s.descartada) return;
		this.emitir({tipo: 'agente', slug: s.slug, sessao: s.id, ev});
	}

	private emitir(m: Mensagem): void {
		for (const ouvinte of [...this.ouvintes]) {
			try {
				ouvinte(m);
			} catch {
				// uma tela com defeito não derruba a ponte
			}
		}
	}
}
