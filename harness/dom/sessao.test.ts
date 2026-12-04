// A sessão de quadros e o provedor, com um navegador falso que responde como a página do Remotion responderia e um `Bun` de mentira
// (o Vitest roda no Node). O Chrome de verdade está em pagina.test.ts e na integração.
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import type {Executor} from '../core/acoes';
import type {AchadoBruto} from './conferencia';
import type {PontoDaPagina} from './ponto';
import {criarProvedor} from './provedor';
import {SessaoDeQuadros, type Navegador} from './sessao';

type Servidor = {parou: boolean; fetch: (req: Request) => Response | Promise<Response>};

const COMP = {id: 'x', width: 1920, height: 1080, fps: 30, durationInFrames: 400, serializedResolvedPropsWithCustomSchema: '{}'};

class NavegadorFalso implements Navegador {
	expressoes: string[] = [];
	navegou: string[] = [];
	tamanho: [number, number] | null = null;
	fechou = false;
	emVoo = 0;
	maximoEmVoo = 0;
	ponto: PontoDaPagina | null = {tag: 'div', desenho: null, vazio: false, cadeia: [{src: 'src/videos/x/Video.tsx:142:7', componente: 'CardValidacao'}]};
	brutos: Record<number, AchadoBruto[]> = {};
	comps = [COMP];
	private quadro = 0;

	async navegar(url: string) {
		this.navegou.push(url);
	}
	async definirTamanho(w: number, h: number) {
		this.tamanho = [w, h];
	}
	async avaliar<T>(expressao: string): Promise<T> {
		this.expressoes.push(expressao);
		this.emVoo++;
		this.maximoEmVoo = Math.max(this.maximoEmVoo, this.emVoo);
		await new Promise((r) => setTimeout(r, 1));
		this.emVoo--;
		const setFrame = /remotion_setFrame\((\d+),/.exec(expressao);
		if (setFrame) this.quadro = Number(setFrame[1]);
		if (expressao.includes('getStaticCompositions()')) return this.comps as T;
		if (expressao.startsWith('window.__harnessDom.elementoNoPonto(')) return this.ponto as T;
		if (expressao.startsWith('window.__harnessDom.medirQuadro(')) return (this.brutos[this.quadro] ?? []) as T;
		return true as T;
	}
	async fechar() {
		this.fechou = true;
	}
}

let servidores: Servidor[] = [];
const raizes: string[] = [];

beforeEach(() => {
	servidores = [];
	vi.stubGlobal('Bun', {
		WebView: class {},
		serve: (o: {fetch: Servidor['fetch']}) => {
			const s: Servidor = {parou: false, fetch: o.fetch};
			servidores.push(s);
			return {port: 4000 + servidores.length, stop: () => void (s.parou = true)};
		},
		file: (caminho: string) => new Blob(existsSync(caminho) ? [readFileSync(caminho)] : []),
	});
});
afterEach(() => {
	vi.unstubAllGlobals();
	for (const r of raizes.splice(0)) rmSync(r, {recursive: true, force: true});
});

function raizComPacote(): {raiz: string; dir: string} {
	const raiz = mkdtempSync(join(tmpdir(), 'sessao-teste-'));
	raizes.push(raiz);
	const dir = join(raiz, 'pacote');
	mkdirSync(dir);
	writeFileSync(join(dir, 'index.html'), '<html><head></head><body></body></html>');
	writeFileSync(join(dir, 'bundle.js'), 'console.log(1)');
	mkdirSync(join(raiz, 'public', 'x'), {recursive: true});
	writeFileSync(join(raiz, 'public', 'x', 'foto.jpg'), 'jpg');
	return {raiz, dir};
}

async function abrir(nav = new NavegadorFalso(), quadro?: number) {
	const {raiz, dir} = raizComPacote();
	const sessao = await SessaoDeQuadros.abrir({dir, raiz, slug: 'x', abrir: async () => nav, quadro});
	return {sessao, nav, raiz, dir};
}

describe('SessaoDeQuadros', () => {
	it('abre o pacote servido localmente, põe o modo composição do Remotion e ajusta o tamanho do navegador à composição', async () => {
		const nav = new NavegadorFalso();
		nav.comps = [{...COMP, width: 1080, height: 1920}];
		const {sessao} = await abrir(nav);
		expect(nav.navegou).toEqual(['http://127.0.0.1:4001/index.html']);
		expect(nav.tamanho).toEqual([1080, 1920]);
		expect(sessao.comp).toMatchObject({id: 'x', width: 1080, height: 1920, durationInFrames: 400});
		const modo = nav.expressoes.find((e) => e.includes("type: 'composition'"))!;
		expect(modo).toContain('compositionName: "x"');
		expect(modo).toContain('compositionWidth: 1080');
		expect(nav.expressoes.some((e) => e.includes('__harnessDom = '))).toBe(true);
	});

	it('o servidor entrega o index.html com os globais do renderizador, o pacote, e a pasta public da raiz em /public/', async () => {
		const {dir, raiz} = await abrir(undefined, 126);
		const fetch = servidores[0]!.fetch;
		const index = await (await fetch(new Request('http://x/index.html'))).text();
		expect(index).toContain('window.remotion_initialFrame = 126');
		expect(await (await fetch(new Request('http://x/bundle.js'))).text()).toBe('console.log(1)');
		expect(await (await fetch(new Request('http://x/public/x/foto.jpg'))).text()).toBe('jpg');
		expect((await fetch(new Request('http://x/nao-existe.js'))).status).toBe(404);
		expect((await fetch(new Request('http://x/public/../pacote/index.html'))).status).toBeGreaterThanOrEqual(400);
		expect(existsSync(dir) && existsSync(raiz)).toBe(true);
	});

	it('uma composição que não está no pacote falha dizendo quais existem, e fecha o servidor e o navegador', async () => {
		const nav = new NavegadorFalso();
		nav.comps = [{...COMP, id: 'outro'}];
		await expect(abrir(nav)).rejects.toThrow(/composição "x" não está no pacote \(as que existem: outro\)/);
		expect(nav.fechou).toBe(true);
		expect(servidores[0]?.parou).toBe(true);
	});

	it('irParaQuadro arredonda e segura o quadro dentro do vídeo', async () => {
		const {sessao, nav} = await abrir();
		for (const q of [126.4, 99999, -5]) await sessao.irParaQuadro(q);
		const quadros = nav.expressoes.flatMap((e) => /remotion_setFrame\((\d+),/.exec(e)?.[1] ?? []);
		expect(quadros).toEqual(['126', '399', '0']);
	});

	it('pontoNoQuadro vai ao quadro, espera a página e pergunta pelo ponto', async () => {
		const {sessao, nav} = await abrir();
		const p = await sessao.pontoNoQuadro(126, 960, 540);
		expect(p?.cadeia[0]?.src).toBe('src/videos/x/Video.tsx:142:7');
		const ult = nav.expressoes.slice(-3);
		expect(ult[0]).toContain('remotion_setFrame(126,');
		expect(ult[1]).toContain('remotion_renderReady');
		expect(ult[2]).toBe('window.__harnessDom.elementoNoPonto(960, 540)');
	});

	it('uma coisa por vez na view: chamadas ao mesmo tempo esperam a anterior', async () => {
		const {sessao, nav} = await abrir();
		nav.maximoEmVoo = 0;
		await Promise.all([sessao.irParaQuadro(1), sessao.pontoNoQuadro(2, 1, 1), sessao.irParaQuadro(3), sessao.medirQuadroAtual({}), sessao.avaliar('1')]);
		expect(nav.maximoEmVoo).toBe(1);
	});

	it('uma chamada que falha não trava as seguintes', async () => {
		const {sessao, nav} = await abrir();
		const original = nav.avaliar.bind(nav);
		let falhar = true;
		nav.avaliar = (async (e: string) => {
			if (falhar && e.includes('remotion_setFrame')) {
				falhar = false;
				throw new Error('delayRender aberto');
			}
			return original(e);
		}) as typeof nav.avaliar;
		await expect(sessao.irParaQuadro(5)).rejects.toThrow('delayRender aberto');
		await expect(sessao.irParaQuadro(6)).resolves.toBeUndefined();
	});

	it('fechar para o servidor e fecha o navegador; depois disso nada mais roda, e fechar de novo não faz nada', async () => {
		const {sessao, nav} = await abrir();
		await sessao.fechar();
		expect(servidores[0]?.parou).toBe(true);
		expect(nav.fechou).toBe(true);
		await expect(sessao.irParaQuadro(1)).rejects.toThrow(/já foi fechada/);
		await sessao.fechar();
	});
});

describe('criarProvedor', () => {
	/** Uma raiz de projeto com timeline.json (marcos em 20, 100 e 300 quadros) e um `remotion bundle` falso. */
	function projeto() {
		const raiz = mkdtempSync(join(tmpdir(), 'provedor-teste-'));
		raizes.push(raiz);
		mkdirSync(join(raiz, 'src', 'videos', 'x'), {recursive: true});
		writeFileSync(join(raiz, 'src', 'index.ts'), '');
		writeFileSync(join(raiz, 'src', 'videos', 'x', 'timeline.json'), JSON.stringify({fps: 30, width: 1920, height: 1080, beat: 20, scenes: [{id: 'a', duration: 400}], marks: {abre: 1, meio: 5, fecho: 15}}));
		let bundles = 0;
		const executar: Executor = async (_c, args) => {
			bundles++;
			const saida = args.find((a) => a.startsWith('--out-dir='))!.slice('--out-dir='.length);
			mkdirSync(saida, {recursive: true});
			writeFileSync(join(saida, 'index.html'), '<html><head></head></html>');
			return {codigo: 0, stdout: '', stderr: ''};
		};
		return {raiz, executar, bundles: () => bundles};
	}

	it('x e y de 0 a 1 são fração da imagem (como o Estúdio grava o alvo): viram pixels da composição; de 1 para cima já são pixels', async () => {
		const {raiz, executar} = projeto();
		const nav = new NavegadorFalso();
		const provedor = criarProvedor({raiz, executar, abrir: async () => nav});
		const r = await provedor.elementoNoPonto('x', 126, 0.5, 0.25);
		expect(r.pixel).toEqual({x: 960, y: 270});
		expect(nav.expressoes.at(-1)).toBe('window.__harnessDom.elementoNoPonto(960, 270)');
		await provedor.elementoNoPonto('x', 126, 100, 200);
		expect(nav.expressoes.at(-1)).toBe('window.__harnessDom.elementoNoPonto(100, 200)');
		expect(r.elemento).toEqual({arquivo: 'src/videos/x/Video.tsx', linha: 142, coluna: 7, componente: 'CardValidacao'});
		await provedor.fechar();
	});

	it('um ponto fora do quadro dá um erro que diz como passar as coordenadas', async () => {
		const {raiz, executar} = projeto();
		const nav = new NavegadorFalso();
		nav.ponto = null;
		const provedor = criarProvedor({raiz, executar, abrir: async () => nav});
		await expect(provedor.elementoNoPonto('x', 1, 5000, 5000)).rejects.toThrow(/fora do quadro de 1920x1080.*pixels da composição.*frações/);
		await provedor.fechar();
	});

	it('a sessão do vídeo é reaproveitada entre as chamadas (um pacote, um navegador) e fecha depois de um tempo parada', async () => {
		const {raiz, executar, bundles} = projeto();
		let aberturas = 0;
		const navs: NavegadorFalso[] = [];
		const provedor = criarProvedor({
			raiz,
			executar,
			ociosoMs: 30,
			abrir: async () => {
				aberturas++;
				const n = new NavegadorFalso();
				navs.push(n);
				return n;
			},
		});
		await provedor.elementoNoPonto('x', 1, 10, 10);
		await provedor.elementoNoPonto('x', 2, 10, 10);
		expect(aberturas).toBe(1);
		expect(bundles()).toBe(1);
		await new Promise((r) => setTimeout(r, 80));
		expect(navs[0]?.fechou).toBe(true);
		await provedor.elementoNoPonto('x', 3, 10, 10);
		expect(aberturas).toBe(2);
		expect(bundles()).toBe(1); // o pacote do disco continua valendo
		await provedor.fechar();
		expect(navs[1]?.fechou).toBe(true);
	});

	it('medirMarcos mede o quadro de cada marco e o fim do hold, e devolve os achados com quadro, marco e data-src', async () => {
		const {raiz, executar} = projeto();
		const nav = new NavegadorFalso();
		nav.brutos[100] = [{tipo: 'contraste_baixo', texto: 'cinza sobre branco.', cadeia: [{src: 'src/videos/x/Video.tsx:20:3', componente: 'span'}]}];
		nav.brutos[398] = [{tipo: 'fora_da_area_segura', texto: 'na borda.', cadeia: [{src: 'src/videos/x/Video.tsx:30:3', componente: 'div'}]}];
		const provedor = criarProvedor({raiz, executar, abrir: async () => nav});
		const m = await provedor.medirMarcos('x');
		expect(m).toMatchObject({ok: true, marcos: 3, quadros: [20, 98, 100, 298, 300, 398]});
		expect(m.achados.map((a) => [a.tipo, a.quadro, a.marco])).toEqual([
			['contraste_baixo', 100, 'meio'],
			['fora_da_area_segura', 398, 'fecho'],
		]);
		expect(m.achados[0]?.elemento).toMatchObject({arquivo: 'src/videos/x/Video.tsx', linha: 20});
		const medidos = nav.expressoes.flatMap((e) => /remotion_setFrame\((\d+),/.exec(e)?.[1] ?? []).map(Number);
		expect(medidos).toEqual([20, 98, 100, 298, 300, 398]);
		await provedor.fechar();
	});

	it('o margem pedida chega à página; sem timeline.json não há onde medir', async () => {
		const {raiz, executar} = projeto();
		const nav = new NavegadorFalso();
		const provedor = criarProvedor({raiz, executar, abrir: async () => nav});
		await provedor.medirMarcos('x', {margem: 0.05});
		expect(nav.expressoes.find((e) => e.startsWith('window.__harnessDom.medirQuadro('))).toContain('"margem":0.05');
		await expect(provedor.medirMarcos('sem-video')).rejects.toThrow(/timeline.json não existe/);
		await provedor.fechar();
	});
});
