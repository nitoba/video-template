// Captura de tela de uma página local com o Chrome do Remotion, por DevTools (CDP).
// O `--screenshot` do chrome-headless-shell trava neste ambiente; o CDP não.
import {writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';

const RAIZ = resolve(import.meta.dir, '../../..');
export const CHROME = join(RAIZ, 'node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell');

export async function capturar(arquivoHtml: string, saida: string, largura: number, altura: number, esperaMs = 600) {
	const porta = 9300 + Math.floor(Math.random() * 500);
	const proc = Bun.spawn([CHROME, '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${porta}`, 'about:blank'], {stdout: 'ignore', stderr: 'ignore'});
	try {
		let alvo: {webSocketDebuggerUrl: string} | undefined;
		for (let n = 0; n < 60 && !alvo; n++) {
			try {
				const lista = (await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json()) as {type: string; webSocketDebuggerUrl: string}[];
				alvo = lista.find((t) => t.type === 'page');
			} catch {}
			if (!alvo) await Bun.sleep(200);
		}
		if (!alvo) throw new Error('Chrome não respondeu');
		const ws = new WebSocket(alvo.webSocketDebuggerUrl);
		await new Promise((ok) => (ws.onopen = ok));
		let id = 0;
		const pend = new Map<number, (v: any) => void>();
		let carregou: () => void = () => {};
		const aoCarregar = new Promise<void>((ok) => (carregou = ok));
		ws.onmessage = (m) => {
			const d = JSON.parse(String(m.data));
			if (d.id && pend.has(d.id)) pend.get(d.id)!(d.result);
			if (d.method === 'Page.loadEventFired') carregou();
		};
		const cmd = (method: string, params: object = {}) => new Promise<any>((ok) => {
			const i = ++id;
			pend.set(i, ok);
			ws.send(JSON.stringify({id: i, method, params}));
		});
		await cmd('Page.enable');
		await cmd('Emulation.setDeviceMetricsOverride', {width: largura, height: altura, deviceScaleFactor: 1, mobile: false});
		await cmd('Page.navigate', {url: `file://${resolve(arquivoHtml)}`});
		await aoCarregar;
		await Bun.sleep(esperaMs);
		const r = await cmd('Page.captureScreenshot', {format: 'png'});
		writeFileSync(saida, Buffer.from(r.data, 'base64'));
		ws.close();
	} finally {
		proc.kill();
	}
}
