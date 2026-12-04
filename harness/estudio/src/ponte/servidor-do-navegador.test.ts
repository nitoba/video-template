import {afterEach, describe, expect, it} from 'vitest';
import {ATE_O_TRATAMENTO, gravarHistorico, humano, limparRaizes, raizDeTeste} from '../../../core/fixtures';
import {ClienteDoNavegador} from '../../../navegador/cliente';
import type {PaginaDeCaptura} from '../../../navegador/fonte';
import {ErroDoNavegadorDeCaptura, VARIAVEL_DO_NAVEGADOR, VARIAVEL_DO_TOKEN_DO_NAVEGADOR} from '../../../navegador/protocolo';
import type {ControladorDoPainel} from '../componentes/midia/controlador-do-painel';
import {criarAdaptadorFalso} from './adaptador-falso';
import {pastasDeTeste} from './apoio-de-teste';
import {criarPonteReal} from './ponte-real';
import {exporNavegadorDoEstudio, navegadorDoPainel, type NavegadorExposto} from './servidor-do-navegador';

const aFechar: (() => Promise<void>)[] = [];
afterEach(async () => {
	await Promise.all(aFechar.splice(0).map((f) => f()));
	limparRaizes();
});

/** O pedaço do `ControladorDoPainel` que o servidor usa, e uma página que só conta o que recebeu. */
function painelFalso(inicio: {comNavegador?: boolean; fase?: string; mensagem?: string | null; aoAbrir?: 'abre' | 'falha'; avaliar?: (expressao: string) => unknown} = {}) {
	const log: string[] = [];
	const p = {
		modoCaptura: false as boolean,
		largura: 1440,
		altura: 900,
		escala: 2,
		bloqueios: [] as unknown[],
		estaTravado: false,
		async avaliar<T>(expressao: string): Promise<T> {
			return (inicio.avaliar?.(expressao) ?? {url: 'http://localhost:4200/', titulo: 'Produto', login: false}) as T;
		},
		async clicar() {},
		async capturar() {
			return Buffer.from('png');
		},
		async navegar(url: string) {
			log.push(`navegar ${url}`);
			return null;
		},
		async definirTamanho() {},
		async definirModoCaptura(l: boolean) {
			p.modoCaptura = l;
		},
		liberarEscrita(l: unknown) {
			log.push(l ? 'libera-escrita' : 'restaura-escrita');
		},
	} satisfies PaginaDeCaptura;
	const c = {
		navegador: (inicio.comNavegador ? p : null) as PaginaDeCaptura | null,
		fase: inicio.fase ?? 'nunca-aberto',
		ler: () => ({fase: c.fase, mensagem: inicio.mensagem ?? null}),
		async definirModoCaptura(l: boolean) {
			log.push(`painel captura ${l}`);
			p.modoCaptura = l;
		},
		async abrir(url: string) {
			log.push(`painel abrir ${url}`);
			if (inicio.aoAbrir === 'falha') return;
			c.navegador = p;
			c.fase = 'ao-vivo';
		},
		marcarCaptura(v: unknown) {
			log.push(`veu ${JSON.stringify(v)}`);
		},
	};
	return {c: c as unknown as ControladorDoPainel, log, p};
}

describe('o navegador da aba Produto exposto ao pi', () => {
	it('sem painel de pé, tudo é "sem-navegador" e pede para abrir a aba Produto', async () => {
		const nav = navegadorDoPainel(() => null);
		await expect(nav.estado()).resolves.toMatchObject({aberto: false, origem: 'estudio'});
		await expect(nav.abrir('localhost:4200')).rejects.toMatchObject({codigo: 'sem-navegador', message: expect.stringMatching(/aba Produto/)});
		await expect(nav.capturar({pares: []})).rejects.toMatchObject({codigo: 'sem-navegador'});
	});

	it('abrir com o painel ainda fechado liga o bloqueio ANTES de abrir, e só então a página existe', async () => {
		const {c, log} = painelFalso();
		const nav = navegadorDoPainel(() => c);
		const e = await nav.abrir('localhost:4200/#/x');
		expect(log).toEqual(['painel captura true', 'painel abrir http://localhost:4200/#/x']);
		expect(e).toMatchObject({aberto: true, modoCaptura: true, origem: 'estudio'});
	});

	it('o painel que não abre vira o erro certo: servidor fora, navegador ausente, travou', async () => {
		for (const [fase, codigo] of [['servidor-fora', 'servidor-fora'], ['navegador-ausente', 'navegador-ausente'], ['travou', 'travou'], ['erro', 'erro']] as const) {
			const {c} = painelFalso({aoAbrir: 'falha', fase, mensagem: 'detalhe'});
			await expect(navegadorDoPainel(() => c).abrir('localhost:1')).rejects.toMatchObject({codigo});
		}
	});

	it('com a página já aberta, navega nela, ligando o bloqueio se o humano o tinha desligado', async () => {
		const {c, log, p} = painelFalso({comNavegador: true});
		p.modoCaptura = false;
		await navegadorDoPainel(() => c).abrir('localhost:4200/#/y');
		expect(log).toEqual(['painel captura true', 'navegar http://localhost:4200/#/y']);
	});

	it('o modo captura passa pelo painel (a tela acompanha) e o véu vai ao painel', async () => {
		const {c, log} = painelFalso({comNavegador: true});
		const nav = navegadorDoPainel(() => c);
		expect((await nav.modoCaptura(true)).modoCaptura).toBe(true);
		await nav.veu({atual: 3, total: 6, nome: 'lista'});
		await nav.veu(null);
		expect(log).toEqual(['painel captura true', 'veu {"atual":3,"total":6,"nome":"lista"}', 'veu null']);
	});

	it('de ponta a ponta pelo servidor local: o cliente do pi controla o painel', async () => {
		const {c, log} = painelFalso({comNavegador: true});
		const exposto = await exporNavegadorDoEstudio(() => c);
		aFechar.push(exposto.parar);
		const cliente = new ClienteDoNavegador(exposto.env[VARIAVEL_DO_NAVEGADOR]!, exposto.env[VARIAVEL_DO_TOKEN_DO_NAVEGADOR]!);
		expect(exposto.env[VARIAVEL_DO_NAVEGADOR]).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
		await cliente.modoCaptura(true);
		await cliente.veu({atual: 1, total: 2, nome: 'a'});
		const captura = await cliente.capturar({pares: []});
		expect(captura.png).toEqual(Buffer.from('png'));
		expect(log).toContain('veu {"atual":1,"total":2,"nome":"a"}');
		await expect(cliente.clicar({})).rejects.toBeInstanceOf(ErroDoNavegadorDeCaptura);
	});
});

describe('o login do produto pelo navegador do Estúdio', () => {
	const SENHA = 'SEGREDO-123';
	const credencial = () => ({ok: true as const, credencial: {url: 'http://localhost:4200', login: '/#/login/agro', email: 'ana@exemplo.com', senha: SENHA}});

	/** Uma página de login que só deixa a tela de login depois do envio. */
	function paginaDeLogin() {
		let enviou = false;
		return (expressao: string): unknown => {
			if (expressao.includes('entrar:observar')) return {emLogin: !enviou, selecao: false, senha: !enviou, email: !enviou, codigo: false, pedeCodigo: false, aceitar: false, dialogoEmail: false, dialogoOutro: false};
			if (expressao.includes('entrar:sessao')) return {emLogin: !enviou, certificadora: enviou ? {nome: 'PROGRAMA DEMONSTRAÇÃO', slug: 'programa-demonstracao'} : null, idioma: 'PT'};
			if (expressao.includes('entrar:preencher')) return {preencheu: true};
			if (expressao.includes('entrar:enviar')) return (enviou = true), {achou: true, desabilitado: false};
			if (expressao.includes('location.href')) return {url: enviou ? 'http://localhost:4200/#/dashboard' : 'http://localhost:4200/#/login/agro', titulo: 'Produto', login: !enviou};
			return undefined;
		};
	}

	it('o pi pede `entrar` pelo servidor local, o painel digita, e só o resultado volta (sem a senha)', async () => {
		const {c, log, p} = painelFalso({comNavegador: true, avaliar: paginaDeLogin()});
		p.modoCaptura = true;
		const exposto = await exporNavegadorDoEstudio(() => c, {credencial, esperaDoLoginMs: 2000});
		aFechar.push(exposto.parar);
		const cliente = new ClienteDoNavegador(exposto.env[VARIAVEL_DO_NAVEGADOR]!, exposto.env[VARIAVEL_DO_TOKEN_DO_NAVEGADOR]!);
		const r = await cliente.entrar('http://localhost:4200/#/operacoes/validacao');
		expect(r).toEqual({entrou: true, url: 'http://localhost:4200/#/dashboard', certificadora: 'PROGRAMA DEMONSTRAÇÃO'});
		expect(JSON.stringify(r)).not.toContain(SENHA);
		expect(log).toEqual(['libera-escrita', 'navegar http://localhost:4200/#/login/agro', 'restaura-escrita']);
	});

	it('sem login cadastrado para a origem, devolve o motivo e não toca na página', async () => {
		const {c, log, p} = painelFalso({comNavegador: true});
		p.modoCaptura = true;
		const nav = navegadorDoPainel(() => c, {credencial: () => ({ok: false, motivo: 'não há login do produto cadastrado'})});
		expect(await nav.entrar('http://localhost:4200')).toMatchObject({entrou: false, motivo: 'não há login do produto cadastrado'});
		expect(log).toEqual([]);
	});

	it('sem painel de pé: sem-navegador', async () => {
		await expect(navegadorDoPainel(() => null, {credencial}).entrar('localhost:4200')).rejects.toMatchObject({codigo: 'sem-navegador'});
	});
});

describe('a ponte entrega o navegador ao pi', () => {
	function ponteComVideo(expor?: () => Promise<NavegadorExposto>) {
		const raiz = raizDeTeste('x', {'src/videos/x/README.md': 'x'});
		gravarHistorico(raiz, 'x', ATE_O_TRATAMENTO);
		const adaptador = criarAdaptadorFalso(['s1']);
		const ponte = criarPonteReal({raiz, criarAdaptador: adaptador.criar, humano, intervaloDaVigiaMs: 40, expor, pastas: pastasDeTeste()});
		aFechar.push(() => ponte.fechar());
		return {ponte, adaptador};
	}

	it('o ambiente do pi leva HARNESS_NAVEGADOR e o token, e o servidor para quando a ponte fecha', async () => {
		let parou = false;
		const {ponte, adaptador} = ponteComVideo(async () => ({env: {[VARIAVEL_DO_NAVEGADOR]: 'http://127.0.0.1:4321', [VARIAVEL_DO_TOKEN_DO_NAVEGADOR]: 'tok'}, parar: async () => void (parou = true)}));
		expect(await ponte.enviar({tipo: 'sessao_nova', slug: 'x'})).toMatchObject({ok: true});
		expect(adaptador.ultima().pedido.env).toMatchObject({[VARIAVEL_DO_NAVEGADOR]: 'http://127.0.0.1:4321', [VARIAVEL_DO_TOKEN_DO_NAVEGADOR]: 'tok'});
		await ponte.fechar();
		expect(parou).toBe(true);
	});

	it('com o servidor padrão, sobe um de verdade em 127.0.0.1 com token', async () => {
		const {ponte, adaptador} = ponteComVideo();
		await ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const env = adaptador.ultima().pedido.env;
		expect(env[VARIAVEL_DO_NAVEGADOR]).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
		expect(env[VARIAVEL_DO_TOKEN_DO_NAVEGADOR]).toMatch(/^[0-9a-f]{48}$/);
		// sem painel de pé, o servidor responde "sem-navegador" (a aba Produto nunca foi montada neste processo)
		const cliente = new ClienteDoNavegador(env[VARIAVEL_DO_NAVEGADOR]!, env[VARIAVEL_DO_TOKEN_DO_NAVEGADOR]!);
		await expect(cliente.abrir('localhost:4200')).rejects.toMatchObject({codigo: 'sem-navegador'});
	});

	it('se o servidor local não sobe, a sessão abre mesmo assim (a ferramenta usa o navegador próprio)', async () => {
		const {ponte, adaptador} = ponteComVideo(async () => {
			throw new Error('porta ocupada');
		});
		expect(await ponte.enviar({tipo: 'sessao_nova', slug: 'x'})).toMatchObject({ok: true});
		expect(adaptador.ultima().pedido.env[VARIAVEL_DO_NAVEGADOR]).toBeUndefined();
	});

	it('uma sessão só sobe um servidor; a segunda sessão reaproveita', async () => {
		let subidas = 0;
		const {ponte, adaptador} = ponteComVideo(async () => (subidas++, {env: {[VARIAVEL_DO_NAVEGADOR]: 'http://127.0.0.1:1', [VARIAVEL_DO_TOKEN_DO_NAVEGADOR]: 't'}, parar: async () => {}}));
		await ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		adaptador.ultima().sair('o adaptador saiu (código 1)');
		await ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(subidas).toBe(1);
	});
});
