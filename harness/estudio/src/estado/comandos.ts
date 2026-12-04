// O que as telas pedem ao Estúdio: cada comando fala com a ponte e, onde o contrato não ecoa, avisa o store (a sua
// mensagem, o erro de carregamento). As telas só conhecem esta interface; a galeria passa `comandosMudos`.
import type {Alvo, CondicaoMeta, EstiloDoVideo, Modelo} from './tipos-do-core';
import type {Acao, ConfiguracoesDoEstudio, Ponte, Resposta} from '../ponte/contrato';
import type {Store} from './store';
import {sessaoAtivaDe} from './derivados';

export interface NovoVideo {
	titulo: string;
	slug: string;
	marca: string;
	vertical: boolean;
	narracao: boolean;
	estilo: EstiloDoVideo;
}

export interface Comandos {
	abrirVideo(slug: string): void;
	listar(): void;
	enviar(slug: string, texto: string, quando?: 'agora' | 'depois'): void;
	parar(slug: string): void;
	continuar(slug: string): void;
	/** A resposta diz se a ponte aceitou: o cartão da parada volta a esperar você quando ela recusa (o erro já está na faixa). */
	aprovar(slug: string, pedido: number): Promise<Resposta>;
	pedirMudanca(slug: string, pedido: number, texto: string): Promise<Resposta>;
	/** `respondeA`: o seq do comentário que este responde (a conversa do player); sem ele, é um comentário novo. */
	comentar(slug: string, item: string, alvo: Alvo | undefined, texto: string, respondeA?: number): void;
	trocarModelo(slug: string, modelo: Modelo): void;
	/** `modelo`: o do `/revisar provedor/id`; sem ele, o das Configurações (ou o do papel). */
	pedirRevisao(slug: string, modelo?: Modelo): void;
	desfazerVeto(slug: string, veto: number): Promise<void>;
	dispensarVeto(slug: string, veto: number): Promise<void>;
	marcarVisto(slug: string, item: string): void;
	removerDaFila(slug: string): void;
	criarVideo(v: NovoVideo): Promise<Resposta>;
	/** Pede as preferências à ponte (a resposta chega como mensagem `config`). */
	lerConfig(): void;
	/** Grava só os campos enviados. A resposta é do que a ponte recusou (a pasta que não é o template). */
	gravarConfig(parcial: Partial<ConfiguracoesDoEstudio>): Promise<Resposta>;
	/** A pasta é um template? Não grava nada. */
	validarPasta(pasta: string): Promise<Resposta>;
	/** Define a meta da sessão ativa do vídeo (troca a que houver): o pi segue sozinho até a condição valer. Sem sessão, não faz nada. */
	definirMeta(slug: string, condicao: CondicaoMeta): void;
	/** Cancela a meta da sessão ativa do vídeo. */
	cancelarMeta(slug: string): void;
	/** Pede à ponte os arquivos do vídeo (o menu "@" do composer); a lista chega ao modelo do vídeo. */
	listarArquivos(slug: string): void;
	/** Dispensa a faixa com o erro da última ação que a ponte recusou. */
	dispensarFalha(): void;
}

export const comandosMudos: Comandos = {
	abrirVideo: () => {},
	listar: () => {},
	enviar: () => {},
	parar: () => {},
	continuar: () => {},
	aprovar: async () => ({ok: true}),
	pedirMudanca: async () => ({ok: true}),
	comentar: () => {},
	trocarModelo: () => {},
	pedirRevisao: () => {},
	desfazerVeto: async () => {},
	dispensarVeto: async () => {},
	marcarVisto: () => {},
	removerDaFila: () => {},
	criarVideo: async () => ({ok: true}),
	lerConfig: () => {},
	gravarConfig: async () => ({ok: true}),
	validarPasta: async () => ({ok: true}),
	definirMeta: () => {},
	cancelarMeta: () => {},
	listarArquivos: () => {},
	dispensarFalha: () => {},
};

/** O que não deu, para a faixa de erro: a ação que a ponte recusou, em uma frase (a mensagem dela vem logo depois). */
export function tituloDaFalha(a: Acao): string {
	switch (a.tipo) {
		case 'aprovar':
			return 'Não deu para aprovar';
		case 'pedir_mudanca':
			return 'Não deu para pedir a mudança';
		case 'comentar':
			return 'Não deu para comentar';
		case 'mensagem':
			return 'A mensagem não chegou ao pi';
		case 'sessao_nova':
			return a.papel === 'revisor' ? 'Não deu para pedir a revisão' : 'Não deu para abrir a sessão do pi';
		case 'trocar_modelo':
			return 'Não deu para trocar o modelo';
		case 'meta':
			return 'Não deu para definir a meta';
		case 'meta_cancelar':
			return 'Não deu para cancelar a meta';
		case 'parar':
			return 'Não deu para parar o pi';
		case 'desfazer_veto':
			return 'Não deu para desfazer';
		case 'veto_manter':
			return 'Não deu para manter a mudança';
		case 'arquivos_listar':
			return 'Não deu para listar os arquivos do vídeo';
		case 'listar':
			return 'Não deu para listar os vídeos';
		case 'assinar':
			return 'Não deu para abrir o vídeo';
		case 'video_novo':
			return 'Não deu para criar o vídeo';
		case 'config_ler':
		case 'config_gravar':
		case 'pasta_validar':
			return 'Não deu para usar as preferências';
	}
}

/** A ordem do pi para seguir depois de uma aprovação ou de um "continuar": o desenho manda o Estúdio avisar a sessão. */
export const TEXTO_DE_CONTINUAR = 'Siga de onde parou.';

const mensagemDe = (erro: unknown): string => (erro instanceof Error ? erro.message : String(erro));

export function criarComandos(ponte: Ponte, store: Store): Comandos {
	/**
	 * Manda a ação e, se a ponte a recusar (`ok: false`) ou cair, põe a mensagem dela na faixa do topo: sem isto o erro sumia e a pessoa
	 * ficava sem saber por que o clique não fez nada. A resposta que deu certo segue como sempre.
	 */
	async function rodar(a: Acao): Promise<Resposta> {
		let r: Resposta;
		try {
			r = await ponte.enviar(a);
		} catch (erro) {
			r = {ok: false, erro: mensagemDe(erro)};
		}
		if (!r.ok) store.despachar({tipo: 'local_falha_de_acao', titulo: tituloDaFalha(a), texto: r.erro});
		return r;
	}
	const enviarAcao = (a: Acao) => void rodar(a);
	const sessaoDe = (slug: string) => sessaoAtivaDe(store.ler().abertos[slug])?.id;

	/** Sem sessão viva o primeiro envio abre uma nova. */
	async function garantirSessao(slug: string): Promise<string | undefined> {
		const existente = sessaoDe(slug);
		if (existente) return existente;
		const r = await rodar({tipo: 'sessao_nova', slug});
		return r.ok ? r.sessao : undefined;
	}

	function abrirVideo(slug: string) {
		store.despachar({tipo: 'local_carregando', slug});
		void ponte.enviar({tipo: 'assinar', slug}).then((r) => {
			if (!r.ok) store.despachar({tipo: 'local_erro_de_carga', slug, erro: r.erro});
		});
	}

	return {
		abrirVideo,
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
		aprovar: (slug, pedido) => rodar({tipo: 'aprovar', slug, pedido}),
		pedirMudanca: (slug, pedido, texto) => rodar({tipo: 'pedir_mudanca', slug, pedido, texto}),
		comentar: (slug, item, alvo, texto, respondeA) => enviarAcao({tipo: 'comentar', slug, item, alvo, texto, ...(respondeA !== undefined && {respondeA})}),
		trocarModelo(slug, modelo) {
			const sessao = sessaoDe(slug);
			if (sessao) enviarAcao({tipo: 'trocar_modelo', sessao, modelo});
		},
		/** O revisor roda na sessão de papel dele, ao lado da conversa: a sessão do pi não ganha turno nem fica ocupada. */
		pedirRevisao: (slug, modelo) => enviarAcao({tipo: 'sessao_nova', slug, papel: 'revisor', ...(modelo && {modelo})}),
		/** O aviso só sai quando a ponte desfez: se ela recusar (o arquivo mudou depois), o aviso fica e a faixa diz por quê. */
		async desfazerVeto(slug, veto) {
			const r = await rodar({tipo: 'desfazer_veto', slug, veto});
			if (r.ok) store.despachar({tipo: 'local_veto_dispensado', slug, veto});
		},
		/** Manter é uma escolha: a ponte esquece o "antes" e só então o aviso sai; se ela não conseguir, o aviso fica e a faixa diz por quê. */
		async dispensarVeto(slug, veto) {
			const r = await rodar({tipo: 'veto_manter', slug, veto});
			if (r.ok) store.despachar({tipo: 'local_veto_dispensado', slug, veto});
		},
		marcarVisto: (slug, item) => store.despachar({tipo: 'local_item_visto', slug, item}),
		removerDaFila(slug) {
			const sessao = sessaoDe(slug);
			if (sessao) store.despachar({tipo: 'local_fila_removida', slug, sessao});
		},
		lerConfig: () => enviarAcao({tipo: 'config_ler'}),
		gravarConfig: (parcial) => ponte.enviar({tipo: 'config_gravar', config: parcial}),
		validarPasta: (pasta) => ponte.enviar({tipo: 'pasta_validar', pasta}),
		definirMeta(slug, condicao) {
			const sessao = sessaoDe(slug);
			if (sessao) enviarAcao({tipo: 'meta', sessao, condicao});
		},
		cancelarMeta(slug) {
			const sessao = sessaoDe(slug);
			if (sessao) enviarAcao({tipo: 'meta_cancelar', sessao});
		},
		listarArquivos(slug) {
			void rodar({tipo: 'arquivos_listar', slug}).then((r) => {
				if (r.ok && r.arquivos) store.despachar({tipo: 'local_arquivos', slug, arquivos: r.arquivos});
			});
		},
		dispensarFalha: () => store.despachar({tipo: 'local_falha_dispensada'}),
		async criarVideo(v) {
			// As escolhas vão tipadas (o core as aplica); o texto do pedido só as repete para o pi e o histórico lerem.
			const r = await ponte.enviar({
				tipo: 'video_novo',
				titulo: v.titulo,
				slug: v.slug,
				marca: v.marca,
				estilo: v.estilo,
				vertical: v.vertical,
				narracao: v.narracao,
				pedido: `Novo vídeo: ${v.titulo} (marca ${v.marca}, estilo ${v.estilo}, ${v.vertical ? 'vertical' : 'horizontal'}, ${v.narracao ? 'com' : 'sem'} narração)`,
			});
			// Assina já: a sessão nova manda eventos do agente antes desta resposta, e eles criam o vídeo no modelo; a tela, vendo-o
			// lá, não pediria o snapshot, e sem snapshot a ponte não vigia o histórico (a fase e o chat ficariam parados).
			if (r.ok && r.slug) abrirVideo(r.slug);
			return r;
		},
	};
}
