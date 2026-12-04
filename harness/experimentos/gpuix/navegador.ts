// Navegador do painel: Bun.WebView (chrome-headless-shell do Remotion) + pagina de teste + transmissao.
// As regras do Bun.WebView vem do spike em ../bun-webview: um cdp() em voo por view (fila serial), ack de cada quadro.
import { readdirSync, readFileSync } from "node:fs";

export const CHROME =
  process.env.SPIKE_CHROME ??
  "/var/home/nitoba/Documents/repos/ibs/repos/video-template/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell";

export const PAGINA_W = 1280;
export const PAGINA_H = 720;

const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Painel de teste</title>
<style>
 html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#101820;color:#fff;font:20px system-ui,sans-serif}
 #quadro{position:absolute;left:24px;top:24px;font:700 96px monospace;color:#7fe0ff}
 #barra{position:absolute;left:0;top:150px;height:40px;width:240px;background:linear-gradient(90deg,#f0a,#0af)}
 #grade{position:absolute;left:0;top:200px;right:0;bottom:120px;
   background-image:linear-gradient(#ffffff18 1px,transparent 1px),linear-gradient(90deg,#ffffff18 1px,transparent 1px);background-size:80px 80px}
 #marca{position:absolute;width:24px;height:24px;margin:-12px 0 0 -12px;border:3px solid #ff3860;border-radius:50%;display:none}
 #campo{position:absolute;left:24px;bottom:40px;width:640px;font:28px system-ui;padding:10px 14px;border:3px solid #7fe0ff;background:#0b1117;color:#fff;border-radius:10px}
 #leitura{position:absolute;right:24px;bottom:40px;font:18px monospace;color:#9fb;white-space:pre;text-align:right}
</style></head><body>
<div id="quadro">0</div><div id="barra"></div><div id="grade"></div><div id="marca"></div>
<input id="campo" placeholder="campo da pagina"><div id="leitura"></div>
<script>
 window.__raf = 0; window.__cliques = [];
 const q = document.getElementById('quadro'), b = document.getElementById('barra'), m = document.getElementById('marca'), c = document.getElementById('campo'), l = document.getElementById('leitura');
 function tick(t){ window.__raf++; q.textContent = window.__raf; b.style.transform = 'translateX(' + ((t/4) % (innerWidth-240)) + 'px)';
   b.style.background = 'linear-gradient(90deg,hsl(' + ((t/10)%360) + ',90%,60%),hsl(' + (((t/10)+120)%360) + ',90%,50%))'; requestAnimationFrame(tick); }
 requestAnimationFrame(tick);
 addEventListener('mousedown', e => { window.__cliques.push({x: e.clientX, y: e.clientY, botao: e.button, alvo: e.target.id || e.target.tagName, t: Date.now()});
   m.style.display = 'block'; m.style.left = e.clientX + 'px'; m.style.top = e.clientY + 'px';
   l.textContent = 'ultimo clique: ' + e.clientX + ',' + e.clientY + ' em #' + (e.target.id || e.target.tagName) + '\\ncliques: ' + window.__cliques.length; });
 window.__estado = () => ({ cliques: window.__cliques, texto: c.value, focoEm: document.activeElement && document.activeElement.id, w: innerWidth, h: innerHeight, dpr: devicePixelRatio });
</script></body></html>`;

export function servidorDaPagina() {
  const s = Bun.serve({ port: 0, fetch: () => new Response(PAGINA, { headers: { "content-type": "text/html; charset=utf-8" } }) });
  return { url: `http://localhost:${s.port}/`, parar: () => s.stop(true) };
}

/** Fila serial: o Bun aceita um cdp() em voo por view; o ack do screencast usa o mesmo espaco. */
export function filaCdp(view: any) {
  let cauda: Promise<unknown> = Promise.resolve();
  return (metodo: string, params?: object): Promise<any> => {
    const r = cauda.then(() => view.cdp(metodo, params));
    cauda = r.catch(() => {});
    return r;
  };
}

export type Navegador = Awaited<ReturnType<typeof abrirNavegador>>;

export async function abrirNavegador(url: string, w = PAGINA_W, h = PAGINA_H) {
  const WebView = (Bun as any).WebView;
  const view = new WebView({ width: w, height: h, backend: { type: "chrome", path: CHROME } });
  await view.navigate(url);
  const cdp = filaCdp(view);
  await cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  return {
    view,
    cdp,
    /** Liga o screencast. `aoQuadro` recebe o JPEG; o ack so sai depois que ele devolve (contrapressao). */
    async transmitir(aoQuadro: (jpeg: Buffer, meta: any) => void | Promise<void>, qualidade = 70) {
      view.addEventListener("Page.screencastFrame", async (ev: any) => {
        const d = ev.data;
        try {
          await aoQuadro(Buffer.from(d.data, "base64"), d.metadata);
        } finally {
          cdp("Page.screencastFrameAck", { sessionId: d.sessionId }).catch(() => {});
        }
      });
      await cdp("Page.startScreencast", { format: "jpeg", quality: qualidade, maxWidth: w, maxHeight: h, everyNthFrame: 1 });
    },
    parar: () => cdp("Page.stopScreencast"),
    /** Clique em coordenadas da pagina (CSS px): mover, apertar, soltar. */
    async clicar(x: number, y: number) {
      await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
      await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
      await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    },
    texto: (t: string) => cdp("Input.insertText", { text: t }),
    estado: () => view.evaluate("window.__estado()"),
    /** Fecha pelo CDP e espera o Chrome sumir (ver README do spike: view.close() deixa o processo para tras). */
    async fechar() {
      await cdp("Browser.close").catch(() => {});
      const t0 = performance.now();
      while (processosDoChrome().length && performance.now() - t0 < 4000) await Bun.sleep(20);
      try {
        view.close();
      } catch {}
    },
  };
}

// ---------------------------------------------------------------- /proc

function listaProcessos() {
  const out: { pid: number; ppid: number; cmd: string }[] = [];
  for (const nome of readdirSync("/proc")) {
    if (!/^\d+$/.test(nome)) continue;
    try {
      const stat = readFileSync(`/proc/${nome}/stat`, "utf8");
      const ppid = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
      out.push({ pid: Number(nome), ppid, cmd: readFileSync(`/proc/${nome}/cmdline`, "utf8").replaceAll("\0", " ") });
    } catch {}
  }
  return out;
}

/** Processos descendentes deste processo (o Chrome e seus filhos). */
export function processosDoChrome(): number[] {
  const todos = listaProcessos();
  const filhos = new Set<number>([process.pid]);
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const p of todos) if (!filhos.has(p.pid) && filhos.has(p.ppid)) (filhos.add(p.pid), (mudou = true));
  }
  const principal = todos.find((p) => filhos.has(p.pid) && p.cmd.includes("--remote-debugging-pipe"));
  const dir = principal?.cmd.match(/--user-data-dir=(\S+)/)?.[1];
  return todos.filter((p) => (filhos.has(p.pid) && p.pid !== process.pid) || (dir && p.cmd.includes(dir))).map((p) => p.pid);
}

const lerStat = (pid: number) => {
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
  const c = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  return Number(c[11]) + Number(c[12]);
};

/** CPU acumulada (s) dos processos do Chrome vivos agora. */
export function cpuDoChrome(): number {
  let ticks = 0;
  for (const pid of processosDoChrome()) {
    try {
      ticks += lerStat(pid);
    } catch {}
  }
  return ticks / 100;
}

/** RSS (MB) de um pid e dos filhos. */
export function rssMB(pids: number[]): number {
  let kb = 0;
  for (const pid of pids) {
    try {
      kb += Number(readFileSync(`/proc/${pid}/status`, "utf8").match(/VmRSS:\s+(\d+)/)?.[1] ?? 0);
    } catch {}
  }
  return kb / 1024;
}
