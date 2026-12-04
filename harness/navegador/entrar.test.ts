import {describe, expect, it} from 'vitest';
import {criarFonteDeNavegador, type PaginaDeCaptura} from './fonte';
import {escolherCertificadora, slugDe} from './pagina';
import {ErroDoNavegadorDeCaptura} from './protocolo';
import {lerCredencial, type CredencialDoProduto, type LeituraDaCredencial} from './credenciais';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const SENHA = 'SEGREDO-123';
const EMAIL = 'ana@exemplo.com';
const CODIGO = '482915';
const CODIGO_VELHO = '111111';
const PADRAO = 'PROGRAMA DEMONSTRAÇÃO';
const CRED: CredencialDoProduto = {url: 'http://localhost:4200', login: '/#/login/agro', email: EMAIL, senha: SENHA, certificadora: PADRAO, mailpit: 'http://localhost:8025'};
const comCredencial = (c: CredencialDoProduto = CRED) => (origem: string): LeituraDaCredencial => (origem === new URL(c.url).origin ? {ok: true, credencial: c} : {ok: false, motivo: `não há login do produto cadastrado para ${origem}`});

const CERTIFICADORAS = ['Dev Agro', PADRAO, 'ATER - JBS', 'Agro Plus', 'Agro Plus - TESTE', 'Framework – Sicredi', 'Diagnostico Agro Sebrae MS Sul'];

type Tela = 'login' | 'selecao' | 'dialogo-email' | 'dialogo-outro' | 'dashboard';
type Cenario = {
	/** O que o produto faz quando a senha está certa: vai direto ao painel (programa automático) ou mostra a lista. */
	depoisDoEnvio?: 'dashboard' | 'selecao';
	cookies?: boolean;
	senhaCerta?: boolean;
	/** A sessão que já existe no servidor: abrir o login leva direto ao painel nessa certificadora. */
	sessao?: string;
	/** A página já está no painel dessa certificadora (a sessão do navegador). */
	naPagina?: string;
	/** Certificadoras que pedem o código por e-mail depois de escolhidas. */
	doisFatores?: string[];
	/** Certificadoras que pedem o app autenticador. */
	autenticador?: string[];
	idioma?: string;
	/** A barra do produto não tem o nome da certificadora (nada para clicar na troca de contexto). */
	semBarra?: boolean;
	/** O que o produto faz com o código digitado. */
	codigoAceito?: boolean;
	/** O e-mail nunca chega ao Mailpit. */
	semEmail?: boolean;
	/** Faz o script de preencher quebrar, com uma mensagem que cita o que ia ser digitado. */
	quebraAoPreencher?: boolean;
	/**
	 * O cartão "Proteja sua conta com um app autenticador" no painel: `normal` some ao clicar "Lembrar em 7 dias"; `adiar-nao-fecha`
	 * só some com o X; `nada-fecha` não some de jeito nenhum.
	 */
	aviso?: 'normal' | 'adiar-nao-fecha' | 'nada-fecha';
	/** Faz o script de validar o código quebrar, com uma mensagem que cita o código. */
	quebraAoValidar?: boolean;
	erroDeNavegacao?: string | null;
	modoCaptura?: boolean;
	nomes?: string[];
};

const slug = (nome: string) => slugDe(nome);

/** Uma página falsa do produto: a tela muda como o produto muda, e cada script é reconhecido pelo marcador que leva. */
function paginaDeLogin(c: Cenario = {}) {
	const f = {
		tela: (c.naPagina ? 'dashboard' : 'login') as Tela,
		cert: (c.naPagina ?? null) as string | null,
		idioma: c.idioma ?? 'PT',
		cookies: c.cookies ?? false,
		url: c.naPagina ? 'http://localhost:4200/#/dashboard' : 'http://localhost:4200/#/operacoes/validacao',
		modoCaptura: c.modoCaptura ?? true,
		largura: 1440,
		altura: 900,
		escala: 2,
		bloqueios: [] as unknown[],
		estaTravado: false,
		chamadas: [] as string[],
		avisoVisivel: c.aviso !== undefined,
		liberada: false,
		envios: 0,
		escolhida: null as string | null,
		digitado: undefined as {email: string; senha: string} | undefined,
		codigoDigitado: undefined as string | undefined,
		/** O Mailpit falso: uma mensagem antiga (outro login) e, se o produto mandar, a nova. */
		mensagens: [{ID: 'velha', Created: new Date(Date.now() - 3_600_000).toISOString(), Text: `Código\n\n${CODIGO_VELHO}\n`}],
		async avaliar<T>(expr: string): Promise<T> {
			const nomes = c.nomes ?? CERTIFICADORAS;
			if (expr.includes('entrar:observar')) {
				return {
					emLogin: f.tela === 'login' || f.tela === 'selecao',
					selecao: f.tela === 'selecao',
					senha: f.tela === 'login',
					email: f.tela === 'login',
					codigo: false,
					pedeCodigo: f.tela === 'dialogo-outro',
					aceitar: f.cookies,
					dialogoEmail: f.tela === 'dialogo-email',
					dialogoOutro: f.tela === 'dialogo-outro',
				} as T;
			}
			if (expr.includes('entrar:sessao')) {
				return {emLogin: f.tela === 'login' || f.tela === 'selecao', certificadora: f.tela === 'dashboard' && f.cert ? {nome: f.cert, slug: slug(f.cert)} : null, idioma: f.idioma} as T;
			}
			if (expr.includes('entrar:idioma')) {
				if (f.idioma === 'PT') return {recarregou: false} as T;
				f.idioma = 'PT';
				f.chamadas.push('idioma-pt');
				return {recarregou: true} as T;
			}
			if (expr.includes('entrar:recarregada')) return {pronto: true} as T;
			if (expr.includes('entrar:trocar')) {
				if (c.semBarra || f.tela !== 'dashboard') return {clicou: false} as T;
				f.chamadas.push('trocar-contexto');
				f.tela = 'selecao';
				f.cert = null;
				f.url = 'http://localhost:4200/#/login/agro?select-certificadora=true';
				return {clicou: true} as T;
			}
			if (expr.includes('entrar:aviso')) return {visivel: f.avisoVisivel && f.tela === 'dashboard', host: true, idadeMs: 5000} as T;
			if (expr.includes('entrar:adiar')) {
				if (!f.avisoVisivel) return {clicou: false} as T;
				f.chamadas.push(`adiar-7-dias (escrita de /auth/ ${f.liberada ? 'liberada' : 'BLOQUEADA'})`);
				if (c.aviso === 'normal') f.avisoVisivel = false;
				return {clicou: true} as T;
			}
			if (expr.includes('entrar:fechar')) {
				if (!f.avisoVisivel) return {clicou: false} as T;
				f.chamadas.push(`fechar-x (escrita de /auth/ ${f.liberada ? 'liberada' : 'BLOQUEADA'})`);
				if (c.aviso !== 'nada-fecha') f.avisoVisivel = false;
				return {clicou: true} as T;
			}
			if (expr.includes('entrar:cookies')) {
				f.chamadas.push('aceitar-cookies');
				const clicou = f.cookies;
				f.cookies = false;
				return {clicou} as T;
			}
			if (expr.includes('entrar:preencher')) {
				if (c.quebraAoPreencher) throw new Error(`Uncaught: campo.value = ${SENHA}`);
				f.digitado = JSON.parse(/const ESCRITO = (\{.*?\});/s.exec(expr)![1]!);
				f.chamadas.push('preencher');
				return {preencheu: true} as T;
			}
			if (expr.includes('entrar:enviar')) {
				f.envios++;
				f.chamadas.push('enviar');
				if (f.digitado?.senha === SENHA && c.senhaCerta !== false) {
					f.tela = c.depoisDoEnvio === 'selecao' ? 'selecao' : 'dashboard';
					if (f.tela === 'dashboard') [f.cert, f.url] = [PADRAO, 'http://localhost:4200/#/dashboard'];
					if (f.tela === 'selecao') f.url = 'http://localhost:4200/#/login/agro?select-certificadora=true';
				}
				return {achou: true, desabilitado: false, rotulo: 'Sign in'} as T;
			}
			if (expr.includes('entrar:certificadora')) {
				const pedido = JSON.parse(/escolherCertificadora\(("(?:[^"\\]|\\.)*"),/.exec(expr)![1]!) as string;
				f.chamadas.push(`certificadora ${pedido}`);
				if (f.tela !== 'selecao') return {estado: 'aguardando'} as T;
				const r = escolherCertificadora(pedido, nomes);
				if ('erro' in r) return {estado: r.erro, nomes: r.nomes} as T;
				f.escolhida = r.nome;
				return {estado: 'clicou', nome: r.nome} as T;
			}
			if (expr.includes('entrar:confirmar')) {
				const visivel = f.tela === 'selecao' && f.escolhida !== null;
				if (!visivel) return {clicou: false} as T;
				f.chamadas.push('confirmar');
				if (c.autenticador?.includes(f.escolhida!)) f.tela = 'dialogo-outro';
				else if (c.doisFatores?.includes(f.escolhida!)) {
					f.tela = 'dialogo-email';
					if (!c.semEmail) f.mensagens.unshift({ID: 'nova', Created: new Date().toISOString(), Text: `Authentication request\n\nEnter the following code:\n\n${CODIGO}\n\nIf you did not start this login...`});
				} else [f.tela, f.cert, f.url] = ['dashboard', f.escolhida, 'http://localhost:4200/#/dashboard'];
				return {clicou: true} as T;
			}
			if (expr.includes('entrar:codigo')) {
				f.codigoDigitado = /const escrito = "(\d+)";/.exec(expr)![1]!;
				f.chamadas.push('codigo');
				return {preencheu: true} as T;
			}
			if (expr.includes('entrar:validar')) {
				f.chamadas.push('validar');
				if (c.quebraAoValidar) throw new Error(`Uncaught: codigo = ${f.codigoDigitado}`);
				if (f.codigoDigitado === CODIGO && c.codigoAceito !== false) [f.tela, f.cert, f.url] = ['dashboard', f.escolhida, 'http://localhost:4200/#/dashboard'];
				return {achou: true, desabilitado: false} as T;
			}
			if (expr.includes('location.href')) return {url: f.url, titulo: 'Produto', login: f.tela === 'login' || f.tela === 'selecao'} as T;
			throw new Error(`script desconhecido: ${expr.slice(0, 80)}`);
		},
		async clicar() {},
		async capturar() {
			return Buffer.from('png');
		},
		async navegar(url: string) {
			f.chamadas.push(`navegar ${url}`);
			if (c.erroDeNavegacao) return c.erroDeNavegacao;
			f.url = url;
			f.tela = c.sessao ? 'dashboard' : 'login';
			if (f.tela === 'dashboard') [f.cert, f.url] = [c.sessao!, 'http://localhost:4200/#/dashboard'];
			return null;
		},
		async definirTamanho() {},
		async definirModoCaptura(ligado: boolean) {
			f.modoCaptura = ligado;
		},
		liberarEscrita(l: unknown) {
			f.liberada = !!l;
			f.chamadas.push(l ? `libera-escrita ${JSON.stringify(l)}` : 'restaura-escrita');
		},
	};
	return f satisfies PaginaDeCaptura & Record<string, unknown>;
}

type Pagina = ReturnType<typeof paginaDeLogin>;

/** O fetch do Mailpit falso, ligado às mensagens da página; guarda o que foi pedido. */
function mailpitFalso(p: Pagina) {
	const pedidos: string[] = [];
	const busca = (async (entrada: URL | string) => {
		const url = new URL(String(entrada));
		pedidos.push(`${url.origin}${url.pathname}`);
		if (url.pathname === '/api/v1/search') return Response.json({total: p.mensagens.length, messages: p.mensagens.map(({ID, Created}) => ({ID, Created}))});
		const id = decodeURIComponent(url.pathname.split('/').pop()!);
		const m = p.mensagens.find((x) => x.ID === id);
		return m ? Response.json({ID: m.ID, Text: m.Text}) : new Response('nada', {status: 404});
	}) as typeof globalThis.fetch;
	return {busca, pedidos};
}

const fonteDe = (pagina: Pagina, credencial = comCredencial(), mais: {mailpit?: ReturnType<typeof mailpitFalso>; esperaDoCodigoMs?: number} = {}) =>
	criarFonteDeNavegador({origem: 'estudio', pagina: () => pagina, respiroMs: 0, esperaDoLoginMs: 4000, credencial, buscaDoMailpit: (mais.mailpit ?? mailpitFalso(pagina)).busca, esperaDoCodigoMs: mais.esperaDoCodigoMs ?? 1500, esperaDaValidacaoMs: 600});
const falha = async (p: Promise<unknown>): Promise<ErroDoNavegadorDeCaptura> => {
	try {
		await p;
	} catch (e) {
		expect(e).toBeInstanceOf(ErroDoNavegadorDeCaptura);
		return e as ErroDoNavegadorDeCaptura;
	}
	throw new Error('esperava uma falha');
};
const semSenha = (v: unknown) => {
	const texto = JSON.stringify(v);
	for (const segredo of [SENHA, EMAIL, CODIGO, CODIGO_VELHO]) expect(texto).not.toContain(segredo);
};

describe('entrar: o caminho feliz', () => {
	it('abre o login do produto, aceita os cookies, digita, envia uma vez e termina fora da tela de login', async () => {
		const p = paginaDeLogin({cookies: true});
		const r = await fonteDe(p).entrar();
		expect(r).toEqual({entrou: true, url: 'http://localhost:4200/#/dashboard', certificadora: PADRAO});
		expect(p.digitado).toEqual({email: EMAIL, senha: SENHA});
		expect(p.envios).toBe(1);
		expect(p.chamadas).toEqual([
			'libera-escrita {"host":"localhost","caminhos":["/auth/","/api/auth/"]}',
			'navegar http://localhost:4200/#/login/agro',
			'aceitar-cookies',
			'preencher',
			'enviar',
			'restaura-escrita',
		]);
		semSenha(r);
	});

	it('o produto é o da url pedida, não o da página de agora', async () => {
		const p = paginaDeLogin();
		p.url = 'about:blank';
		const r = await fonteDe(p).entrar('localhost:4200/#/operacoes/validacao');
		expect(r.entrou).toBe(true);
	});

	it('com uma lista de certificadoras, escolhe a padrão do login cadastrado e confirma', async () => {
		const p = paginaDeLogin({depoisDoEnvio: 'selecao'});
		const r = await fonteDe(p).entrar();
		expect(r).toMatchObject({entrou: true, certificadora: PADRAO});
		expect(p.chamadas).toEqual(expect.arrayContaining([`certificadora ${PADRAO}`, 'confirmar']));
		expect(p.envios).toBe(1);
	});

	it('já logado no servidor: o login leva ao painel sozinho, e nada é digitado nem enviado', async () => {
		const p = paginaDeLogin({sessao: PADRAO});
		p.url = 'about:blank';
		const r = await fonteDe(p).entrar('localhost:4200');
		expect(r).toMatchObject({entrou: true, certificadora: PADRAO});
		expect(p.chamadas).not.toContain('preencher');
		expect(p.envios).toBe(0);
	});

	it('a sessão da página já está na certificadora certa: não navega, não digita e não troca nada', async () => {
		const p = paginaDeLogin({naPagina: PADRAO});
		const r = await fonteDe(p).entrar();
		expect(r).toEqual({entrou: true, url: 'http://localhost:4200/#/dashboard', certificadora: PADRAO});
		expect(p.chamadas).toEqual(['libera-escrita {"host":"localhost","caminhos":["/auth/","/api/auth/"]}', 'restaura-escrita']);
	});
});

describe('entrar: o aviso do app autenticador', () => {
	const JANELA = 'libera-escrita {"host":"localhost","caminhos":["/auth/","/api/auth/"]}';

	it('o cartão aparece: clica "Lembrar em 7 dias" com a escrita de /auth/ liberada, espera sumir e segue', async () => {
		const p = paginaDeLogin({naPagina: PADRAO, aviso: 'normal'});
		const r = await fonteDe(p).entrar();
		expect(r.entrou).toBe(true);
		expect(p.avisoVisivel).toBe(false);
		expect(p.chamadas).toEqual([JANELA, 'adiar-7-dias (escrita de /auth/ liberada)', 'restaura-escrita']);
	});

	it('depois de um login completo, o cartão também é dispensado (antes de a escrita voltar a ser bloqueada)', async () => {
		const p = paginaDeLogin({aviso: 'normal'});
		const r = await fonteDe(p).entrar();
		expect(r.entrou).toBe(true);
		expect(p.avisoVisivel).toBe(false);
		expect(p.chamadas.slice(-2)).toEqual(['adiar-7-dias (escrita de /auth/ liberada)', 'restaura-escrita']);
	});

	it('depois de uma troca de certificadora, também', async () => {
		const p = paginaDeLogin({naPagina: PADRAO, aviso: 'normal'});
		const r = await fonteDe(p).entrar(undefined, 'Agro Plus');
		expect(r).toMatchObject({entrou: true, certificadora: 'Agro Plus'});
		expect(p.avisoVisivel).toBe(false);
		expect(p.chamadas.filter((c) => c.startsWith('adiar'))).toHaveLength(1);
	});

	it('o cartão não aparece: nada é clicado e o resultado é o de sempre', async () => {
		const p = paginaDeLogin({naPagina: PADRAO});
		const r = await fonteDe(p).entrar();
		expect(r).toEqual({entrou: true, url: 'http://localhost:4200/#/dashboard', certificadora: PADRAO});
		expect(p.chamadas).toEqual([JANELA, 'restaura-escrita']);
	});

	it('o "Lembrar em 7 dias" não fecha o cartão: fecha pelo X e segue, sem erro', async () => {
		const p = paginaDeLogin({naPagina: PADRAO, aviso: 'adiar-nao-fecha'});
		const r = await fonteDe(p).entrar();
		expect(r.entrou).toBe(true);
		expect(r.motivo).toBeUndefined();
		expect(p.chamadas).toEqual([JANELA, 'adiar-7-dias (escrita de /auth/ liberada)', 'fechar-x (escrita de /auth/ liberada)', 'restaura-escrita']);
		expect(p.avisoVisivel).toBe(false);
	});

	it('nada fecha o cartão: segue sem erro (uma tentativa de cada botão, nunca o "Configurar agora")', async () => {
		const p = paginaDeLogin({naPagina: PADRAO, aviso: 'nada-fecha'});
		const r = await fonteDe(p).entrar();
		expect(r).toMatchObject({entrou: true, certificadora: PADRAO});
		expect(p.chamadas.filter((c) => c.startsWith('adiar'))).toHaveLength(1);
		expect(p.chamadas.filter((c) => c.startsWith('fechar'))).toHaveLength(1);
		expect(p.chamadas.join(' ')).not.toMatch(/configurar/i);
	});

	it('a leitura do cartão que falha não derruba o login', async () => {
		const p = paginaDeLogin({naPagina: PADRAO});
		const avaliar = p.avaliar.bind(p);
		p.avaliar = (async (expr: string) => {
			if (expr.includes('entrar:aviso')) throw new Error('a página sumiu');
			return avaliar(expr);
		}) as typeof p.avaliar;
		expect((await fonteDe(p).entrar()).entrou).toBe(true);
	});
});

describe('entrar: o idioma', () => {
	it('a interface em inglês vira português (preferência local, uma vez) antes de seguir', async () => {
		const p = paginaDeLogin({idioma: 'EN'});
		const r = await fonteDe(p).entrar();
		expect(r.entrou).toBe(true);
		expect(p.chamadas.filter((c) => c === 'idioma-pt')).toHaveLength(1);
		expect(p.idioma).toBe('PT');
	});

	it('a sessão que já está certa também ganha o português', async () => {
		const p = paginaDeLogin({naPagina: PADRAO, idioma: 'EN'});
		await fonteDe(p).entrar();
		expect(p.chamadas).toContain('idioma-pt');
	});

	it('já em português: não recarrega nada', async () => {
		const p = paginaDeLogin();
		await fonteDe(p).entrar();
		expect(p.chamadas).not.toContain('idioma-pt');
	});
});

describe('entrar: a certificadora pedida', () => {
	it('a sessão está em outra: usa a troca de contexto do produto (sem digitar a senha de novo) e escolhe a pedida', async () => {
		const p = paginaDeLogin({naPagina: PADRAO});
		const r = await fonteDe(p).entrar(undefined, 'Agro Plus');
		expect(r).toEqual({entrou: true, url: 'http://localhost:4200/#/dashboard', certificadora: 'Agro Plus'});
		expect(p.chamadas).toEqual([
			'libera-escrita {"host":"localhost","caminhos":["/auth/","/api/auth/"]}',
			'trocar-contexto',
			'certificadora Agro Plus',
			'confirmar',
			'restaura-escrita',
		]);
		expect(p.envios).toBe(0);
	});

	it('a sessão já está na pedida: nada muda (nome sem acento nem caixa, ou slug)', async () => {
		for (const pedido of ['ater - jbs', 'ATER - JBS', 'ater-jbs']) {
			const p = paginaDeLogin({naPagina: 'ATER - JBS'});
			const r = await fonteDe(p).entrar(undefined, pedido);
			expect(r).toMatchObject({entrou: true, certificadora: 'ATER - JBS'});
			expect(p.chamadas).not.toContain('trocar-contexto');
		}
	});

	it('a pedida da captura manda sobre a padrão do login cadastrado', async () => {
		const p = paginaDeLogin({depoisDoEnvio: 'selecao'});
		const r = await fonteDe(p).entrar(undefined, 'Framework – Sicredi');
		expect(r).toMatchObject({entrou: true, certificadora: 'Framework – Sicredi'});
		expect(p.chamadas).not.toContain(`certificadora ${PADRAO}`);
	});

	it.each([
		['Agro Plus', 'Agro Plus'],
		['agro plus - teste', 'Agro Plus - TESTE'],
		['agro-plus-teste', 'Agro Plus - TESTE'],
		['ater-jbs', 'ATER - JBS'],
		['framework-sicredi', 'Framework – Sicredi'],
		['FRAMEWORK – SICREDI', 'Framework – Sicredi'],
		['programa demonstracao', PADRAO],
	])('escolhe pelo nome exato ou pelo slug: "%s" é "%s"', async (pedido, esperado) => {
		const p = paginaDeLogin({naPagina: 'Dev Agro'});
		const r = await fonteDe(p).entrar(undefined, pedido);
		expect(r).toMatchObject({entrou: true, certificadora: esperado});
	});

	it('nunca por parte do nome: "agro" não escolhe "Agro Plus", e "diagnostico agro" não escolhe a do Sebrae', async () => {
		for (const pedido of ['agro', 'diagnostico agro']) {
			const p = paginaDeLogin({naPagina: 'Dev Agro'});
			const r = await fonteDe(p).entrar(undefined, pedido);
			expect(r.entrou).toBe(false);
			expect(r.motivo).toContain(`não achei a certificadora "${pedido}"`);
			expect(p.chamadas).not.toContain('confirmar');
		}
	});

	it('certificadora inexistente: erro claro com os nomes disponíveis (só nomes de certificadoras), sem confirmar nada', async () => {
		const p = paginaDeLogin({naPagina: PADRAO});
		const r = await fonteDe(p).entrar(undefined, 'Certificadora Que Nao Existe');
		expect(r.entrou).toBe(false);
		expect(r.motivo).toMatch(/não achei a certificadora "Certificadora Que Nao Existe" na lista do produto/);
		expect(r.motivo).toContain('Disponíveis: ');
		expect(r.motivo).toContain('ATER - JBS');
		expect(p.chamadas).not.toContain('confirmar');
		expect(p.chamadas.at(-1)).toBe('restaura-escrita');
		semSenha(r);
	});

	it('a lista longa vira "e mais N" na mensagem', async () => {
		const nomes = Array.from({length: 30}, (_, i) => `Certificadora ${i + 1}`);
		const p = paginaDeLogin({naPagina: 'Certificadora 1', nomes});
		const r = await fonteDe(p).entrar(undefined, 'Outra');
		expect(r.motivo).toContain('(e mais 18)');
	});

	it('dois nomes com o mesmo slug: ambígua, e pede o nome completo', async () => {
		const p = paginaDeLogin({naPagina: 'Dev Agro', nomes: ['Leite & Genética', 'Leite - Genetica', 'Dev Agro']});
		const r = await fonteDe(p).entrar(undefined, 'leite-genetica');
		expect(r.entrou).toBe(false);
		expect(r.motivo).toMatch(/mais de uma certificadora casa com "leite-genetica"/);
		expect(p.chamadas).not.toContain('confirmar');
	});

	it('a barra do produto sem o nome da certificadora: não dá para trocar, e diz isso', async () => {
		const p = paginaDeLogin({naPagina: PADRAO, semBarra: true});
		const r = await fonteDe(p).entrar(undefined, 'Agro Plus');
		expect(r.entrou).toBe(false);
		expect(r.motivo).toMatch(/não achei o nome da certificadora na barra/);
	});
});

describe('entrar: o código de verificação por e-mail (2FA) pelo Mailpit', () => {
	const trocarParaJbs = (c: Cenario = {}) => paginaDeLogin({naPagina: PADRAO, doisFatores: ['ATER - JBS'], ...c});

	it('lê o código da mensagem nova (não da antiga), digita, valida e termina na certificadora pedida', async () => {
		const p = trocarParaJbs();
		const mailpit = mailpitFalso(p);
		const r = await fonteDe(p, comCredencial(), {mailpit}).entrar(undefined, 'ater-jbs');
		expect(r).toEqual({entrou: true, url: 'http://localhost:4200/#/dashboard', certificadora: 'ATER - JBS'});
		expect(p.codigoDigitado).toBe(CODIGO);
		expect(p.chamadas.filter((c) => c === 'codigo')).toHaveLength(1);
		expect(p.chamadas.filter((c) => c === 'validar')).toHaveLength(1);
		expect([...new Set(mailpit.pedidos.map((x) => new URL(x).origin))]).toEqual(['http://localhost:8025']);
		semSenha(r);
		expect(p.chamadas.at(-1)).toBe('restaura-escrita');
	});

	it('só o código e o e-mail de captura vão ao Mailpit: a busca é pelo destinatário', async () => {
		const p = trocarParaJbs();
		const buscas: string[] = [];
		const inner = mailpitFalso(p).busca;
		const busca = (async (e: URL | string) => (buscas.push(decodeURIComponent(String(e))), inner(e))) as typeof globalThis.fetch;
		await criarFonteDeNavegador({origem: 'estudio', pagina: () => p, respiroMs: 0, esperaDoLoginMs: 4000, credencial: comCredencial(), buscaDoMailpit: busca}).entrar(undefined, 'ATER - JBS');
		expect(buscas.some((b) => b.includes(`query=to:${EMAIL}`))).toBe(true);
	});

	it('um Mailpit fora de localhost é recusado: nada é consultado e o código não é digitado', async () => {
		for (const mailpit of ['http://mailpit.exemplo.com:8025', 'https://localhost:8025', 'http://10.0.0.5:8025', 'http://localhost.evil.com', 'não é uma url']) {
			const p = trocarParaJbs();
			const caixa = mailpitFalso(p);
			const r = await fonteDe(p, comCredencial({...CRED, mailpit}), {mailpit: caixa}).entrar(undefined, 'ATER - JBS');
			expect(r.entrou).toBe(false);
			expect(r.motivo).toMatch(/Mailpit cadastrado não é local/);
			expect(caixa.pedidos).toEqual([]);
			expect(p.chamadas).not.toContain('codigo');
			semSenha(r);
		}
	});

	it('127.0.0.1 vale como local', async () => {
		const p = trocarParaJbs();
		const caixa = mailpitFalso(p);
		const r = await fonteDe(p, comCredencial({...CRED, mailpit: 'http://127.0.0.1:8025'}), {mailpit: caixa}).entrar(undefined, 'ATER - JBS');
		expect(r.entrou).toBe(true);
		expect(caixa.pedidos.every((x) => x.startsWith('http://127.0.0.1:8025/'))).toBe(true);
	});

	it('sem "mailpit" no login cadastrado: para com o motivo, sem digitar nada', async () => {
		const p = trocarParaJbs();
		const {mailpit: _fora, ...semMailpit} = CRED;
		const r = await fonteDe(p, comCredencial(semMailpit)).entrar(undefined, 'ATER - JBS');
		expect(r.entrou).toBe(false);
		expect(r.motivo).toMatch(/não tem "mailpit"/);
		expect(p.chamadas).not.toContain('codigo');
	});

	it('o e-mail não chega: espera, desiste com um motivo claro e não usa o código da mensagem antiga', async () => {
		const p = trocarParaJbs({semEmail: true});
		const r = await fonteDe(p, comCredencial(), {esperaDoCodigoMs: 400}).entrar(undefined, 'ATER - JBS');
		expect(r.entrou).toBe(false);
		expect(r.motivo).toMatch(/e-mail com o código de verificação não chegou/);
		expect(p.chamadas).not.toContain('codigo');
		semSenha(r);
	});

	it('o Mailpit fora do ar: motivo claro', async () => {
		const p = trocarParaJbs();
		const busca = (async () => {
			throw new Error(`connect ECONNREFUSED (${EMAIL})`);
		}) as unknown as typeof globalThis.fetch;
		const r = await criarFonteDeNavegador({origem: 'estudio', pagina: () => p, respiroMs: 0, esperaDoLoginMs: 4000, credencial: comCredencial(), buscaDoMailpit: busca, esperaDoCodigoMs: 400}).entrar(undefined, 'ATER - JBS');
		expect(r.motivo).toMatch(/não consegui falar com o Mailpit/);
		semSenha(r);
	});

	it('o produto recusa o código: uma tentativa só, e o motivo não traz o código', async () => {
		const p = trocarParaJbs({codigoAceito: false});
		const r = await fonteDe(p).entrar(undefined, 'ATER - JBS');
		expect(r.entrou).toBe(false);
		expect(r.motivo).toMatch(/não aceitou o código de verificação/);
		expect(p.chamadas.filter((c) => c === 'codigo')).toHaveLength(1);
		expect(p.chamadas.filter((c) => c === 'validar')).toHaveLength(1);
		semSenha(r);
	});

	it('o app autenticador (TOTP) fica fora do escopo: para com um motivo claro', async () => {
		const p = paginaDeLogin({naPagina: PADRAO, autenticador: ['ATER - JBS']});
		const r = await fonteDe(p).entrar(undefined, 'ATER - JBS');
		expect(r.entrou).toBe(false);
		expect(r.motivo).toMatch(/não vem por e-mail \(aplicativo autenticador/);
		expect(p.chamadas).not.toContain('codigo');
		semSenha(r);
	});

	it('uma falha da página que cita o código vira um motivo sem ele', async () => {
		const p = trocarParaJbs({quebraAoValidar: true});
		const r = await fonteDe(p).entrar(undefined, 'ATER - JBS');
		expect(r.entrou).toBe(false);
		expect(r.motivo).toContain('***');
		semSenha(r);
		expect(p.chamadas.at(-1)).toBe('restaura-escrita');
	});

	it('o login com senha e depois o código: um envio de senha, uma tentativa de código', async () => {
		const p = paginaDeLogin({depoisDoEnvio: 'selecao', doisFatores: [PADRAO]});
		const r = await fonteDe(p).entrar();
		expect(r).toMatchObject({entrou: true, certificadora: PADRAO});
		expect(p.envios).toBe(1);
		expect(p.chamadas.filter((c) => c === 'codigo')).toHaveLength(1);
	});
});

describe('entrar: o que o harness não faz', () => {
	it('sem login cadastrado: não navega, não libera a escrita e diz o motivo', async () => {
		const p = paginaDeLogin();
		const r = await fonteDe(p, () => ({ok: false, motivo: 'não há login do produto cadastrado'})).entrar();
		expect(r).toMatchObject({entrou: false, motivo: 'não há login do produto cadastrado', semCredencial: true});
		expect(p.chamadas).toEqual([]);
	});

	it('sem login para aquela origem (outro produto): não entra', async () => {
		const p = paginaDeLogin();
		const r = await fonteDe(p).entrar('http://localhost:5555/#/login');
		expect(r).toMatchObject({entrou: false, motivo: expect.stringContaining('http://localhost:5555')});
		expect(p.chamadas).toEqual([]);
	});

	it('senha recusada: não repete o envio (não bloqueia a conta) e devolve o motivo', async () => {
		const p = paginaDeLogin({senhaCerta: false});
		const r = await fonteDe(p).entrar();
		expect(r).toMatchObject({entrou: false, motivo: expect.stringMatching(/não concluiu o login depois do envio/)});
		expect(p.envios).toBe(1);
		semSenha(r);
	});

	it('o modo captura desligado: recusa, porque sem ele nada impede as outras escritas', async () => {
		const p = paginaDeLogin({modoCaptura: false});
		const e = await falha(fonteDe(p).entrar());
		expect(e.codigo).toBe('modo-captura');
		expect(p.chamadas).toEqual([]);
	});

	it('sem navegador aberto: sem-navegador', async () => {
		const e = await falha(criarFonteDeNavegador({origem: 'proprio', pagina: () => null, credencial: comCredencial()}).entrar('localhost:4200'));
		expect(e.codigo).toBe('sem-navegador');
	});

	it('o servidor do produto fora: o erro de sempre, e a escrita é restaurada', async () => {
		const p = paginaDeLogin({erroDeNavegacao: 'net::ERR_CONNECTION_REFUSED'});
		const e = await falha(fonteDe(p).entrar());
		expect(e.codigo).toBe('servidor-fora');
		expect(p.chamadas.at(-1)).toBe('restaura-escrita');
	});
});

describe('entrar: a senha, o e-mail e o código não saem do navegador', () => {
	it('uma falha na página que cita a senha vira um motivo sem ela, e a escrita volta a ser bloqueada', async () => {
		const p = paginaDeLogin({quebraAoPreencher: true});
		const r = await fonteDe(p).entrar();
		expect(r.entrou).toBe(false);
		expect(r.motivo).toContain('***');
		semSenha(r);
		expect(p.chamadas.at(-1)).toBe('restaura-escrita');
	});

	it('um erro de navegação que cita a senha (uma URL com a senha) vira um motivo sem ela', async () => {
		const p = paginaDeLogin({erroDeNavegacao: `net::ERR_FAILED em /login?senha=${SENHA}&email=${EMAIL}`});
		const r = await fonteDe(p).entrar();
		expect(r.entrou).toBe(false);
		expect(r.motivo).toContain('net::ERR_FAILED');
		semSenha(r);
		expect(p.chamadas.at(-1)).toBe('restaura-escrita');
	});

	it('o estado e os resultados de um login completo (com código) não carregam o que foi digitado', async () => {
		const p = paginaDeLogin({naPagina: PADRAO, doisFatores: ['ATER - JBS']});
		const f = fonteDe(p);
		semSenha(await f.entrar(undefined, 'ATER - JBS'));
		semSenha(await f.estado());
	});

	it('um JSON quebrado em produto.json vira "não pôde ser lido", sem trecho do arquivo', async () => {
		const pasta = mkdtempSync(join(tmpdir(), 'produto-'));
		try {
			const arquivo = join(pasta, 'produto.json');
			writeFileSync(arquivo, `{"produtos": {"a": {"url": "http://localhost:4200", "senha": "${SENHA}", }}}`);
			const p = paginaDeLogin();
			const r = await fonteDe(p, (origem) => lerCredencial(origem, arquivo)).entrar();
			expect(r.entrou).toBe(false);
			expect(r.motivo).toMatch(/não pôde ser lido/);
			semSenha(r);
		} finally {
			rmSync(pasta, {recursive: true, force: true});
		}
	});
});
