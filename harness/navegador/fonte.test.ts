import {describe, expect, it} from 'vitest';
import {criarFonteDeNavegador, type OpcoesDaFonte, type PaginaDeCaptura} from './fonte';
import {criarRestos, criarTroca} from './pagina';
import {ErroDoNavegadorDeCaptura, rotuloQueGrava, type Par} from './protocolo';

/** Uma página falsa: o "DOM" é uma lista de textos, e os scripts da página são reconhecidos pelo trecho que os distingue. */
function paginaFalsa(inicio: {textos?: string[]; login?: boolean; clique?: Record<string, unknown>; medidas?: Record<string, unknown>; modoCaptura?: boolean} = {}) {
	const chamadas: string[] = [];
	const f = {
		textos: inicio.textos ?? [],
		login: inicio.login ?? false,
		modoCaptura: inicio.modoCaptura ?? true,
		largura: 1440,
		altura: 900,
		escala: 2,
		bloqueios: [] as unknown[],
		estaTravado: false,
		url: 'http://localhost:4200/#/atendimentos',
		/** Roda quando a página "repinta": devolve o original depois da primeira abreviação (um framework que renderiza de novo). */
		repintarDepois: undefined as (() => void) | undefined,
		erroDeNavegacao: null as string | null,
		chamadas,
		async avaliar<T>(expr: string): Promise<T> {
			if (expr.includes('let trocas = 0')) {
				const pares = JSON.parse(/criarTroca\((\[.*\])\);\s*let trocas/s.exec(expr)![1]!) as Par[];
				const troca = criarTroca(pares);
				let trocas = 0;
				f.textos = f.textos.map((t) => {
					const novo = troca(t);
					if (novo !== t) trocas++;
					return novo;
				});
				chamadas.push('abreviar');
				return {trocas} as T;
			}
			if (expr.includes('const sobrou = []')) {
				const pares = JSON.parse(/criarRestos\((\[.*\])\);\s*const sobrou/s.exec(expr)![1]!) as Par[];
				const restos = criarRestos(pares);
				chamadas.push('sobras');
				const sobrou = f.textos.flatMap((t) => restos(t).map((de) => ({de, onde: '<td> texto'})));
				f.repintarDepois?.();
				return {sobrou} as T;
			}
			if (expr.includes('location.href')) return {url: f.url, titulo: 'Produto', login: f.login} as T;
			if (expr.includes('scrollIntoView')) {
				chamadas.push('clique-medido');
				return (inicio.clique ?? {achou: true, x: 100, y: 50, rotulo: 'Validação', envio: false, coberto: false}) as T;
			}
			if (expr.includes('window.innerWidth')) return (inicio.medidas ?? {medidas: []}) as T;
			if (expr.includes('achou: !!localizar')) return {achou: true} as T;
			throw new Error(`script desconhecido: ${expr.slice(0, 80)}`);
		},
		async clicar(x: number, y: number) {
			chamadas.push(`clicar ${x},${y}`);
		},
		async capturar() {
			chamadas.push('capturar');
			return Buffer.from('png');
		},
		async navegar(url: string) {
			chamadas.push(`navegar ${url}`);
			return f.erroDeNavegacao;
		},
		async definirTamanho(t: {largura: number; altura: number}) {
			chamadas.push(`tamanho ${t.largura}x${t.altura}`);
			f.largura = t.largura;
			f.altura = t.altura;
		},
		async definirModoCaptura(ligado: boolean) {
			chamadas.push(`captura ${ligado}`);
			f.modoCaptura = ligado;
		},
		liberarEscrita(l: unknown) {
			chamadas.push(l ? 'libera-escrita' : 'restaura-escrita');
		},
	};
	return f satisfies PaginaDeCaptura & Record<string, unknown>;
}

const fonteDe = (pagina: PaginaDeCaptura | null, extra: Partial<OpcoesDaFonte> = {}) => criarFonteDeNavegador({origem: 'estudio', pagina: () => pagina, respiroMs: 0, ...extra});
const falha = async (p: Promise<unknown>): Promise<ErroDoNavegadorDeCaptura> => {
	try {
		await p;
	} catch (e) {
		expect(e).toBeInstanceOf(ErroDoNavegadorDeCaptura);
		return e as ErroDoNavegadorDeCaptura;
	}
	throw new Error('esperava uma falha');
};

const WESLEY: Par[] = [{de: 'Wesley Santos', para: 'Wesley S.'}];

describe('abreviar', () => {
	it('troca nos textos e confere que nenhum original sobrou', async () => {
		const p = paginaFalsa({textos: ['Técnico: Wesley Santos', 'outro', 'Wesley Santos de novo']});
		const r = await fonteDe(p).abreviar(WESLEY);
		expect(r).toEqual({trocas: 2, sobrou: []});
		expect(p.textos).toEqual(['Técnico: Wesley S.', 'outro', 'Wesley S. de novo']);
	});

	it('par inválido é recusado antes de tocar a página', async () => {
		const p = paginaFalsa();
		expect((await falha(fonteDe(p).abreviar([{de: '', para: 'x'}]))).codigo).toBe('invalido');
		expect((await falha(fonteDe(p).abreviar([{de: 'a', para: 'a'}]))).codigo).toBe('invalido');
		expect(p.chamadas).toEqual([]);
	});
});

describe('capturar', () => {
	it('recusa sem o modo captura, e não toca em nada', async () => {
		const p = paginaFalsa({modoCaptura: false, textos: ['Wesley Santos']});
		const e = await falha(fonteDe(p).capturar({pares: WESLEY}));
		expect(e.codigo).toBe('modo-captura');
		expect(p.chamadas).toEqual([]);
		expect(p.textos).toEqual(['Wesley Santos']);
	});

	it('recusa uma página que pede login: não captura e não digita nada', async () => {
		const p = paginaFalsa({login: true});
		const e = await falha(fonteDe(p).capturar({pares: []}));
		expect(e.codigo).toBe('login');
		expect(p.chamadas).not.toContain('capturar');
	});

	it('abrevia, confere, captura e confere de novo, nesta ordem, e devolve o PNG e as trocas', async () => {
		const p = paginaFalsa({textos: ['Wesley Santos']});
		const c = await fonteDe(p).capturar({pares: WESLEY});
		expect(p.chamadas).toEqual(['abreviar', 'sobras', 'abreviar', 'sobras', 'capturar', 'sobras']);
		expect(c).toMatchObject({png: Buffer.from('png'), tamanho: {largura: 1440, altura: 900}, escala: 2, trocas: 1});
	});

	it('recusa a captura quando sobra o original, e a imagem nunca sai', async () => {
		const p = paginaFalsa({textos: ['Wesley Santos']});
		p.avaliar = (async (expr: string) => {
			if (expr.includes('let trocas = 0')) return {trocas: 0};
			if (expr.includes('const sobrou = []')) return {sobrou: [{de: 'Wesley Santos', onde: '<td> texto'}]};
			return {url: p.url, titulo: '', login: false};
		}) as never;
		const e = await falha(fonteDe(p).capturar({pares: WESLEY}));
		expect(e.codigo).toBe('sobrou-original');
		expect(e.message).toMatch(/"Wesley Santos" em <td> texto/);
		expect(e.message).toMatch(/Nada foi capturado/);
		expect(p.chamadas).not.toContain('capturar');
	});

	it('a página que repinta o original entre a abreviação e a imagem: a imagem é descartada', async () => {
		const p = paginaFalsa({textos: ['Wesley Santos']});
		const capturar = p.capturar.bind(p);
		p.capturar = async () => {
			p.textos = ['Wesley Santos']; // repintou depois do disparo
			return capturar();
		};
		const e = await falha(fonteDe(p).capturar({pares: WESLEY}));
		expect(e.codigo).toBe('sobrou-original');
		expect(e.message).toMatch(/Logo depois da captura/);
	});

	it('um repaint entre as duas abreviações é reabreviado antes da imagem', async () => {
		const p = paginaFalsa({textos: ['Wesley Santos']});
		let vezes = 0;
		p.repintarDepois = () => {
			if (++vezes === 1) p.textos = [...p.textos, 'Wesley Santos']; // depois da 1ª conferência o framework devolve um original
		};
		const c = await fonteDe(p).capturar({pares: WESLEY});
		expect(c.trocas).toBe(2);
		expect(p.textos).toEqual(['Wesley S.', 'Wesley S.']);
	});

	it('o tamanho pedido vale só para a captura: a janela volta ao que era, mesmo com falha', async () => {
		const p = paginaFalsa();
		await fonteDe(p).capturar({pares: [], tamanho: {largura: 1680, altura: 1050}});
		expect(p.chamadas.filter((c) => c.startsWith('tamanho'))).toEqual(['tamanho 1680x1050', 'tamanho 1440x900']);
		expect(p.largura).toBe(1440);

		const q = paginaFalsa({login: false});
		q.capturar = async () => {
			throw new Error('o Chrome caiu');
		};
		await expect(fonteDe(q).capturar({pares: [], tamanho: {largura: 1680, altura: 1050}})).rejects.toThrow('o Chrome caiu');
		expect(q.largura).toBe(1440);
	});

	it('sem página aberta é sem-navegador, com o pedido de abrir a aba Produto no Estúdio', async () => {
		const e = await falha(fonteDe(null).capturar({pares: []}));
		expect(e.codigo).toBe('sem-navegador');
		expect(e.message).toMatch(/aba Produto/);
	});

	it('um navegador travado é "travou"', async () => {
		const p = paginaFalsa();
		p.estaTravado = true;
		expect((await falha(fonteDe(p).capturar({pares: []}))).codigo).toBe('travou');
	});
});

describe('clicar', () => {
	it('clica no centro medido, com o modo captura ligado', async () => {
		const p = paginaFalsa();
		expect(await fonteDe(p).clicar({texto: 'Validação'})).toEqual({x: 100, y: 50, rotulo: 'Validação'});
		expect(p.chamadas).toEqual(['clique-medido', 'clicar 100,50']);
	});

	it('com o modo captura desligado, nem mede', async () => {
		const p = paginaFalsa({modoCaptura: false});
		expect((await falha(fonteDe(p).clicar({seletor: '#a'}))).codigo).toBe('modo-captura');
		expect(p.chamadas).toEqual([]);
	});

	it('recusa o que grava dados: botão de envio e rótulo de escrita', async () => {
		const envio = paginaFalsa({clique: {achou: true, x: 1, y: 1, rotulo: 'Continuar', envio: true, coberto: false}});
		expect((await falha(fonteDe(envio).clicar({seletor: 'button'}))).codigo).toBe('acao-que-grava');
		expect(envio.chamadas).not.toContain('clicar 1,1');

		for (const rotulo of ['Salvar', 'Ligar validação', 'Dispensar', 'Tratar atendimento', 'Pré-carregar', 'Enviar e-mail', 'Excluir']) {
			const p = paginaFalsa({clique: {achou: true, x: 1, y: 1, rotulo, envio: false, coberto: false}});
			expect((await falha(fonteDe(p).clicar({texto: rotulo}))).codigo).toBe('acao-que-grava');
		}
	});

	it('uma aba de navegação passa', async () => {
		for (const rotulo of ['Validação', 'Atendimentos', 'Verificações', 'Assinaturas', 'Detalhes']) expect(rotuloQueGrava(rotulo)).toBe(false);
	});

	it('alvo coberto ou ausente não clica', async () => {
		const coberto = paginaFalsa({clique: {achou: true, x: 1, y: 1, rotulo: 'Aba', envio: false, coberto: true}});
		expect((await falha(fonteDe(coberto).clicar({seletor: '#a'}))).codigo).toBe('alvo-nao-achado');
		const ausente = paginaFalsa({clique: {achou: false}});
		expect((await falha(fonteDe(ausente).clicar({seletor: '#a'}))).codigo).toBe('alvo-nao-achado');
	});

	it('exige exatamente um de seletor e texto', async () => {
		const p = paginaFalsa();
		expect((await falha(fonteDe(p).clicar({}))).codigo).toBe('invalido');
		expect((await falha(fonteDe(p).clicar({seletor: 'a', texto: 'b'}))).codigo).toBe('invalido');
	});
});

describe('medir', () => {
	it('devolve a caixa e o centro arredondado, e acusa o que está fora da janela', async () => {
		const p = paginaFalsa({
			medidas: {
				medidas: [
					{nome: 'abaValidacao', achou: true, caixa: {x: 1100.4, y: 170.2, largura: 160.5, altura: 40}, dentro: true},
					{nome: 'rodape', achou: true, caixa: {x: 10, y: 1000, largura: 100, altura: 30}, dentro: false},
				],
			},
		});
		const m = await fonteDe(p).medir([
			{nome: 'abaValidacao', alvo: {texto: 'Validação'}},
			{nome: 'rodape', alvo: {seletor: 'footer'}},
		]);
		expect(m.map((x) => [x.nome, x.ponto, x.dentro])).toEqual([
			['abaValidacao', {x: 1181, y: 190}, true],
			['rodape', {x: 60, y: 1015}, false],
		]);
	});

	it('falha nomeando o que não achou', async () => {
		const p = paginaFalsa({medidas: {medidas: [{nome: 'a', achou: false}, {nome: 'b', achou: true, caixa: {x: 0, y: 0, largura: 1, altura: 1}, dentro: true}]}});
		const e = await falha(fonteDe(p).medir([{nome: 'a', alvo: {seletor: '#a'}}, {nome: 'b', alvo: {seletor: '#b'}}]));
		expect(e.codigo).toBe('alvo-nao-achado');
		expect(e.message).toContain('a.');
	});
});

describe('abrir, o modo captura e o véu', () => {
	it('abre numa página que já existe ligando o bloqueio antes de navegar', async () => {
		const p = paginaFalsa({modoCaptura: false});
		await fonteDe(p).abrir('localhost:4200/#/x');
		expect(p.chamadas.slice(0, 2)).toEqual(['captura true', 'navegar http://localhost:4200/#/x']);
	});

	it('uma SPA que só redireciona para o login depois de subir: o estado de abrir já vê o login', async () => {
		const p = paginaFalsa();
		const lerOriginal = p.avaliar.bind(p);
		let leituras = 0;
		p.avaliar = async <T>(expr: string): Promise<T> => {
			if (expr.includes('location.href') && ++leituras === 2) {
				p.login = true; // a guarda de rota rodou depois do carregamento
				p.url = 'http://localhost:4200/#/login/agro?returnUrl=%2Fvalidacao';
			}
			return lerOriginal<T>(expr);
		};
		const e = await fonteDe(p, {respiroMs: 30}).abrir('localhost:4200/#/validacao');
		expect(e).toMatchObject({loginPendente: true, url: 'http://localhost:4200/#/login/agro?returnUrl=%2Fvalidacao'});
	});

	it('sem página, pede ao dono do navegador que abra (o Estúdio abre o painel)', async () => {
		let aberta: PaginaDeCaptura | null = null;
		const aposAbrir = paginaFalsa();
		const abertas: string[] = [];
		const fonte = fonteDe(null, {
			pagina: () => aberta,
			abrir: async (url) => {
				abertas.push(url);
				aberta = aposAbrir;
			},
		});
		const e = await fonte.abrir('http://localhost:4200/');
		expect(abertas).toEqual(['http://localhost:4200/']);
		expect(e).toMatchObject({aberto: true, modoCaptura: true, origem: 'estudio'});
	});

	it('servidor fora vira "servidor-fora"; outro erro de rede, "erro"', async () => {
		const p = paginaFalsa();
		p.erroDeNavegacao = 'net::ERR_CONNECTION_REFUSED';
		expect((await falha(fonteDe(p).abrir('localhost:1'))).codigo).toBe('servidor-fora');
		p.erroDeNavegacao = 'net::ERR_CERT_INVALID';
		expect((await falha(fonteDe(p).abrir('localhost:1'))).codigo).toBe('erro');
	});

	it('o estado diz se há login pendente, o modo captura e as escritas barradas', async () => {
		const p = paginaFalsa({login: true});
		p.bloqueios.push({}, {});
		expect(await fonteDe(p).estado()).toMatchObject({aberto: true, loginPendente: true, modoCaptura: true, bloqueios: 2, tamanho: {largura: 1440, altura: 900}, escala: 2});
		expect(await fonteDe(null).estado()).toMatchObject({aberto: false});
	});

	it('o véu e o encerramento vão ao dono do navegador', async () => {
		const veus: unknown[] = [];
		let encerrou = false;
		const f = fonteDe(paginaFalsa(), {veu: (v) => void veus.push(v), encerrar: async () => void (encerrou = true)});
		await f.veu({atual: 3, total: 6, nome: 'lista'});
		await f.veu(null);
		await f.encerrar();
		expect(veus).toEqual([{atual: 3, total: 6, nome: 'lista'}, null]);
		expect(encerrou).toBe(true);
	});
});
