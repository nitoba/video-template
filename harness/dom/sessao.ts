// A sessão de quadros: abre o pacote do Remotion (com `data-src`) num `Bun.WebView`, vai para um quadro de uma composição e
// responde sobre o DOM dele. É o mesmo caminho do renderizador do Remotion (`remotion_setBundleMode`, `remotion_setFrame`),
// então o que se mede é o que o render desenha.
//
// Regras do Bun.WebView (harness/experimentos/bun-webview/README.md): um `cdp()` ou `evaluate()` em voo por view, então tudo
// passa por uma fila; o Chrome é um só por processo Bun, de modo que fechar uma sessão fecha a view, não o navegador (o painel
// do Estúdio pode estar usando o mesmo). Só `encerrarChrome` (a linha de comando) faz `Browser.close`.
// Só roda no Bun. Os testes passam um `AbrirNavegador` falso.
import {readFileSync} from 'node:fs';
import {join, normalize, resolve, sep} from 'node:path';
import {localizarChrome} from '../navegador/chrome';
import {htmlDoPacote} from './pacote';
import type {PontoDaPagina} from './ponto';

/** O pedaço do Bun.WebView que a sessão usa (o root não tem os tipos do Bun). */
export type Navegador = {
	navegar(url: string): Promise<void>;
	/** Avalia uma expressão na página e devolve o valor (JSON). */
	avaliar<T = unknown>(expressao: string): Promise<T>;
	definirTamanho(largura: number, altura: number): Promise<void>;
	fechar(): Promise<void>;
};

export type AbrirNavegador = (o: {largura: number; altura: number}) => Promise<Navegador>;

type WebViewDoBun = {
	navigate(url: string): Promise<void>;
	evaluate<T>(script: string): Promise<T>;
	cdp(metodo: string, params?: Record<string, unknown>): Promise<unknown>;
	close(): void;
};
type BunDoWebView = {
	WebView: new (o: {width: number; height: number; backend: {type: 'chrome'; path: string; argv?: string[]}}) => WebViewDoBun;
	serve(o: {port: number; hostname: string; fetch(req: Request): Response | Promise<Response>}): {port: number; stop(fechar?: boolean): void};
	file(caminho: string): Blob;
};

function bun(): BunDoWebView {
	const b = (globalThis as {Bun?: BunDoWebView}).Bun;
	if (!b?.WebView) throw new Error('O elemento_no_ponto e a conferência do DOM precisam do Bun (Bun.WebView). Rode pelo Bun, não pelo Node.');
	return b;
}

/** Quanto esperar por uma chamada à página antes de desistir. */
const ESPERA_MS = 60_000;

const comLimite = <T>(p: Promise<T>, ms: number, o: string): Promise<T> =>
	new Promise<T>((ok, erro) => {
		const t = setTimeout(() => erro(new Error(`${o}: passou de ${ms} ms.`)), ms);
		p.then(
			(v) => (clearTimeout(t), ok(v)),
			(e) => (clearTimeout(t), erro(e)),
		);
	});

/** O navegador de verdade: `Bun.WebView` com o chrome-headless-shell do Remotion. Chrome por software, por isso o ANGLE do SwiftShader (WebGL do three e do Skia). */
export const navegadorDoBun: AbrirNavegador = async ({largura, altura}) => {
	const B = bun();
	const chrome = localizarChrome();
	if (!chrome) throw new Error('O chrome-headless-shell do Remotion não está instalado (bunx remotion browser ensure).');
	const view = new B.WebView({width: largura, height: altura, backend: {type: 'chrome', path: chrome, argv: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars']}});
	return {
		navegar: (url) => comLimite(view.navigate(url), ESPERA_MS, 'navegar'),
		avaliar: <T>(expressao: string) => comLimite(view.evaluate<T>(expressao), ESPERA_MS, 'avaliar'),
		definirTamanho: async (w, h) => void (await view.cdp('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: false})),
		fechar: async () => {
			try {
				view.close();
			} catch {}
		},
	};
};

/** Um servidor local do pacote: o `index.html` com os globais do renderizador e `/public/*` direto da pasta `public/` da raiz. */
function servirPacote(dir: string, raiz: string, quadroInicial: number) {
	const B = bun();
	const publica = resolve(raiz, 'public');
	const servidor = B.serve({
		port: 0,
		hostname: '127.0.0.1',
		fetch(req) {
			const {pathname} = new URL(req.url);
			if (pathname === '/' || pathname === '/index.html') return new Response(htmlDoPacote(dir, quadroInicial), {headers: {'content-type': 'text/html; charset=utf-8'}});
			const caminho = decodeURIComponent(pathname);
			const [base, relativo] = caminho.startsWith('/public/') ? [publica, caminho.slice('/public/'.length)] : [dir, caminho.slice(1)];
			const arquivo = resolve(base, normalize(relativo));
			if (arquivo !== base && !arquivo.startsWith(base + sep)) return new Response('fora da pasta', {status: 403});
			const f = B.file(arquivo);
			return f.size > 0 || relativo === '' ? new Response(f) : new Response('não achei', {status: 404});
		},
	});
	return {url: `http://127.0.0.1:${servidor.port}/index.html`, parar: () => servidor.stop(true)};
}

/** O script que roda na página, lido na primeira vez que alguém abre uma sessão. */
let paginaMedir: string | null = null;
const lerPaginaMedir = () => (paginaMedir ??= readFileSync(join(import.meta.dirname, 'pagina', 'medir.js'), 'utf8'));

type CompDoRemotion = {id: string; width: number; height: number; fps: number; durationInFrames: number; serializedResolvedPropsWithCustomSchema: string};

const esperaPronto = (limiteMs: number) => `new Promise((ok, erro) => {
	const t0 = Date.now();
	const i = setInterval(() => {
		if (window.remotion_cancelledError !== undefined) { clearInterval(i); erro(new Error(String(window.remotion_cancelledError).split('\\n')[0])); }
		else if (window.remotion_renderReady === true) { clearInterval(i); document.fonts.ready.then(() => ok(true)); }
		else if (Date.now() - t0 > ${limiteMs}) { clearInterval(i); erro(new Error('a página não ficou pronta em ${limiteMs} ms (delayRender aberto?)')); }
	}, 15);
})`;

export class SessaoDeQuadros {
	private cauda: Promise<unknown> = Promise.resolve();
	private fechada = false;
	/** Quanto cada fase da abertura levou, em ms, para o relatório. */
	readonly tempos: Record<string, number> = {};

	private constructor(
		private readonly nav: Navegador,
		private readonly parar: () => void,
		readonly comp: {id: string; width: number; height: number; fps: number; durationInFrames: number},
	) {}

	/** Abre o navegador no pacote e deixa a composição pronta. `quadro` é o primeiro quadro que a página desenha. */
	static async abrir(o: {dir: string; raiz: string; slug: string; abrir?: AbrirNavegador; quadro?: number}): Promise<SessaoDeQuadros> {
		const t0 = performance.now();
		const servidor = servirPacote(o.dir, o.raiz, o.quadro ?? 0);
		let nav: Navegador | null = null;
		try {
			nav = await (o.abrir ?? navegadorDoBun)({largura: 1920, altura: 1080});
			await nav.navegar(servidor.url);
			const tNavegou = performance.now();
			await nav.avaliar(`new Promise((ok, erro) => { const t0 = Date.now(); const i = setInterval(() => { if (typeof window.remotion_setBundleMode === 'function' && typeof window.getStaticCompositions === 'function') { clearInterval(i); ok(true); } else if (Date.now() - t0 > 30000) { clearInterval(i); erro(new Error('o pacote do Remotion não carregou')); } }, 25); })`);
			await nav.avaliar(`window.remotion_setBundleMode({type: 'evaluation'})`);
			await nav.avaliar(esperaPronto(30_000));
			const comps = await nav.avaliar<CompDoRemotion[]>('window.getStaticCompositions()');
			const c = comps.find((x) => x.id === o.slug);
			if (!c) throw new Error(`A composição "${o.slug}" não está no pacote (as que existem: ${comps.map((x) => x.id).join(', ')}). Registre o vídeo em src/videos/index.ts.`);
			await nav.definirTamanho(c.width, c.height);
			await nav.avaliar(
				`window.remotion_setBundleMode({type: 'composition', compositionName: ${JSON.stringify(c.id)}, serializedResolvedPropsWithSchema: ${JSON.stringify(c.serializedResolvedPropsWithCustomSchema)}, compositionDurationInFrames: ${c.durationInFrames}, compositionFps: ${c.fps}, compositionHeight: ${c.height}, compositionWidth: ${c.width}, compositionDefaultCodec: 'h264', compositionDefaultOutName: null, compositionDefaultVideoImageFormat: 'jpeg', compositionDefaultPixelFormat: 'yuv420p', compositionDefaultProResProfile: null, compositionDefaultSampleRate: 48000})`,
			);
			await nav.avaliar(esperaPronto(60_000));
			await nav.avaliar(`(window.__harnessDom = ${lerPaginaMedir()}, true)`);
			const s = new SessaoDeQuadros(nav, servidor.parar, {id: c.id, width: c.width, height: c.height, fps: c.fps, durationInFrames: c.durationInFrames});
			s.tempos.navegar = Math.round(tNavegou - t0);
			s.tempos.abrir = Math.round(performance.now() - t0);
			return s;
		} catch (e) {
			servidor.parar();
			await nav?.fechar();
			throw e;
		}
	}

	/** Uma coisa por vez na view: cada chamada espera a anterior, mesmo que ela tenha falhado. */
	private enfileirar<T>(f: () => Promise<T>): Promise<T> {
		const r = this.cauda.then(() => (this.fechada ? Promise.reject(new Error('A sessão de quadros já foi fechada.')) : f()));
		this.cauda = r.catch(() => {});
		return r;
	}

	/** Leva a página ao quadro e espera os `delayRender` e as fontes. */
	irParaQuadro(quadro: number): Promise<void> {
		const q = Math.min(Math.max(0, Math.round(quadro)), this.comp.durationInFrames - 1);
		return this.enfileirar(async () => {
			await this.nav.avaliar(`window.remotion_setFrame(${q}, ${JSON.stringify(this.comp.id)}, 1)`);
			await this.nav.avaliar(esperaPronto(60_000));
		});
	}

	/** O que a página diz de um ponto do quadro atual (coordenadas da composição, as mesmas do MP4). */
	pontoNoQuadro(quadro: number, x: number, y: number): Promise<PontoDaPagina | null> {
		return this.enfileirar(async () => {
			await this.nav.avaliar(`window.remotion_setFrame(${Math.min(Math.max(0, Math.round(quadro)), this.comp.durationInFrames - 1)}, ${JSON.stringify(this.comp.id)}, 1)`);
			await this.nav.avaliar(esperaPronto(60_000));
			return this.nav.avaliar<PontoDaPagina | null>(`window.__harnessDom.elementoNoPonto(${x}, ${y})`);
		});
	}

	/** Mede o quadro atual (depois de `irParaQuadro`). */
	medirQuadroAtual<T = unknown>(opcoes: {margem?: number}): Promise<T> {
		return this.enfileirar(() => this.nav.avaliar<T>(`window.__harnessDom.medirQuadro(${JSON.stringify({largura: this.comp.width, altura: this.comp.height, ...opcoes})})`));
	}

	/** Uma expressão qualquer na página (os testes e o diagnóstico). */
	avaliar<T = unknown>(expressao: string): Promise<T> {
		return this.enfileirar(() => this.nav.avaliar<T>(expressao));
	}

	async fechar(): Promise<void> {
		if (this.fechada) return;
		await this.cauda;
		this.fechada = true;
		this.parar();
		await this.nav.fechar();
	}
}
