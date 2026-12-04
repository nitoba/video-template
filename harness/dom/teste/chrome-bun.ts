// Só dos testes. Roda no Bun (o Vitest roda no Node, que não tem Bun.WebView): abre cada HTML num Chrome de verdade, avalia a
// expressão e devolve o resultado em JSON. É assim que `pagina/medir.js` é testado com layout e estilo calculado reais, e não com um DOM de mentira.
//   entrada (stdin):  {"largura": 1000, "altura": 600, "casos": [{"html": "<div>...</div>", "expressao": "window.__hd.medirQuadro({...})"}]}
//   saída (stdout):   {"resultados": [... um por caso ...]}  ou  {"erro": "..."}
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {localizarChrome} from '../../navegador/chrome';

type Entrada = {largura: number; altura: number; casos: {html: string; expressao: string}[]};
type View = {navigate(u: string): Promise<void>; evaluate<T>(s: string): Promise<T>; close(): void};
const B = (globalThis as unknown as {Bun: {WebView: new (o: unknown) => View}}).Bun;

const entrada = JSON.parse(readFileSync(0, 'utf8')) as Entrada;
const medir = readFileSync(join(import.meta.dirname, '..', 'pagina', 'medir.js'), 'utf8');
const pasta = mkdtempSync(join(tmpdir(), 'dom-teste-'));
let codigo = 0;
let view: View | null = null;
try {
	const chrome = localizarChrome();
	if (!chrome) throw new Error('sem chrome-headless-shell');
	view = new B.WebView({width: entrada.largura, height: entrada.altura, backend: {type: 'chrome', path: chrome}});
	const resultados: unknown[] = [];
	for (const [i, c] of entrada.casos.entries()) {
		const arquivo = join(pasta, `caso-${i}.html`);
		writeFileSync(arquivo, `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0}</style></head><body>${c.html}</body></html>`);
		await view.navigate(`file://${arquivo}`);
		await view.evaluate(`(window.__hd = ${medir}, true)`);
		resultados.push(await view.evaluate(c.expressao));
	}
	console.log(JSON.stringify({resultados}));
} catch (e) {
	codigo = 1;
	console.log(JSON.stringify({erro: e instanceof Error ? e.message : String(e)}));
} finally {
	try {
		view?.close();
	} catch {}
	rmSync(pasta, {recursive: true, force: true});
}
process.exit(codigo);
