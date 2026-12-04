/**
 * O que roda DENTRO da página capturada: expressões para o `Runtime.evaluate`, em JavaScript puro numa string (a página não
 * tem o nosso transpilador). Cada uma devolve um objeto simples ou `{erro}`. A troca de texto e a conferência de sobras são
 * funções pequenas e puras, e o teste as roda em Node com o mesmo código que vai à página.
 */
import type {AlvoNaPagina, Par} from './protocolo';

/**
 * `criarTroca(pares)(texto)` troca todos os `de` pelo `para`, numa passada só (o `para` de um par não é trocado de novo por outro);
 * `criarRestos(pares)(texto)` lista os `de` que ainda aparecem, ignorando o que é só o `para` (que pode conter o `de`: "Silva" → "Silva S.").
 */
const FONTE_DAS_FUNCOES_DE_TEXTO = String.raw`
const escapar = (s) => s.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&');
const criarTroca = (pares) => {
  const ativos = pares.filter((p) => p.de);
  if (!ativos.length) return (t) => t;
  const mapa = new Map(ativos.map((p) => [p.de, p.para]));
  const regra = new RegExp(ativos.map((p) => p.de).sort((a, b) => b.length - a.length).map(escapar).join('|'), 'g');
  return (t) => t.replace(regra, (achado) => mapa.get(achado));
};
const criarRestos = (pares) => {
  const ativos = pares.filter((p) => p.de);
  return (t) => {
    let limpo = t;
    for (const p of ativos) if (p.para) limpo = limpo.split(p.para).join('');
    return ativos.filter((p) => limpo.includes(p.de)).map((p) => p.de);
  };
};
`;

/**
 * Casar o que a pessoa pediu com uma certificadora: o nome exato (sem acento nem caixa, espaços colapsados) ou o slug
 * (o nome sem acento, em minúsculas, com tudo o que não é letra ou número virado "-": "ATER - JBS" é "ater-jbs").
 * Nunca por parte do nome: "agro" não escolhe "Agro Plus". Mais de um casamento (dois nomes com o mesmo slug) é ambíguo.
 */
const FONTE_DAS_CERTIFICADORAS = String.raw`
const normalizarNome = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const slugDe = (t) => normalizarNome(t).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const casaComCertificadora = (pedido, nome) => normalizarNome(pedido) === normalizarNome(nome) || (slugDe(pedido) !== '' && slugDe(pedido) === slugDe(nome));
const escolherCertificadora = (pedido, nomes) => {
  const unicos = [...new Set(nomes)];
  const exatos = unicos.filter((n) => normalizarNome(n) === normalizarNome(pedido));
  const achados = exatos.length ? exatos : unicos.filter((n) => casaComCertificadora(pedido, n));
  if (achados.length === 1) return { nome: achados[0] };
  return { erro: achados.length ? 'ambigua' : 'nenhuma', nomes: achados.length ? achados : unicos };
};
`;

const AJUDANTES = String.raw`
${FONTE_DAS_FUNCOES_DE_TEXTO}
${FONTE_DAS_CERTIFICADORAS}
const normalizar = (t) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim();
const visivel = (el) => {
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) !== 0;
};
const textoDe = (el) => normalizar(el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent);
const area = (el) => { const r = el.getBoundingClientRect(); return r.width * r.height; };
const localizar = (alvo) => {
  if (alvo.seletor) return [...document.querySelectorAll(alvo.seletor)].find(visivel) || null;
  const q = normalizar(alvo.texto);
  if (!q) return null;
  let exato = null, parcial = null;
  for (const el of document.querySelectorAll('body *')) {
    if (!visivel(el)) continue;
    const t = textoDe(el);
    if (t === q) { if (!exato || area(el) < area(exato)) exato = el; }
    else if (t.includes(q)) { if (!parcial || area(el) < area(parcial)) parcial = el; }
  }
  return exato || parcial;
};
const paraCada = (aoTexto, aoCampo) => {
  const visitar = (raiz) => {
    const andador = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    for (let n = andador.nextNode(); n; n = andador.nextNode()) {
      if (n.nodeType === 3) {
        const p = n.parentElement;
        if (!p || !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName)) aoTexto(n);
      } else {
        if (n.shadowRoot) visitar(n.shadowRoot);
        if ((n.tagName === 'INPUT' && n.type !== 'password') || n.tagName === 'TEXTAREA') aoCampo(n);
      }
    }
  };
  visitar(document);
};
const CODIGO = 'input[autocomplete="one-time-code"], input[name*="otp" i], input[name*="2fa" i], input[name*="codigo" i], input[name*="token" i]';
const ROTA_DE_LOGIN = /(^|[\/#])(login|signin|sign-in|entrar|autenticar)(\/|\?|#|$)/i;
`;

const rodar = (corpo: string): string => `(() => { ${AJUDANTES} try { ${corpo} } catch (e) { return { erro: String((e && e.message) || e) }; } })()`;
/** Como `rodar`, para um corpo que espera (`await`): o `Runtime.evaluate` aguarda a promessa. */
const rodarAsync = (corpo: string): string => `(async () => { ${AJUDANTES} const esperar = (ms) => new Promise((r) => setTimeout(r, ms)); try { ${corpo} } catch (e) { return { erro: String((e && e.message) || e) }; } })()`;
const json = (v: unknown): string => JSON.stringify(v);

/** `{url, titulo, login}`: a página pede senha, código de verificação ou está numa rota de login. */
export const scriptDeEstado = (): string =>
	rodar(`
	const senha = [...document.querySelectorAll('input[type=password]')].some(visivel);
	const codigo = !!document.querySelector(CODIGO);
	return { url: location.href, titulo: document.title, login: senha || codigo || ROTA_DE_LOGIN.test(location.pathname + location.hash) };`);

/** `{achou}`. */
export const scriptDeBusca = (alvo: AlvoNaPagina): string => rodar(`return { achou: !!localizar(${json(alvo)}) };`);

/**
 * Rola até o alvo e devolve onde clicar: `{achou, x, y, rotulo, envio, coberto}`. `envio` é um botão que envia formulário que não é GET;
 * `coberto`, que outro elemento está por cima do centro.
 */
export const scriptDeClique = (alvo: AlvoNaPagina): string =>
	rodar(`
	const el = localizar(${json(alvo)});
	if (!el) return { achou: false };
	el.scrollIntoView({ block: 'center', inline: 'center' });
	const r = el.getBoundingClientRect();
	const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
	const topo = document.elementFromPoint(x, y);
	const coberto = !(topo && (el === topo || el.contains(topo) || topo.contains(el)));
	const botao = el.closest('button, input');
	const envia = !!botao && botao.matches('button:not([type]), button[type=submit], input[type=submit], input[type=image]') && !!botao.form && String(botao.form.method || 'get').toLowerCase() !== 'get';
	return { achou: true, x, y, rotulo: textoDe(el).slice(0, 80), envio: envia, coberto };`);

/** `{trocas}`: troca nos nós de texto, no `value` e no `placeholder` dos campos (shadow roots abertos incluídos). Não dispara evento nenhum. */
export const scriptDeAbreviar = (pares: Par[]): string =>
	rodar(`
	const troca = criarTroca(${json(pares)});
	let trocas = 0;
	paraCada(
		(n) => { const novo = troca(n.nodeValue); if (novo !== n.nodeValue) { n.nodeValue = novo; trocas++; } },
		(c) => {
			const v = troca(c.value); if (v !== c.value) { c.value = v; trocas++; }
			const ph = c.getAttribute('placeholder');
			if (ph) { const novo = troca(ph); if (novo !== ph) { c.setAttribute('placeholder', novo); trocas++; } }
		},
	);
	return { trocas };`);

/** `{sobrou: [{de, onde}]}`: o que ainda mostra o original. `onde` descreve o lugar e não repete o texto. */
export const scriptDeSobras = (pares: Par[]): string =>
	rodar(`
	const restos = criarRestos(${json(pares)});
	const sobrou = [];
	const achar = (texto, onde) => { for (const de of restos(texto)) sobrou.push({ de, onde }); };
	paraCada(
		(n) => achar(n.nodeValue, '<' + (n.parentElement ? n.parentElement.tagName.toLowerCase() : 'raiz') + '> texto'),
		(c) => { achar(c.value, '<' + c.tagName.toLowerCase() + '> value'); achar(c.getAttribute('placeholder') || '', '<' + c.tagName.toLowerCase() + '> placeholder'); },
	);
	return { sobrou };`);

/** `{medidas: [{nome, achou, caixa?, dentro?}]}`. */
export const scriptDeMedida = (alvos: {nome: string; alvo: AlvoNaPagina}[]): string =>
	rodar(`
	const medidas = ${json(alvos)}.map(({ nome, alvo }) => {
		const el = localizar(alvo);
		if (!el) return { nome, achou: false };
		const r = el.getBoundingClientRect();
		const dentro = r.x >= 0 && r.y >= 0 && r.x + r.width <= window.innerWidth && r.y + r.height <= window.innerHeight;
		return { nome, achou: true, caixa: { x: r.x, y: r.y, largura: r.width, altura: r.height }, dentro };
	});
	return { medidas };`);

// O login: os únicos controles que o harness toca são o aceite de cookies, os campos e o envio do login e a certificadora.
// Cada script devolve só booleanos e rótulos curtos da interface; o que o agente poderia ler daqui nunca contém o que foi digitado.

const ROTULO_DE_ACEITE = String.raw`/^(aceitar|aceitar todos|aceitar cookies|accept|accept all|accept cookies)$/i`;
const ROTULO_DE_ENVIO = String.raw`/^(sign in|log in|login|entrar|acessar)$/i`;
const ROTULO_DE_CONFIRMACAO = String.raw`/^(enter|continue|continuar|confirm|confirmar|select|selecionar|acessar|entrar)$/i`;
const ROTULO_DE_VALIDACAO = String.raw`/^(validar|validate|verificar|verify|confirmar|confirm)$/i`;
const CAMPO_DE_EMAIL = 'input[type=email], input[autocomplete=username], input[name*=email i], input[formcontrolname*=email i]';
/** A chave do idioma do web: `LocalStorageKeyPrefix.SYSTEM` ("IBS_AGROTRACE_") + "lang". Só `PT`, `EN` e `ES` valem. */
const CHAVE_DO_IDIOMA = 'IBS_AGROTRACE_lang';
const CHAVE_DA_CERTIFICADORA = 'IBS_AGROTRACE_certificadora';

/**
 * `{emLogin, selecao, senha, email, codigo, pedeCodigo, aceitar, dialogoEmail, dialogoOutro}`: o que a tela de login mostra agora.
 * `selecao`: a lista de certificadoras (o `p-select` da escolha) está na tela. `dialogoEmail`: o diálogo do código por e-mail (um
 * envelope e os seis campos do código); `dialogoOutro`: qualquer outro diálogo aberto (app autenticador, escolha do método...).
 * `pedeCodigo` olha o texto da página (verificação em duas etapas) e só vale fora desses diálogos.
 */
export const scriptDeObservarLogin = (): string =>
	rodar(`/*entrar:observar*/
	const senha = [...document.querySelectorAll('input[type=password]')].some(visivel);
	const email = [...document.querySelectorAll(${json(CAMPO_DE_EMAIL)})].some(visivel);
	const codigo = [...document.querySelectorAll(CODIGO)].some(visivel);
	const dialogos = [...document.querySelectorAll('[role=dialog]')].filter(visivel);
	const dialogoEmail = dialogos.some((d) => !!d.querySelector('.pi-envelope') && [...d.querySelectorAll('.p-inputotp-input')].some(visivel));
	const dialogoOutro = dialogos.length > 0 && !dialogoEmail;
	const pedeCodigo = /c[oó]digo de verifica|verification code|two-factor|duas etapas|autenticador|authenticator/i.test(document.body ? document.body.innerText : '');
	const aceitar = [...document.querySelectorAll('button, a, [role=button]')].some((e) => visivel(e) && ${ROTULO_DE_ACEITE}.test(textoDe(e)));
	const selecao = [...document.querySelectorAll('p-select')].some(visivel);
	return { emLogin: senha || codigo || ROTA_DE_LOGIN.test(location.pathname + location.hash), selecao, senha, email, codigo, pedeCodigo, aceitar, dialogoEmail, dialogoOutro };`);

/** `{clicou}`: aceita o banner de cookies, se houver. */
export const scriptDeAceitarCookies = (): string =>
	rodar(`/*entrar:cookies*/
	const el = [...document.querySelectorAll('button, a, [role=button]')].find((e) => visivel(e) && ${ROTULO_DE_ACEITE}.test(textoDe(e)));
	if (!el) return { clicou: false };
	el.click();
	return { clicou: true };`);

/**
 * `{preencheu}`: escreve e-mail e senha nos campos como um teclado escreveria (setter nativo e eventos `input`/`change`, que o Angular
 * escuta). O resultado só diz se os campos ficaram com o valor, comparando dentro da página: nada do que foi escrito volta.
 */
export const scriptDePreencherLogin = (email: string, senha: string): string =>
	rodar(`/*entrar:preencher*/
	const ESCRITO = ${json({email, senha})};
	const campoDeEmail = [...document.querySelectorAll(${json(CAMPO_DE_EMAIL)})].find(visivel);
	const campoDeSenha = [...document.querySelectorAll('input[type=password]')].find(visivel);
	if (!campoDeEmail || !campoDeSenha) return { preencheu: false };
	const colocar = (campo, valor) => {
		campo.focus();
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(campo, valor);
		campo.dispatchEvent(new Event('input', { bubbles: true }));
		campo.dispatchEvent(new Event('change', { bubbles: true }));
		campo.dispatchEvent(new Event('blur'));
	};
	colocar(campoDeEmail, ESCRITO.email);
	colocar(campoDeSenha, ESCRITO.senha);
	return { preencheu: campoDeEmail.value === ESCRITO.email && campoDeSenha.value === ESCRITO.senha };`);

/** `{achou, desabilitado, rotulo}`: clica o botão de envio do formulário da senha ("Sign in", "Entrar"). */
export const scriptDeEnviarLogin = (): string =>
	rodar(`/*entrar:enviar*/
	const campoDeSenha = [...document.querySelectorAll('input[type=password]')].find(visivel);
	if (!campoDeSenha) return { achou: false };
	const botoes = [...(campoDeSenha.closest('form') || document).querySelectorAll('button, input[type=submit]')].filter(visivel);
	const alvo = botoes.find((b) => ${ROTULO_DE_ENVIO}.test(textoDe(b))) || botoes.find((b) => b.matches('[type=submit]'));
	if (!alvo) return { achou: false };
	if (alvo.disabled || alvo.getAttribute('aria-disabled') === 'true') return { achou: true, desabilitado: true, rotulo: textoDe(alvo).slice(0, 40) };
	alvo.click();
	return { achou: true, desabilitado: false, rotulo: textoDe(alvo).slice(0, 40) };`);

/**
 * Escolhe a certificadora na lista do produto (um `p-select` com filtro e rolagem virtual: só as linhas visíveis existem no DOM).
 * Abre a lista, rola por ela lendo o nome de cada linha (`aria-label`), casa `pedido` com um nome só (`escolherCertificadora`: nome
 * exato ou slug, nunca parte do nome), escreve o nome no filtro e clica a linha. Devolve:
 * - `{estado: 'clicou', nome}`; - `{estado: 'aguardando'}`: a lista ainda carrega, tente de novo;
 * - `{estado: 'nenhuma' | 'ambigua', nomes}`: nomes de certificadoras (nunca dado pessoal), para a mensagem de erro.
 */
export const scriptDeEscolherCertificadora = (pedido: string): string =>
	rodarAsync(`/*entrar:certificadora*/
	const sel = [...document.querySelectorAll('p-select')].find(visivel);
	if (!sel || sel.querySelector('[aria-disabled=true]')) return { estado: 'aguardando' };
	const lista = () => document.querySelector('.p-select-overlay');
	if (!lista()) { sel.click(); await esperar(400); }
	const rolagem = lista() && lista().querySelector('.p-virtualscroller');
	if (!rolagem) return { estado: 'aguardando' };
	const nomes = new Set();
	let total = 0;
	for (let topo = 0; topo <= rolagem.scrollHeight && topo < 100000; topo += 150) {
		rolagem.scrollTop = topo;
		await esperar(120);
		for (const li of lista().querySelectorAll('li[role=option]')) {
			nomes.add(li.getAttribute('aria-label') || '');
			total = Math.max(total, Number(li.getAttribute('aria-setsize')) || 0);
		}
	}
	rolagem.scrollTop = 0;
	if (nomes.size === 0 || nomes.size < total) return { estado: 'aguardando' };
	const r = escolherCertificadora(${json(pedido)}, [...nomes].filter(Boolean));
	if (r.erro) return { estado: r.erro, nomes: r.nomes };
	const filtro = lista().querySelector('.p-select-filter');
	if (filtro) {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(filtro, r.nome);
		filtro.dispatchEvent(new Event('input', { bubbles: true }));
		await esperar(400);
	}
	const linha = [...lista().querySelectorAll('li[role=option]')].find((li) => li.getAttribute('aria-label') === r.nome);
	if (!linha) return { estado: 'aguardando' };
	linha.click();
	return { estado: 'clicou', nome: r.nome };`);

/** `{clicou}`: o botão de confirmar da escolha ("Entrar", "Continuar"), se estiver habilitado (o produto o libera depois do captcha). */
export const scriptDeConfirmarCertificadora = (): string =>
	rodar(`/*entrar:confirmar*/
	const el = [...document.querySelectorAll('button, [role=button]')].find((e) => visivel(e) && !e.disabled && e.getAttribute('aria-disabled') !== 'true' && ${ROTULO_DE_CONFIRMACAO}.test(textoDe(e)));
	if (!el) return { clicou: false };
	el.click();
	return { clicou: true };`);

/**
 * `{emLogin, certificadora, idioma}` sem navegar: a rota é de login? qual certificadora a sessão do web tem ativa (nome e slug,
 * lidos do `localStorage` do próprio produto; nunca o resto do objeto), e em que idioma a interface está.
 */
export const scriptDeSessao = (): string =>
	rodar(`/*entrar:sessao*/
	const rota = location.pathname + location.hash;
	let certificadora = null;
	const bruto = localStorage.getItem(${json(CHAVE_DA_CERTIFICADORA)});
	if (bruto) { const c = JSON.parse(bruto); if (c && typeof c.nome === 'string') certificadora = { nome: c.nome, slug: typeof c.slug === 'string' ? c.slug : '' }; }
	return { emLogin: ROTA_DE_LOGIN.test(rota) || [...document.querySelectorAll('input[type=password]')].some(visivel), certificadora, idioma: localStorage.getItem(${json(CHAVE_DO_IDIOMA)}) };`);

/**
 * Deixa a interface em português: a preferência de idioma do web mora só no `localStorage` (`InternationalizationService`, chave
 * `lang`); nada vai ao servidor. O app lê a chave ao subir, então a página recarrega. `{recarregou}`.
 */
export const scriptDeFixarIdioma = (): string =>
	rodar(`/*entrar:idioma*/
	if (localStorage.getItem(${json(CHAVE_DO_IDIOMA)}) === 'PT') return { recarregou: false };
	localStorage.setItem(${json(CHAVE_DO_IDIOMA)}, 'PT');
	window.__harnessRecarregando = true;
	setTimeout(() => location.reload(), 0);
	return { recarregou: true };`);

/** `{pronto}`: a página terminou de recarregar (a marca de `scriptDeFixarIdioma` sumiu e o documento está completo). */
export const scriptDeRecarregada = (): string => rodar(`/*entrar:recarregada*/ return { pronto: !window.__harnessRecarregando && document.readyState === 'complete' };`);

/** `{clicou}`: o nome da certificadora na barra do produto, que inicia a troca de contexto (a mesma ação de uma pessoa). */
export const scriptDeTrocarContexto = (): string =>
	rodar(`/*entrar:trocar*/
	const el = [...document.querySelectorAll('app-certificadora-viewer .tw-cursor-pointer')].find(visivel);
	if (!el) return { clicou: false };
	el.click();
	return { clicou: true };`);

/**
 * `{preencheu}`: digita o código nos seis campos do diálogo, um dígito por campo (o `p-inputotp` escuta o `input` de cada um). Só
 * devolve se os campos ficaram com o código, comparando dentro da página.
 */
export const scriptDePreencherCodigo = (codigo: string): string =>
	rodarAsync(`/*entrar:codigo*/
	const escrito = ${json(codigo)};
	const campos = [...document.querySelectorAll('[role=dialog] .p-inputotp-input')].filter(visivel);
	if (campos.length !== escrito.length) return { preencheu: false };
	const colocar = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
	for (let i = 0; i < escrito.length; i++) {
		campos[i].focus();
		colocar.call(campos[i], escrito[i]);
		campos[i].dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: escrito[i] }));
		await esperar(60);
	}
	return { preencheu: campos.map((c) => c.value).join('') === escrito };`);

/** `{achou, desabilitado}`: o botão de validar do diálogo do código ("Validar", "Validate"). */
export const scriptDeValidarCodigo = (): string =>
	rodar(`/*entrar:validar*/
	const el = [...document.querySelectorAll('[role=dialog] button')].find((b) => visivel(b) && ${ROTULO_DE_VALIDACAO}.test(textoDe(b)));
	if (!el) return { achou: false };
	if (el.disabled || el.getAttribute('aria-disabled') === 'true') return { achou: true, desabilitado: true };
	el.click();
	return { achou: true, desabilitado: false };`);

const ROTULO_DE_ADIAR = String.raw`/^(lembrar em 7 dias|remind me in 7 days|recordar en 7 d[ií]as)$/i`;
const ROTULO_DE_FECHAR_AVISO = String.raw`/^(fechar aviso|dismiss notice|cerrar aviso)$/i`;
const CARTAO_DO_AVISO = 'section[aria-labelledby=totp-reminder-title]';

/**
 * `{visivel, host, idadeMs}`: o cartão "Proteja sua conta com um app autenticador" (`app-totp-reminder`) está na tela? Ele só aparece
 * 1,5 s depois de o painel montar, então a página guarda quando viu o componente pela primeira vez (`idadeMs`) e quem espera sabe
 * se ainda vale esperar. `host`: o painel (que tem o componente) está montado.
 */
export const scriptDeAvisoDoApp = (): string =>
	rodar(`/*entrar:aviso*/
	const host = document.querySelector('app-totp-reminder');
	if (host && !window.__harnessAvisoDesde) window.__harnessAvisoDesde = Date.now();
	const cartao = document.querySelector(${json(CARTAO_DO_AVISO)});
	return { visivel: !!cartao && visivel(cartao), host: !!host, idadeMs: window.__harnessAvisoDesde ? Date.now() - window.__harnessAvisoDesde : 0 };`);

/**
 * `{clicou}`: "Lembrar em 7 dias" do cartão (pt, en ou es). O produto esconde o cartão e manda `POST /auth/me/mfa/totp/reminder/snooze`
 * (um adiamento na conta de captura). Só esse botão: o "Configurar agora" nunca é clicado.
 */
export const scriptDeAdiarAviso = (): string =>
	rodar(`/*entrar:adiar*/
	const cartao = document.querySelector(${json(CARTAO_DO_AVISO)});
	const el = cartao && [...cartao.querySelectorAll('button')].find((b) => visivel(b) && ${ROTULO_DE_ADIAR}.test(textoDe(b)));
	if (!el) return { clicou: false };
	el.click();
	return { clicou: true };`);

/** `{clicou}`: o X do cartão ("Fechar aviso"), que também esconde e adia (1 dia). */
export const scriptDeFecharAviso = (): string =>
	rodar(`/*entrar:fechar*/
	const cartao = document.querySelector(${json(CARTAO_DO_AVISO)});
	const el = cartao && [...cartao.querySelectorAll('button')].find((b) => visivel(b) && ${ROTULO_DE_FECHAR_AVISO}.test(textoDe(b)));
	if (!el) return { clicou: false };
	el.click();
	return { clicou: true };`);

// As funções de texto, em Node, a partir da mesma fonte que vai à página

type FuncoesDeTexto = {
	normalizarNome: (texto: string) => string;
	slugDe: (texto: string) => string;
	escolherCertificadora: (pedido: string, nomes: string[]) => {nome: string} | {erro: 'nenhuma' | 'ambigua'; nomes: string[]};
	criarTroca: (pares: Par[]) => (texto: string) => string;
	criarRestos: (pares: Par[]) => (texto: string) => string[];
};

const funcoes = new Function(`${FONTE_DAS_FUNCOES_DE_TEXTO} ${FONTE_DAS_CERTIFICADORAS} return { criarTroca, criarRestos, normalizarNome, slugDe, escolherCertificadora };`)() as FuncoesDeTexto;

export const criarTroca = funcoes.criarTroca;
export const criarRestos = funcoes.criarRestos;
export const normalizarNome = funcoes.normalizarNome;
export const slugDe = funcoes.slugDe;
export const escolherCertificadora = funcoes.escolherCertificadora;
