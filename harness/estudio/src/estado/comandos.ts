// O que as telas pedem ao Estúdio: cada comando fala com a ponte e, onde o contrato não ecoa, avisa o store (a sua
// mensagem, o erro de carregamento). As telas só conhecem esta interface; a galeria passa `comandosMudos`.
import type {Alvo, Modelo} from './tipos-do-core';
import type {Acao, ConfiguracoesDoEstudio, Ponte, Resposta} from '../ponte/contrato';
import type {Store} from './store';
import {sessaoAtivaDe} from './derivados';

export interface NovoVideo {
	titulo: string;
	slug: string;
	marca: string;
	vertical: boolean;
	narracao: boolean;
}

export interface Comandos {
	abrirVideo(slug: string): void;
	listar(): void;
	enviar(slug: string, texto: string, quando?: 'agora' | 'depois'): void;
	parar(slug: string): void;
	continuar(slug: string): void;
	aprovar(slug: string, pedido: number): void;
	pedirMudanca(slug: string, pedido: number, texto: string): void;
	comentar(slug: string, item: string, alvo: Alvo | undefined, texto: string): void;
	trocarModelo(slug: string, modelo: Modelo): void;
	pedirRevisao(slug: string): void;
	desfazerVeto(slug: string, veto: number): void;
	dispensarVeto(slug: string, veto: number): void;
	marcarVisto(slug: string, item: string): void;
	removerDaFila(slug: string): void;
	criarVideo(v: NovoVideo): Promise<Resposta>;
	/** Pede as preferências à ponte (a resposta chega como mensagem `config`). */
	lerConfig(): void;
	/** Grava só os campos enviados. A resposta é do que a ponte recusou (a pasta que não é o template). */
	gravarConfig(parcial: Partial<ConfiguracoesDoEstudio>): Promise<Resposta>;
	/** A pasta é um template? Não grava nada. */
	validarPasta(pasta: string): Promise<Resposta>;
	/** Cancela a meta da sessão ativa do vídeo. */
	cancelarMeta(slug: string): void;
}

export const comandosMudos: Comandos = {
	abrirVideo: () => {},
	listar: () => {},
	enviar: () => {},
	parar: () => {},
	continuar: () => {},
	aprovar: () => {},
	pedirMudanca: () => {},
	comentar: () => {},
	trocarModelo: () => {},
	pedirRevisao: () => {},
	desfazerVeto: () => {},
	dispensarVeto: () => {},
	marcarVisto: () => {},
	removerDaFila: () => {},
	criarVideo: async () => ({ok: true}),
	lerConfig: () => {},
	gravarConfig: async () => ({ok: true}),
	validarPasta: async () => ({ok: true}),
	cancelarMeta: () => {},
};

/** A ordem do pi para seguir depois de uma aprovação ou de um "continuar": o desenho manda o Estúdio avisar a sessão. */
export const TEXTO_DE_CONTINUAR = 'Siga de onde parou.';

export function criarComandos(ponte: Ponte, store: Store): Comandos {
	const enviarAcao = (a: Acao) => void ponte.enviar(a);
	const sessaoDe = (slug: string) => sessaoAtivaDe(store.ler().abertos[slug])?.id;

	/** Sem sessão viva o primeiro envio abre uma nova. */
	async function garantirSessao(slug: string): Promise<string | undefined> {
		const existente = sessaoDe(slug);
		if (existente) return existente;
		const r = await ponte.enviar({tipo: 'sessao_nova', slug});
		return r.ok ? r.sessao : undefined;
	}

	return {
		abrirVideo(slug) {
			store.despachar({tipo: 'local_carregando', slug});
			void ponte.enviar({tipo: 'assinar', slug}).then((r) => {
				if (!r.ok) store.despachar({tipo: 'local_erro_de_carga', slug, erro: r.erro});
			});
		},
		listar: () => enviarAcao({tipo: 'listar'}),
		enviar(slug, texto, quando = 'agora') {
			void garantirSessao(slug).then((sessao) => {
				if (!sessao) return;
				enviarAcao({tipo: 'mensagem', sessao, texto, quando}); // a ponte devolve o eco da mensagem
			});
		},
		parar(slug) {
			const sessao = sessaoDe(slug);
			if (!sessao) return;
			enviarAcao({tipo: 'parar', sessao});
			store.despachar({tipo: 'local_parada_por_voce', slug, sessao});
		},
		continuar(slug) {
			const sessao = sessaoDe(slug);
			if (!sessao) return;
			store.despachar({tipo: 'local_continuar', slug, sessao});
			enviarAcao({tipo: 'mensagem', sessao, texto: TEXTO_DE_CONTINUAR, quando: 'agora', eco: false});
		},
		aprovar: (slug, pedido) => enviarAcao({tipo: 'aprovar', slug, pedido}),
		pedirMudanca: (slug, pedido, texto) => enviarAcao({tipo: 'pedir_mudanca', slug, pedido, texto}),
		comentar: (_slug, item, alvo, texto) => enviarAcao({tipo: 'comentar', item, alvo, texto}),
		trocarModelo(slug, modelo) {
			const sessao = sessaoDe(slug);
			if (sessao) enviarAcao({tipo: 'trocar_modelo', sessao, modelo});
		},
		pedirRevisao(slug) {
			const sessao = sessaoDe(slug);
			if (!sessao) return;
			enviarAcao({tipo: 'mensagem', sessao, texto: '/revisar', quando: 'agora'});
		},
		desfazerVeto(slug, veto) {
			enviarAcao({tipo: 'desfazer_veto', veto});
			store.despachar({tipo: 'local_veto_dispensado', slug, veto});
		},
		dispensarVeto: (slug, veto) => store.despachar({tipo: 'local_veto_dispensado', slug, veto}),
		marcarVisto: (slug, item) => store.despachar({tipo: 'local_item_visto', slug, item}),
		removerDaFila(slug) {
			const sessao = sessaoDe(slug);
			if (sessao) store.despachar({tipo: 'local_fila_removida', slug, sessao});
		},
		lerConfig: () => enviarAcao({tipo: 'config_ler'}),
		gravarConfig: (parcial) => ponte.enviar({tipo: 'config_gravar', config: parcial}),
		validarPasta: (pasta) => ponte.enviar({tipo: 'pasta_validar', pasta}),
		cancelarMeta(slug) {
			const sessao = sessaoDe(slug);
			if (sessao) enviarAcao({tipo: 'meta_cancelar', sessao});
		},
		async criarVideo(v) {
			const r = await ponte.enviar({tipo: 'video_novo', titulo: v.titulo, marca: v.marca, pedido: `Novo vídeo: ${v.titulo} (marca ${v.marca}, ${v.vertical ? 'vertical' : 'horizontal'}, ${v.narracao ? 'com' : 'sem'} narração)`});
			if (r.ok && r.slug) store.despachar({tipo: 'local_carregando', slug: r.slug});
			return r;
		},
	};
}
