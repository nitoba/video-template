/**
 * As operações de captura sobre uma página (`PaginaDeCaptura`): é aqui que mora o que o navegador de captura promete,
 * seja o do Estúdio, seja o headless do terminal. Quem muda de um para o outro é só de onde vem a página.
 *
 * O que esta camada garante, e a ferramenta não precisa repetir:
 * - nada é clicado nem capturado com o modo captura (bloqueio de escrita) desligado;
 * - um clique que grava dados (envio de formulário, "Salvar", "Ligar"...) é recusado antes de sair;
 * - uma página que pede senha ou código não é capturada; quem digita o login é `entrar`, aqui dentro, com o que está em
 *   `produto.json`, e o agente nunca vê a senha;
 * - a captura só sai com nenhum original sobrando no DOM, conferido imediatamente antes e logo depois da imagem.
 */
import {CAMINHOS_DE_AUTENTICACAO, normalizarUrl, type LiberacaoDeEscrita} from './bloqueio';
import {buscarCodigo, idsDaCaixa, mailpitLocal, type Busca} from './codigo-por-email';
import {lerCredencial, semSegredos, type CredencialDoProduto, type LeituraDaCredencial} from './credenciais';
import {
	escolherCertificadora,
	slugDe,
	scriptDeAbreviar,
	scriptDeAceitarCookies,
	scriptDeAdiarAviso,
	scriptDeAvisoDoApp,
	scriptDeBusca,
	scriptDeClique,
	scriptDeConfirmarCertificadora,
	scriptDeEnviarLogin,
	scriptDeEscolherCertificadora,
	scriptDeEstado,
	scriptDeFecharAviso,
	scriptDeFixarIdioma,
	scriptDeMedida,
	scriptDeObservarLogin,
	scriptDePreencherCodigo,
	scriptDePreencherLogin,
	scriptDeRecarregada,
	scriptDeSessao,
	scriptDeSobras,
	scriptDeTrocarContexto,
	scriptDeValidarCodigo,
} from './pagina';
import {
	ErroDoNavegadorDeCaptura,
	pontoDaCaixa,
	rotuloQueGrava,
	type AlvoNaPagina,
	type Caixa,
	type EstadoDoNavegador,
	type Medida,
	type NavegadorDeCaptura,
	type Par,
	type PedidoDeCaptura,
	type ResultadoDaAbreviacao,
	type ResultadoDoLogin,
	type Tamanho,
	type Veu,
} from './protocolo';

/** O que a página (um `NavegadorDoProduto`) precisa oferecer. */
export interface PaginaDeCaptura {
	avaliar<T = unknown>(expressao: string): Promise<T>;
	clicar(x: number, y: number): Promise<void>;
	capturar(): Promise<Buffer>;
	/** Devolve o erro de rede (`net::ERR_CONNECTION_REFUSED`) ou `null`. */
	navegar(url: string): Promise<string | null>;
	definirTamanho(t: Tamanho): Promise<void>;
	definirModoCaptura(ligado: boolean): Promise<void>;
	/** Libera os POST de autenticação por cima do bloqueio de escrita (`null` restaura o bloqueio inteiro). Só `entrar` usa. */
	liberarEscrita(liberacao: LiberacaoDeEscrita | null): void;
	readonly modoCaptura: boolean;
	readonly largura: number;
	readonly altura: number;
	readonly escala: number;
	readonly bloqueios: readonly unknown[];
	readonly estaTravado: boolean;
}

export type OpcoesDaFonte = {
	origem: EstadoDoNavegador['origem'];
	/** A página de agora, ou `null` quando não há navegador aberto. */
	pagina(): PaginaDeCaptura | null;
	/** Abre o navegador no endereço quando ainda não há página (o Estúdio abre o painel). Lança `ErroDoNavegadorDeCaptura` se não abrir. */
	abrir?(url: string): Promise<void>;
	/** Liga ou desliga o bloqueio por um caminho que atualize também a tela (o Estúdio). Padrão: direto na página. */
	definirModoCaptura?(ligado: boolean): Promise<void>;
	veu?(veu: Veu | null): void;
	encerrar?(): Promise<void>;
	/** Espera, em ms, depois de um clique e antes de medir e capturar. Padrão 300. */
	respiroMs?: number;
	/** O login do produto que roda em `origem`. Padrão: `~/.config/video-harness/produto.json`. */
	credencial?: (origem: string) => LeituraDaCredencial;
	/** Quanto esperar o produto concluir o login (senha, escolha da certificadora e código), em ms. Padrão 60 s. */
	esperaDoLoginMs?: number;
	/** O `fetch` com que se lê o Mailpit (testes). */
	buscaDoMailpit?: Busca;
	/** Quanto esperar o e-mail do código chegar ao Mailpit, em ms. Padrão 20 s. */
	esperaDoCodigoMs?: number;
	/** Quanto esperar o produto aceitar o código digitado, em ms. Padrão 10 s. */
	esperaDaValidacaoMs?: number;
};

const dorme = (ms: number) => new Promise<void>((resolver) => setTimeout(resolver, ms));

const comoErro = (r: unknown): string | undefined => (typeof r === 'object' && r !== null && 'erro' in r ? String((r as {erro: unknown}).erro) : undefined);

function validarAlvo(alvo: AlvoNaPagina, onde: string): void {
	const temSeletor = typeof alvo.seletor === 'string' && alvo.seletor.trim() !== '';
	const temTexto = typeof alvo.texto === 'string' && alvo.texto.trim() !== '';
	if (temSeletor === temTexto) throw new ErroDoNavegadorDeCaptura('invalido', `${onde}: passe o seletor ou o texto do elemento (um dos dois).`);
}

function validarPares(pares: Par[]): void {
	for (const p of pares) {
		if (typeof p.de !== 'string' || p.de.trim() === '') throw new ErroDoNavegadorDeCaptura('invalido', 'Uma abreviação sem o texto original (`de`).');
		if (typeof p.para !== 'string') throw new ErroDoNavegadorDeCaptura('invalido', 'Uma abreviação sem o texto novo (`para`).');
		if (p.de === p.para) throw new ErroDoNavegadorDeCaptura('invalido', 'Uma abreviação cujo `para` é igual ao `de` não abrevia nada.');
	}
}

export function criarFonteDeNavegador(o: OpcoesDaFonte): NavegadorDeCaptura {
	const respiro = o.respiroMs ?? 300;
	const credencialDe = o.credencial ?? ((origem: string) => lerCredencial(origem));
	const esperaDoLogin = o.esperaDoLoginMs ?? 60_000;

	const exigirPagina = (): PaginaDeCaptura => {
		const p = o.pagina();
		if (!p) throw new ErroDoNavegadorDeCaptura('sem-navegador', o.origem === 'estudio' ? 'O navegador do Estúdio não está aberto: abra a aba Produto.' : 'O navegador de captura não está aberto.');
		if (p.estaTravado) throw new ErroDoNavegadorDeCaptura('travou', 'O navegador de captura parou. No Estúdio, reabra a aba Produto.');
		return p;
	};
	const exigirCaptura = (p: PaginaDeCaptura, para: string): void => {
		if (!p.modoCaptura) throw new ErroDoNavegadorDeCaptura('modo-captura', `O modo captura (bloqueio de escrita) está desligado, e sem ele não dá para ${para}. Ligue-o com modoCaptura(true).`);
	};
	const avaliar = async <T>(p: PaginaDeCaptura, script: string): Promise<T> => {
		const r = await p.avaliar<T | {erro: string}>(script);
		const erro = comoErro(r);
		if (erro) throw new ErroDoNavegadorDeCaptura('erro', `A página recusou o script: ${erro}`);
		return r as T;
	};

	const irPara = async (p: PaginaDeCaptura, destino: string): Promise<void> => {
		const erro = await p.navegar(destino);
		if (!erro) return;
		const fora = /ERR_CONNECTION_REFUSED|ERR_NAME_NOT_RESOLVED|ERR_ADDRESS_UNREACHABLE|ERR_CONNECTION_TIMED_OUT/.test(erro);
		throw new ErroDoNavegadorDeCaptura(fora ? 'servidor-fora' : 'erro', fora ? `O servidor em ${destino} não respondeu (${erro}).` : `Não abriu ${destino}: ${erro}`);
	};

	/**
	 * Uma SPA só redireciona para o login depois de subir (a guarda de rota roda depois do carregamento): o estado logo depois de
	 * navegar ainda é o da rota pedida. Espera a URL e o "pede login" ficarem iguais por um instante (no máximo 4 s).
	 */
	const assentar = async (p: PaginaDeCaptura): Promise<void> => {
		const calma = respiro * 2;
		const limite = Date.now() + 4000;
		let anterior = '';
		let desde = Date.now();
		let semLeitura = 0;
		for (;;) {
			const lido = await p.avaliar<{url: string; login: boolean} | {erro: string}>(scriptDeEstado()).catch(() => undefined);
			const agora = lido && !comoErro(lido) ? JSON.stringify([(lido as {url: string}).url, (lido as {login: boolean}).login]) : '';
			if (agora === '' && ++semLeitura >= 3) return; // a página não responde: quem vem depois dá o erro certo
			if (agora !== anterior) [anterior, desde] = [agora, Date.now()];
			if (agora !== '' && Date.now() - desde >= calma) return;
			if (Date.now() >= limite) return;
			await dorme(Math.max(Math.min(respiro / 2, 150), 10));
		}
	};

	const estado = async (): Promise<EstadoDoNavegador> => {
		const p = o.pagina();
		const tamanho = p ? {largura: p.largura, altura: p.altura} : {largura: 0, altura: 0};
		if (!p || p.estaTravado) {
			return {aberto: false, url: '', titulo: '', loginPendente: false, modoCaptura: p?.modoCaptura ?? true, origem: o.origem, tamanho, escala: p?.escala ?? 2, bloqueios: p?.bloqueios.length ?? 0};
		}
		const lido = await avaliar<{url: string; titulo: string; login: boolean}>(p, scriptDeEstado());
		return {aberto: true, url: lido.url, titulo: lido.titulo, loginPendente: lido.login, modoCaptura: p.modoCaptura, origem: o.origem, tamanho, escala: p.escala, bloqueios: p.bloqueios.length};
	};

	const sobras = async (p: PaginaDeCaptura, pares: Par[]): Promise<ResultadoDaAbreviacao['sobrou']> =>
		pares.length === 0 ? [] : (await avaliar<{sobrou: ResultadoDaAbreviacao['sobrou']}>(p, scriptDeSobras(pares))).sobrou;

	const abreviar = async (p: PaginaDeCaptura, pares: Par[]): Promise<ResultadoDaAbreviacao> => {
		validarPares(pares);
		if (pares.length === 0) return {trocas: 0, sobrou: []};
		const {trocas} = await avaliar<{trocas: number}>(p, scriptDeAbreviar(pares));
		return {trocas, sobrou: await sobras(p, pares)};
	};

	const recusarSobras = (r: ResultadoDaAbreviacao, quando: string): void => {
		if (r.sobrou.length === 0) return;
		const lista = r.sobrou.slice(0, 5).map((s) => `"${s.de}" em ${s.onde}`);
		throw new ErroDoNavegadorDeCaptura(
			'sobrou-original',
			`${quando}, ${r.sobrou.length === 1 ? 'ainda aparece o original' : `ainda aparecem ${r.sobrou.length} originais`}: ${lista.join('; ')}${r.sobrou.length > 5 ? '; ...' : ''}. Nada foi capturado. Confira o texto exato (maiúsculas, espaços) ou o que renderiza de novo por cima.`,
		);
	};


	/** A interface em português: a preferência é do `localStorage` do web, e o app a lê ao subir, então a página recarrega (uma vez). */
	const garantirIdioma = async (p: PaginaDeCaptura): Promise<void> => {
		const r = await p.avaliar<{recarregou: boolean} | {erro: string}>(scriptDeFixarIdioma()).catch(() => undefined);
		if (!r || comoErro(r) || !(r as {recarregou: boolean}).recarregou) return;
		const limite = Date.now() + 15_000;
		await dorme(300);
		while (Date.now() < limite) {
			const l = await p.avaliar<{pronto: boolean} | {erro: string}>(scriptDeRecarregada()).catch(() => undefined);
			if (l && !comoErro(l) && (l as {pronto: boolean}).pronto) break;
			await dorme(150);
		}
		await assentar(p);
	};

	type Segredos = {email: string; senha: string; codigo?: string};

	/**
	 * O cartão "Proteja sua conta com um app autenticador" cobriria a captura. Se aparecer, clica "Lembrar em 7 dias" (o produto o
	 * esconde e manda o `POST /auth/me/mfa/totp/reminder/snooze`: só um adiamento na conta de captura, e a escrita de `/auth/` ainda
	 * está liberada), espera o cartão sumir e deixa o POST sair. Se não sumir, tenta o X. Nunca clica "Configurar agora". Não
	 * falha: o que não der para fechar fica como está e a captura segue.
	 */
	const dispensarAviso = async (p: PaginaDeCaptura): Promise<void> => {
		type Aviso = {visivel: boolean; host: boolean; idadeMs: number};
		const ler = async (): Promise<Aviso | undefined> => {
			const r = await p.avaliar<Aviso | {erro: string}>(scriptDeAvisoDoApp()).catch(() => undefined);
			return r && !comoErro(r) ? (r as Aviso) : undefined;
		};
		const clicar = async (script: string): Promise<boolean> => ((await p.avaliar<{clicou: boolean} | {erro: string}>(script).catch(() => undefined)) as {clicou?: boolean} | undefined)?.clicou === true;
		const sumiu = async (ms: number): Promise<boolean> => {
			const limite = Date.now() + ms;
			for (;;) {
				const a = await ler();
				if (!a || !a.visivel) return true;
				if (Date.now() >= limite) return false;
				await dorme(100);
			}
		};
		const inicio = Date.now();
		for (;;) {
			const a = await ler();
			if (!a) return;
			if (a.visivel) break;
			// o cartão nasce 1,5 s depois de o painel montar (mais o carregamento do status); fora do painel não há o que esperar
			if (a.host ? a.idadeMs >= 3500 : Date.now() - inicio >= 1500) return;
			if (Date.now() - inicio >= 9000) return;
			await dorme(Math.max(Math.min(respiro / 2, 150), 10));
		}
		for (const script of [scriptDeAdiarAviso(), scriptDeFecharAviso()]) {
			if (!(await clicar(script))) continue;
			const fechou = await sumiu(2000);
			await dorme(Math.min(respiro * 2, 500)); // o POST sai depois de o cartão sumir: a escrita de /auth/ tem de seguir liberada
			if (fechou) return;
		}
	};
	const lista = (nomes: string[]): string => (nomes.length > 12 ? `${nomes.slice(0, 12).join(', ')} (e mais ${nomes.length - 12})` : nomes.join(', '));

	/**
	 * Põe a sessão do produto na certificadora `alvo` (nome ou slug; sem alvo, qualquer uma serve), passo a passo, com um envio de senha
	 * e uma tentativa de código: se o produto recusar, devolve o motivo e para (não repete, para não bloquear a conta).
	 * - sessão na certificadora certa: nada se faz;
	 * - sessão em outra: a troca de contexto do próprio produto (clica o nome da certificadora na barra) leva à lista, e a escolha segue;
	 * - sem sessão: abre o login, digita, envia e escolhe na lista (se o produto a mostra).
	 * Se o produto pede o código por e-mail, o Mailpit local o entrega. Dentro daqui moram o e-mail, a senha e o código; nada que sai
	 * (resultado ou erro) os carrega.
	 */
	const entrarComLogin = async (p: PaginaDeCaptura, cred: CredencialDoProduto, origem: string, alvo: string | undefined, segredos: Segredos): Promise<ResultadoDoLogin> => {
		const falhou = async (motivo: string): Promise<ResultadoDoLogin> => ({entrou: false, url: (await estado().catch(() => undefined))?.url ?? '', motivo: semSegredos(motivo, segredos)});
		const lido = <T>(r: T | {erro: string}): T | undefined => (comoErro(r) ? undefined : (r as T));
		const ver = async <T>(script: string): Promise<T | undefined> => lido(await p.avaliar<T | {erro: string}>(script));
		type Sessao = {emLogin: boolean; certificadora: {nome: string; slug: string} | null; idioma: string | null};
		const sessao = () => ver<Sessao>(scriptDeSessao());
		const certaPara = (c: Sessao['certificadora']): boolean => !!c && (alvo === undefined || 'nome' in escolherCertificadora(alvo, [c.nome]) || (c.slug !== '' && slugDe(alvo) === c.slug));
		const pronto = async (c: Sessao['certificadora']): Promise<ResultadoDoLogin> => {
			await garantirIdioma(p);
			await dispensarAviso(p);
			return {entrou: true, url: (await estado()).url, ...(c && {certificadora: c.nome})};
		};

		// A sessão que já existe: se está na certificadora certa, não há nada a fazer; se não, a troca de contexto começa daqui.
		let trocando = false;
		const atual = (await estado()).url.startsWith(origem) ? await sessao() : undefined;
		if (atual && !atual.emLogin && atual.certificadora) {
			if (certaPara(atual.certificadora)) return pronto(atual.certificadora);
			const clique = await ver<{clicou: boolean}>(scriptDeTrocarContexto());
			if (!clique?.clicou) return falhou('a sessão está em outra certificadora e não achei o nome da certificadora na barra do produto para trocar (a tela aberta não tem a barra?)');
			trocando = true;
		} else {
			await irPara(p, new URL(cred.login, origem).href);
			await garantirIdioma(p);
		}

		const limite = Date.now() + esperaDoLogin;
		let enviou = false;
		let escolheu = false;
		let confirmou = false;
		let idsAntes: Set<string> | undefined;
		let enviadoEm = 0;
		let codigoEm = 0;
		let listaVistaEm = 0;
		while (Date.now() < limite) {
			const s = await ver<{emLogin: boolean; selecao: boolean; senha: boolean; email: boolean; codigo: boolean; pedeCodigo: boolean; aceitar: boolean; dialogoEmail: boolean; dialogoOutro: boolean}>(scriptDeObservarLogin());
			if (s) {
				if (s.dialogoOutro || s.codigo || (!s.dialogoEmail && (enviou || escolheu) && s.pedeCodigo)) {
					return falhou('o produto pede um código que não vem por e-mail (aplicativo autenticador ou outro método de duas etapas), e o harness não o digita: peça à pessoa para entrar na aba Produto do Estúdio');
				}
				if (s.dialogoEmail) {
					if (codigoEm === 0) {
						if (!cred.mailpit) return falhou('o produto pede o código de verificação por e-mail, e o login cadastrado não tem "mailpit": cadastre o endereço do Mailpit local ou peça à pessoa para entrar na aba Produto do Estúdio');
						if (!mailpitLocal(cred.mailpit)) return falhou('o Mailpit cadastrado não é local (só localhost ou 127.0.0.1 é aceito para ler o código)');
						codigoEm = Date.now();
						const r = await buscarCodigo({mailpit: cred.mailpit, email: cred.email, idsAntes: idsAntes ?? new Set(), enviadoEm: enviadoEm || codigoEm - 30_000, busca: o.buscaDoMailpit, esperaMs: o.esperaDoCodigoMs});
						if (!r.ok) return falhou(r.motivo);
						segredos.codigo = r.codigo;
						const campos = await ver<{preencheu: boolean}>(scriptDePreencherCodigo(r.codigo));
						if (!campos?.preencheu) return falhou('não consegui digitar o código de verificação no diálogo do produto');
						const envio = await ver<{achou: boolean; desabilitado?: boolean}>(scriptDeValidarCodigo());
						if (!envio?.achou || envio.desabilitado) return falhou('o diálogo do código de verificação não deixou validar (botão ausente ou desabilitado)');
						codigoEm = Date.now();
					} else if (Date.now() - codigoEm > (o.esperaDaValidacaoMs ?? 10_000)) {
						return falhou('o produto não aceitou o código de verificação lido do Mailpit (código recusado ou expirado)');
					}
				} else if (s.aceitar) {
					await ver(scriptDeAceitarCookies());
				} else if (s.selecao) {
					listaVistaEm ||= Date.now();
					if (!escolheu) {
						const alvoDaLista = alvo ?? cred.certificadora;
						if (!alvoDaLista) return falhou('o produto mostra a lista de certificadoras, e nem a captura nem o login cadastrado dizem qual escolher');
						const r = await ver<{estado: 'clicou' | 'aguardando' | 'nenhuma' | 'ambigua'; nomes?: string[]}>(scriptDeEscolherCertificadora(alvoDaLista));
						if (r?.estado === 'clicou') escolheu = true;
						else if (r?.estado === 'nenhuma') return falhou(`não achei a certificadora "${alvoDaLista}" na lista do produto (nome exato ou slug). Disponíveis: ${lista(r.nomes ?? [])}`);
						else if (r?.estado === 'ambigua') return falhou(`mais de uma certificadora casa com "${alvoDaLista}": ${lista(r.nomes ?? [])}. Use o nome completo`);
						else if (Date.now() - listaVistaEm > 20_000) return falhou('a lista de certificadoras do produto não carregou');
					} else if (!confirmou) {
						// O código é enviado ao e-mail quando este botão é clicado: o que já está na caixa não é o código novo.
						if (cred.mailpit && mailpitLocal(cred.mailpit) && !idsAntes) idsAntes = await idsDaCaixa(cred.mailpit, cred.email, o.buscaDoMailpit);
						enviadoEm = Date.now();
						confirmou = (await ver<{clicou: boolean}>(scriptDeConfirmarCertificadora()))?.clicou === true;
					}
				} else if (!enviou && !trocando && s.senha && s.email) {
					const campos = await ver<{preencheu: boolean}>(scriptDePreencherLogin(cred.email, cred.senha));
					if (campos?.preencheu) {
						await dorme(Math.min(respiro, 150)); // o formulário reavalia o botão depois do último evento
						const envio = await ver<{achou: boolean; desabilitado?: boolean}>(scriptDeEnviarLogin());
						if (envio?.achou && !envio.desabilitado) enviou = true;
					}
				} else if (!s.emLogin) {
					// Fora do login: a sessão existe. Está na certificadora certa? Senão, a troca de contexto (uma vez).
					const c = await sessao();
					if (c && !c.emLogin && !c.certificadora && alvo === undefined) return pronto(null); // um produto sem certificadora no web
					if (c && !c.emLogin && c.certificadora) {
						if (certaPara(c.certificadora)) return pronto(c.certificadora);
						if (!trocando && !escolheu) {
							const clique = await ver<{clicou: boolean}>(scriptDeTrocarContexto());
							if (clique?.clicou) trocando = true;
							else return falhou('a sessão entrou em outra certificadora e não achei o nome da certificadora na barra do produto para trocar');
						}
					}
				}
			}
			await dorme(250);
		}
		return falhou(
			enviou || escolheu
				? 'o produto não concluiu o login depois do envio (senha recusada, captcha ou um passo que o harness não conhece): peça à pessoa para entrar na aba Produto do Estúdio'
				: trocando
					? 'o produto não concluiu a troca de certificadora a tempo'
					: 'não achei o formulário de login na página (e-mail, senha e botão de entrar)',
		);
	};

	return {
		estado,

		async abrir(url) {
			const destino = normalizarUrl(url);
			const p = o.pagina();
			if (!p) {
				if (!o.abrir) throw new ErroDoNavegadorDeCaptura('sem-navegador', 'O navegador de captura não está aberto.');
				await o.abrir(destino);
				exigirPagina();
			} else {
				// o bloqueio de escrita vale desde a primeira requisição da página nova
				if (!p.modoCaptura) await (o.definirModoCaptura ? o.definirModoCaptura(true) : p.definirModoCaptura(true));
				if (p.estaTravado) throw new ErroDoNavegadorDeCaptura('travou', 'O navegador de captura parou. No Estúdio, reabra a aba Produto.');
				await irPara(p, destino);
			}
			await assentar(exigirPagina());
			return estado();
		},

		async modoCaptura(ligado) {
			const p = exigirPagina();
			await (o.definirModoCaptura ? o.definirModoCaptura(ligado) : p.definirModoCaptura(ligado));
			return estado();
		},

		async entrar(url, certificadora) {
			const p = exigirPagina();
			exigirCaptura(p, 'entrar no produto');
			const alvo = url ?? (await estado()).url;
			let origem: string;
			try {
				origem = new URL(normalizarUrl(alvo)).origin;
			} catch {
				throw new ErroDoNavegadorDeCaptura('invalido', 'entrar: o endereço do produto não é uma URL.');
			}
			const leitura = credencialDe(origem);
			if (!leitura.ok) return {entrou: false, url: (await estado()).url, motivo: leitura.motivo, semCredencial: true};
			// Só os POST de /auth/ do produto passam por cima do bloqueio de escrita, e só enquanto o login roda.
			p.liberarEscrita({host: new URL(origem).hostname, caminhos: CAMINHOS_DE_AUTENTICACAO});
			const segredos: Segredos = {email: leitura.credencial.email, senha: leitura.credencial.senha}; // o código entra aqui quando é lido
			try {
				return await entrarComLogin(p, leitura.credencial, origem, certificadora?.trim() || leitura.credencial.certificadora, segredos);
			} catch (erro) {
				if (erro instanceof ErroDoNavegadorDeCaptura && ['servidor-fora', 'travou', 'sem-navegador'].includes(erro.codigo)) throw new ErroDoNavegadorDeCaptura(erro.codigo, semSegredos(erro.message, segredos));
				return {entrou: false, url: '', motivo: semSegredos(`o login falhou: ${erro instanceof Error ? erro.message : String(erro)}`, segredos)};
			} finally {
				p.liberarEscrita(null);
			}
		},

		async esperar(alvo, ms = 8000) {
			validarAlvo(alvo, 'esperar');
			const p = exigirPagina();
			const limite = Date.now() + Math.max(ms, 0);
			for (;;) {
				if ((await avaliar<{achou: boolean}>(p, scriptDeBusca(alvo))).achou) return true;
				if (Date.now() >= limite) return false;
				await dorme(100);
			}
		},

		async clicar(alvo) {
			validarAlvo(alvo, 'clicar');
			const p = exigirPagina();
			exigirCaptura(p, 'clicar');
			const r = await avaliar<{achou: boolean; x: number; y: number; rotulo: string; envio: boolean; coberto: boolean}>(p, scriptDeClique(alvo));
			const nome = alvo.seletor ?? `"${alvo.texto}"`;
			if (!r.achou) throw new ErroDoNavegadorDeCaptura('alvo-nao-achado', `Não achei ${nome} visível na página para clicar.`);
			if (r.envio || rotuloQueGrava(r.rotulo)) {
				throw new ErroDoNavegadorDeCaptura(
					'acao-que-grava',
					`Não cliquei em ${nome} ("${r.rotulo}"): parece uma ação que grava dados, e a captura só navega. Chegue à tela pela URL, ou capture o estado de antes do clique.`,
				);
			}
			if (r.coberto) throw new ErroDoNavegadorDeCaptura('alvo-nao-achado', `${nome} está coberto por outro elemento (um diálogo ou menu aberto?); feche-o antes.`);
			await p.clicar(r.x, r.y);
			await dorme(respiro);
			return {x: r.x, y: r.y, rotulo: r.rotulo};
		},

		async abreviar(pares) {
			return abreviar(exigirPagina(), pares);
		},

		async medir(alvos) {
			for (const a of alvos) validarAlvo(a.alvo, `medir ${a.nome}`);
			const p = exigirPagina();
			const {medidas} = await avaliar<{medidas: {nome: string; achou: boolean; caixa?: Caixa; dentro?: boolean}[]}>(p, scriptDeMedida(alvos));
			const faltam = medidas.filter((m) => !m.achou).map((m) => m.nome);
			if (faltam.length) throw new ErroDoNavegadorDeCaptura('alvo-nao-achado', `Não achei na página: ${faltam.join(', ')}.`);
			return medidas.map((m): Medida => ({nome: m.nome, caixa: m.caixa!, ponto: pontoDaCaixa(m.caixa!), dentro: m.dentro === true}));
		},

		async capturar(pedido) {
			const p = exigirPagina();
			exigirCaptura(p, 'capturar');
			const lido = await estado();
			if (lido.loginPendente) throw new ErroDoNavegadorDeCaptura('login', `A página pede login (${lido.url}). Quem entra é a operação entrar (com o login cadastrado) ou o humano: faça o login e capture de novo.`);

			const antes = {largura: p.largura, altura: p.altura};
			const muda = pedido.tamanho && (pedido.tamanho.largura !== antes.largura || pedido.tamanho.altura !== antes.altura);
			if (muda) {
				await p.definirTamanho(pedido.tamanho!);
				await dorme(respiro);
			}
			try {
				const primeira = await abreviar(p, pedido.pares);
				recusarSobras(primeira, 'Antes da captura');
				await dorme(Math.min(respiro, 150));
				const segunda = await abreviar(p, pedido.pares); // um framework que repinta nesse meio-tempo devolve o original
				recusarSobras(segunda, 'Logo antes da captura');
				const png = await p.capturar();
				recusarSobras({trocas: 0, sobrou: await sobras(p, pedido.pares)}, 'Logo depois da captura');
				return {png, tamanho: {largura: p.largura, altura: p.altura}, escala: p.escala, url: lido.url, trocas: primeira.trocas + segunda.trocas};
			} finally {
				if (muda) await p.definirTamanho(antes).catch(() => {});
			}
		},

		async veu(v) {
			o.veu?.(v);
		},

		async encerrar() {
			await o.encerrar?.();
		},
	};
}
