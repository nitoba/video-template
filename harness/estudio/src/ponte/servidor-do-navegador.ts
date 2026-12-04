/**
 * Expõe ao pi o navegador da aba Produto: o mesmo que o humano vê (e onde ele faz o login e o 2FA). A ferramenta `tela_capturar`
 * do pi fala com este servidor local (127.0.0.1, token aleatório) pelo protocolo de harness/navegador, e enquanto captura a aba
 * mostra o véu "pi capturando 3 de 6". O endereço e o token vão ao pi em `HARNESS_NAVEGADOR` e `HARNESS_NAVEGADOR_TOKEN`.
 *
 * Sem painel de pé (a aba Produto nunca foi montada), os pedidos falham com `sem-navegador` e a ferramenta pede que se abra a aba.
 */
import {criarFonteDeNavegador, type OpcoesDaFonte} from '../../../navegador/fonte';
import {ErroDoNavegadorDeCaptura, VARIAVEL_DO_NAVEGADOR, VARIAVEL_DO_TOKEN_DO_NAVEGADOR, type NavegadorDeCaptura} from '../../../navegador/protocolo';
import {servirNavegador} from '../../../navegador/servidor';
import type {ControladorDoPainel} from '../componentes/midia/controlador-do-painel';
import {painelRegistrado} from '../componentes/midia/registro-do-painel';

const SEM_PAINEL = 'O painel do produto não está aberto no Estúdio: abra o vídeo e a aba Produto, e tente de novo.';

/** Por que o painel não abriu o navegador, no vocabulário da ferramenta. */
function erroDaFase(c: ControladorDoPainel): ErroDoNavegadorDeCaptura {
	const {fase, mensagem} = c.ler();
	if (fase === 'servidor-fora') return new ErroDoNavegadorDeCaptura('servidor-fora', mensagem ?? 'O servidor do produto não respondeu.');
	if (fase === 'navegador-ausente' || fase === 'baixando') return new ErroDoNavegadorDeCaptura('navegador-ausente', 'O navegador de captura não está instalado.');
	if (fase === 'travou') return new ErroDoNavegadorDeCaptura('travou', mensagem ?? 'O navegador de captura parou.');
	return new ErroDoNavegadorDeCaptura('erro', mensagem ?? `O painel do produto não abriu (${fase}).`);
}

/**
 * O navegador de captura sobre o painel que `obter` devolve na hora de cada pedido. O login do produto (`entrar`) é digitado aqui, neste
 * processo, com o que está em `~/.config/video-harness/produto.json`: o pi só recebe se entrou, nunca a senha. `login` troca de onde
 * vem a credencial (os testes).
 */
export function navegadorDoPainel(obter: () => ControladorDoPainel | null = painelRegistrado, login: Pick<OpcoesDaFonte, 'credencial' | 'esperaDoLoginMs'> = {}): NavegadorDeCaptura {
	const painel = (): ControladorDoPainel => {
		const c = obter();
		if (!c) throw new ErroDoNavegadorDeCaptura('sem-navegador', SEM_PAINEL);
		return c;
	};
	return criarFonteDeNavegador({
		origem: 'estudio',
		pagina: () => obter()?.navegador ?? null,
		abrir: async (url) => {
			const c = painel();
			await c.definirModoCaptura(true); // o painel nasce já com o bloqueio ligado, e o humano pode tê-lo desligado
			await c.abrir(url);
			if (!c.navegador) throw erroDaFase(c);
		},
		definirModoCaptura: (ligado) => painel().definirModoCaptura(ligado),
		veu: (v) => obter()?.marcarCaptura(v),
		...login,
	});
}

export type NavegadorExposto = {
	/** O que o pi recebe no ambiente. */
	env: Record<string, string>;
	parar(): Promise<void>;
};

export async function exporNavegadorDoEstudio(obter: () => ControladorDoPainel | null = painelRegistrado, login: Pick<OpcoesDaFonte, 'credencial' | 'esperaDoLoginMs'> = {}): Promise<NavegadorExposto> {
	const servidor = await servirNavegador(navegadorDoPainel(obter, login));
	return {env: {[VARIAVEL_DO_NAVEGADOR]: servidor.endereco, [VARIAVEL_DO_TOKEN_DO_NAVEGADOR]: servidor.token}, parar: servidor.parar};
}
