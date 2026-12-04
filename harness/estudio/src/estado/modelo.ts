// O modelo de tela do Estúdio: o que as telas leem. É dado puro (sem React, sem tempo próprio): o store (`store.ts`)
// aplica as `Mensagem`s da ponte e as ações locais sobre ele, e `derivados.ts` o traduz para as props dos componentes.
import type {CamadaVeto, Custo, Estado, Evento, Mensagem, Modelo, TipoItem, VereditoDaRevisao, ResumoNaLista} from './tipos-do-core';

export type StatusDaChamada = 'rodando' | 'concluida' | 'vetada' | 'falhou';

export interface Chamada {
	id: string;
	nome: string;
	args: unknown;
	status: StatusDaChamada;
	/** Linhas de `ferramenta_progresso`, em ordem. */
	progresso: string[];
	resumo?: string;
	/** Milissegundos (o relógio do store). */
	inicio: number;
	fim?: number;
	veto?: {camada: CamadaVeto; motivo: string};
}

export type EstadoDoTexto = 'escrevendo' | 'concluida' | 'erro' | 'parada';

/** Uma linha da conversa. Texto do pi, chamadas e raciocínio são blocos separados dentro do mesmo turno. */
export type Bloco =
	| {tipo: 'usuario'; id: string; texto: string; em: number; fila: boolean}
	| {tipo: 'pi'; id: string; turno: number; modelo: Modelo; em: number; texto: string; estado: EstadoDoTexto; erro?: string; paradaEm?: number; tokens?: number}
	| {tipo: 'raciocinio'; id: string; turno: number; texto: string}
	| {tipo: 'ferramentas'; id: string; turno: number; chamadas: Chamada[]};

export interface Turno {
	numero: number;
	modelo: Modelo;
	papel?: string;
	inicio: number;
	/** O `contexto.usado` quando o turno começou: a diferença no fim vira os tokens da resposta. */
	contextoNoInicio?: number;
}

export interface PassoDoPlano {
	texto: string;
	feito: boolean;
}

export interface SessaoNoModelo {
	id: string;
	modelo: Modelo;
	papel?: string;
	viva: boolean;
	blocos: Bloco[];
	turno: Turno | null;
	contexto?: {usado: number; janela: number};
	plano?: PassoDoPlano[];
	/** O turno que você interrompeu (o botão Continuar volta a mandar "segue"). */
	paradaPorVoce?: {em: number};
	/** Mensagens suas que esperam o fim do turno (`quando: 'depois'`). */
	fila: string[];
	/** Contador interno dos ids de bloco. */
	proximo: number;
	/** Contador interno dos turnos. */
	turnos: number;
}

export interface ItemPublicado {
	id: string;
	seq: number;
	tipoItem: TipoItem;
	titulo: string;
	artefatos: {caminho: string; hash: string}[];
	sessao: string;
	/** Milissegundos; 0 quando o item veio só de um snapshot (o `Estado` não guarda a hora). */
	em: number;
	/** `pi`, ou o papel da sessão que publicou (`revisor`). */
	autor: string;
	revisao?: {render: number; veredito: VereditoDaRevisao};
	/** Você ainda não abriu. */
	novo: boolean;
}

/** Uma parada (portão) na linha do tempo da conversa. A situação de verdade vem de `estado.portoes`. */
export interface ParadaRegistro {
	pedido: number;
	fase: string;
	resumo: string;
	artefato?: {caminho: string; hash: string};
	custo?: Custo;
	pediuEm: number;
	/** Quantos blocos a sessão ativa tinha quando a parada entrou: a posição dela na conversa. */
	apos: number;
	decisao?: {tipo: 'aprovada' | 'mudanca'; em: number; texto?: string};
}

export interface VetoRegistro {
	veto: number;
	sessao: string;
	ferramenta: string;
	motivo: string;
	camada: CamadaVeto;
	em: number;
	dispensado: boolean;
}

export type Carga = 'carregando' | 'pronto' | 'legado' | 'erro';

export interface VideoNoModelo {
	slug: string;
	carga: Carga;
	erroDeCarga?: string;
	estado?: Estado;
	itens: ItemPublicado[];
	paradas: ParadaRegistro[];
	vetos: VetoRegistro[];
	sessoes: Record<string, SessaoNoModelo>;
	/** A sessão de quem constrói (sem papel) que está viva; é a da conversa. */
	sessaoAtiva?: string;
	/** Eventos persistidos, na ordem: o detalhe do item lê daqui o que o `Estado` já dobrou. */
	eventos: Evento[];
	/** Os arquivos do vídeo (caminhos relativos à raiz do template), para o menu "@" do composer; `undefined` até a ponte responder. */
	arquivos?: string[];
}

/** O que a ponte disse das preferências (mensagem `config`). */
export type ConfigNoModelo = Omit<Extract<Mensagem, {tipo: 'config'}>, 'tipo'>;

/** A recusa da ponte a uma ação (aprovar um pedido que venceu, comentar num item que sumiu...): vai numa faixa no topo até ser dispensada. */
export interface FalhaDeAcao {
	/** O que não deu, em uma frase ("Não deu para aprovar"). */
	titulo: string;
	/** A mensagem da ponte, como veio. */
	texto: string;
}

export interface ModeloDeTela {
	/** `null` até chegar a primeira `lista`. */
	videos: ResumoNaLista[] | null;
	/** A última ação que a ponte recusou, enquanto a pessoa não a dispensa. */
	falha?: FalhaDeAcao;
	abertos: Record<string, VideoNoModelo>;
	/** `undefined` até a ponte responder `config_ler`. */
	config?: ConfigNoModelo;
}

export const modeloVazio = (): ModeloDeTela => ({videos: null, abertos: {}});

/** Ações que só existem no Estúdio: o contrato não avisa que o carregamento falhou, nem que você parou ou dispensou algo. */
export type AcaoLocal =
	| {tipo: 'local_carregando'; slug: string}
	| {tipo: 'local_erro_de_carga'; slug: string; erro: string}
	| {tipo: 'local_parada_por_voce'; slug: string; sessao: string}
	| {tipo: 'local_continuar'; slug: string; sessao: string}
	| {tipo: 'local_item_visto'; slug: string; item: string}
	| {tipo: 'local_veto_dispensado'; slug: string; veto: number}
	| {tipo: 'local_fila_removida'; slug: string; sessao: string}
	| {tipo: 'local_falha_de_acao'; titulo: string; texto: string}
	| {tipo: 'local_falha_dispensada'}
	| {tipo: 'local_arquivos'; slug: string; arquivos: string[]};

export type {Modelo};
