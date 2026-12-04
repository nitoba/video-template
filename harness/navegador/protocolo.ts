/**
 * O que a ferramenta `tela_capturar` pede ao navegador de captura, e como o pedido viaja.
 *
 * O navegador é sempre um Bun.WebView, e o pi roda em Node: a ferramenta nunca o abre dentro do próprio processo. Fala com ele
 * por HTTP local (`servidor.ts`/`cliente.ts`), com o mesmo vocabulário nos dois casos:
 * - pelo Estúdio, o navegador é o da aba Produto (o humano faz o login ali), exposto pela ponte; o endereço vai ao pi em
 *   `HARNESS_NAVEGADOR`, e o token em `HARNESS_NAVEGADOR_TOKEN`;
 * - pelo terminal, `bun/processo-proprio.ts` sobe um navegador headless só da ferramenta, que fala o mesmo protocolo.
 *
 * Este arquivo não depende de Bun nem de DOM: o core e os testes o importam em Node.
 */

export const VARIAVEL_DO_NAVEGADOR = 'HARNESS_NAVEGADOR';
export const VARIAVEL_DO_TOKEN_DO_NAVEGADOR = 'HARNESS_NAVEGADOR_TOKEN';

/** Onde, na página, está o elemento: um seletor CSS ou o texto que ele mostra (exatamente um dos dois). */
export type AlvoNaPagina = {seletor?: string; texto?: string};

/** Uma caixa em px CSS, como `getBoundingClientRect` devolve. */
export type Caixa = {x: number; y: number; largura: number; altura: number};

/** "Wesley Santos" vira "Wesley S.": `de` nunca aparece na captura. */
export type Par = {de: string; para: string};

export type Tamanho = {largura: number; altura: number};

export type EstadoDoNavegador = {
	/** Há uma página aberta que dá para ler. */
	aberto: boolean;
	url: string;
	titulo: string;
	/** A página pede senha ou código de verificação. A ferramenta (o agente) nunca digita isso: ou `entrar` entra com o login cadastrado, ou quem entra é o humano. */
	loginPendente: boolean;
	/** O bloqueio de escrita está ligado. */
	modoCaptura: boolean;
	/** `estudio`: o navegador da aba Produto. `proprio`: o headless do terminal. */
	origem: 'estudio' | 'proprio';
	tamanho: Tamanho;
	escala: number;
	/** Quantas escritas o modo captura já barrou nesta sessão. */
	bloqueios: number;
};

export type Medida = {
	nome: string;
	caixa: Caixa;
	/** O centro da caixa, arredondado, em px CSS da página (o que o cursor do vídeo clica). */
	ponto: {x: number; y: number};
	/** A caixa cabe inteira na janela visível; fora dela o ponto não existe na captura. */
	dentro: boolean;
};

export type ResultadoDaAbreviacao = {
	/** Quantos textos mudaram. */
	trocas: number;
	/** O que ainda mostra o original: `de` e um trecho do lugar onde ele está. Vazio quando limpou tudo. */
	sobrou: {de: string; onde: string}[];
};

export type PedidoDeCaptura = {
	/** Reaplicado e conferido imediatamente antes de a imagem sair, e conferido de novo logo depois. */
	pares: Par[];
	/** Tamanho da janela só para esta captura (a janela volta ao que era depois). */
	tamanho?: Tamanho;
};

export type Captura = {
	/** PNG com `escala` vezes os pixels: 2880x1800 para 1440x900. */
	png: Buffer;
	tamanho: Tamanho;
	escala: number;
	url: string;
	/** Quantos textos a abreviação trocou. */
	trocas: number;
};

export type Veu = {atual: number; total: number; nome: string};

/** O que `entrar` devolve. Nunca leva e-mail nem senha: `motivo` é uma frase que o agente pode ler. */
export type ResultadoDoLogin = {
	entrou: boolean;
	/** Onde a página ficou. */
	url: string;
	/** Por que não entrou (sem login cadastrado, pede código de verificação, o produto recusou...). */
	motivo?: string;
	/** A certificadora ativa na sessão (o nome, que é público) quando `entrou`. */
	certificadora?: string;
	/** Não há login do produto cadastrado (`produto.json`): `motivo` o explica, e quem chamou decide se isso é um problema. */
	semCredencial?: boolean;
};

export type CodigoDeErro =
	/** O servidor do produto não respondeu. */
	| 'servidor-fora'
	/** O navegador de captura não está instalado. */
	| 'navegador-ausente'
	/** Não há navegador aberto (no Estúdio: a aba Produto não está de pé). */
	| 'sem-navegador'
	/** A página pede senha ou código. */
	| 'login'
	/** O bloqueio de escrita não está ligado, e sem ele nada se captura nem se clica. */
	| 'modo-captura'
	| 'alvo-nao-achado'
	/** O clique grava dados (envio de formulário, "Salvar", "Ligar"...). */
	| 'acao-que-grava'
	/** Sobrou o texto original depois de abreviar. */
	| 'sobrou-original'
	| 'travou'
	| 'invalido'
	| 'nao-autorizado'
	| 'erro';

export class ErroDoNavegadorDeCaptura extends Error {
	override name = 'ErroDoNavegadorDeCaptura';
	constructor(
		readonly codigo: CodigoDeErro,
		mensagem: string,
	) {
		super(mensagem);
	}
}

/** O que a ferramenta usa. `fonte.ts` o implementa sobre uma página, `cliente.ts` sobre HTTP, e `servidor.ts` expõe uma implementação. */
export interface NavegadorDeCaptura {
	estado(): Promise<EstadoDoNavegador>;
	/** Vai para o endereço (abre o navegador, se ainda não há um). Falha com `servidor-fora` se o servidor do produto não responde. */
	abrir(url: string): Promise<EstadoDoNavegador>;
	/** Liga ou desliga o bloqueio de escrita. A ferramenta só liga. */
	modoCaptura(ligado: boolean): Promise<EstadoDoNavegador>;
	/**
	 * Entra no produto com o login de `~/.config/video-harness/produto.json`, digitado aqui dentro, no processo do navegador: o agente
	 * nunca vê a senha. O produto é o da origem de `url` (ou da página de agora). Exige o modo captura ligado, e libera só os POST de
	 * `/auth/` enquanto roda. Tenta uma vez.
	 *
	 * `certificadora` (nome ou slug; sem ela, a padrão do `produto.json`) é a certificadora em que a sessão deve ficar: se a sessão já
	 * está nela, nada muda; se está em outra, a troca de contexto do próprio produto a muda (clique no nome da certificadora na barra, e
	 * a escolha na lista); sem sessão, entra com a senha e escolhe. O código de verificação por e-mail é lido do Mailpit local, se o
	 * `produto.json` o tem; o app autenticador não é resolvido. Deixa a interface em português (preferência local, nada gravado no
	 * servidor).
	 */
	entrar(url?: string, certificadora?: string): Promise<ResultadoDoLogin>;
	/** Espera o alvo aparecer, até `ms`. Devolve se apareceu. */
	esperar(alvo: AlvoNaPagina, ms?: number): Promise<boolean>;
	/** Clica no centro do alvo (rola até ele). Recusa o que grava dados; o bloqueio de escrita é só a rede por baixo. */
	clicar(alvo: AlvoNaPagina): Promise<{x: number; y: number; rotulo: string}>;
	abreviar(pares: Par[]): Promise<ResultadoDaAbreviacao>;
	medir(alvos: {nome: string; alvo: AlvoNaPagina}[]): Promise<Medida[]>;
	capturar(pedido: PedidoDeCaptura): Promise<Captura>;
	/** O véu "pi capturando 3 de 6" na aba Produto do Estúdio; `null` o tira. No navegador próprio não faz nada. */
	veu(veu: Veu | null): Promise<void>;
	/** Fecha o navegador do jeito que guarda o perfil. Só o navegador próprio do terminal atende; o do Estúdio é do humano e não fecha. */
	encerrar(): Promise<void>;
}

/** Os nomes das operações que viajam pelo HTTP (todas as de `NavegadorDeCaptura`). */
export const OPERACOES = ['estado', 'abrir', 'modoCaptura', 'entrar', 'esperar', 'clicar', 'abreviar', 'medir', 'capturar', 'veu', 'encerrar'] as const;
export type Operacao = (typeof OPERACOES)[number];

/** O ponto que o vídeo usa: o centro da caixa, arredondado. */
export function pontoDaCaixa(c: Caixa): {x: number; y: number} {
	return {x: Math.round(c.x + c.largura / 2), y: Math.round(c.y + c.altura / 2)};
}

/**
 * Clicar em "Salvar" grava dados, e o guia proíbe. Esta lista é a segunda rede, antes de o bloqueio de escrita precisar
 * agir: um rótulo que parece escrita não é clicado. É conservadora de propósito (recusa "Enviar e-mail" também);
 * uma tela que só se alcança por um desses cliques se alcança pela URL (`url` da ferramenta).
 */
const ROTULO_QUE_GRAVA = /\b(salvar|gravar|excluir|apagar|remover|dispensar|tratar|ligar|desligar|ativar|desativar|enviar|confirmar|aprovar|publicar|criar|cadastrar|pr[eé]-?carregar|liberar|submit|save|delete)\b/i;

export function rotuloQueGrava(rotulo: string): boolean {
	return ROTULO_QUE_GRAVA.test(rotulo);
}
