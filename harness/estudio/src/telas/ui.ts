// O estado da interface: o que está aberto e onde, sem nada do conteúdo (esse é do store). Um reducer puro.
export type Dialogo =
	| {tipo: 'novo'}
	| {tipo: 'configuracoes'; secao: SecaoDeConfiguracoes}
	| {tipo: 'diferenca'}
	| {tipo: 'tratamento'; item: string}
	| {tipo: 'produto'};

export type SecaoDeConfiguracoes = 'modelos' | 'provedores' | 'narracao' | 'navegador' | 'pasta' | 'aparencia' | 'sobre';

export interface Ui {
	/** O vídeo aberto. */
	slug?: string;
	lateralRecolhida: boolean;
	painelRecolhido: boolean;
	aba: 'video' | 'produto';
	/** O item do feed aberto no detalhe (tratamento, tela, folha, conferência, revisão). */
	itemAberto?: string;
	/** A prova ou o render que o player mostra; sem ele, o mais recente. */
	itemDoPlayer?: string;
	/** Um quadro para o player buscar (clicar num achado). */
	quadroPedido?: {quadro: number; n: number};
	paleta: boolean;
	dialogo?: Dialogo;
	/** O primeiro uso (conectar um modelo) cobre o app inteiro. */
	primeiroUso: boolean;
	/** Mostrar o Broto (Configurações, Aparência). */
	mostrarBroto: boolean;
	/** A largura do painel do vídeo que o humano arrastou, por aba; sem ela, a do desenho (420 e 560). */
	larguraDoPainel: {video?: number; produto?: number};
}

export type AcaoUi =
	/** `manterDialogo`: a ponte trocou a pasta do template e a lista mudou por baixo; as Configurações abertas não são do vídeo que saiu. */
	| {tipo: 'abrir_video'; slug: string; manterDialogo?: boolean}
	| {tipo: 'alternar_lateral'}
	| {tipo: 'alternar_painel'}
	| {tipo: 'aba'; aba: Ui['aba']}
	| {tipo: 'abrir_item'; item: string; abreNoPlayer: boolean}
	| {tipo: 'fechar_item'}
	| {tipo: 'buscar_quadro'; quadro: number}
	| {tipo: 'paleta'; aberta: boolean}
	| {tipo: 'dialogo'; dialogo: Dialogo | undefined}
	| {tipo: 'primeiro_uso'; ativo: boolean}
	| {tipo: 'mostrar_broto'; valor: boolean}
	| {tipo: 'largura_do_painel'; aba: Ui['aba']; largura: number | undefined};

export const uiInicial = (slug?: string): Ui => ({slug, lateralRecolhida: false, painelRecolhido: false, aba: 'video', paleta: false, primeiroUso: false, mostrarBroto: true, larguraDoPainel: {}});

export function reduzirUi(ui: Ui, a: AcaoUi): Ui {
	switch (a.tipo) {
		case 'abrir_video':
			// Trocar de vídeo fecha o que era do vídeo anterior; a lateral, o painel e a aba continuam como estavam.
			if (ui.slug === undefined) return {...ui, slug: a.slug};
			return a.slug === ui.slug ? ui : {...ui, slug: a.slug, itemAberto: undefined, itemDoPlayer: undefined, quadroPedido: undefined, paleta: false, ...(!a.manterDialogo && {dialogo: undefined})};
		case 'alternar_lateral':
			return {...ui, lateralRecolhida: !ui.lateralRecolhida};
		case 'alternar_painel':
			return {...ui, painelRecolhido: !ui.painelRecolhido};
		case 'aba':
			return {...ui, aba: a.aba, painelRecolhido: false};
		case 'abrir_item':
			return a.abreNoPlayer ? {...ui, itemDoPlayer: a.item, itemAberto: undefined} : {...ui, itemAberto: a.item};
		case 'fechar_item':
			return {...ui, itemAberto: undefined};
		case 'buscar_quadro':
			return {...ui, quadroPedido: {quadro: a.quadro, n: (ui.quadroPedido?.n ?? 0) + 1}};
		case 'paleta':
			return {...ui, paleta: a.aberta, ...(a.aberta && {dialogo: undefined})};
		case 'dialogo':
			return {...ui, dialogo: a.dialogo, paleta: false};
		case 'primeiro_uso':
			return {...ui, primeiroUso: a.ativo};
		case 'mostrar_broto':
			return {...ui, mostrarBroto: a.valor};
		case 'largura_do_painel':
			return {...ui, larguraDoPainel: {...ui.larguraDoPainel, [a.aba]: a.largura}};
	}
}
