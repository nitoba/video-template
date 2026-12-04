// Spike: Bun.WebView (backend Chrome via CDP) como navegador de captura do harness.
// Rodar: bun harness/experimentos/bun-webview/spike.ts [--json=<arquivo>]
// Só built-ins do Bun. Cada checagem é independente, tem tempo limite e fecha a própria view.
import { readdirSync, readFileSync, unlinkSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME =
  process.env.SPIKE_CHROME ??
  "/var/home/nitoba/Documents/repos/ibs/repos/video-template/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell";
const W = 1440;
const H = 900;
const TEXTO_ACENTOS = "ação, coração, Ãé ü";
const WebView = (Bun as any).WebView;

// ---------------------------------------------------------------- utilidades

const ms = (n: number) => `${n.toFixed(0)} ms`;
const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};
const faixa = (xs: number[]) => `${Math.min(...xs).toFixed(0)}-${Math.max(...xs).toFixed(0)}`;

function tamanhoPng(b: Uint8Array): { w: number; h: number; valido: boolean } {
  const assinatura = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v);
  const iend = b.length > 12 && b[b.length - 8] === 0x49 && b[b.length - 7] === 0x45 && b[b.length - 6] === 0x4e;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { w: dv.getUint32(16), h: dv.getUint32(20), valido: assinatura && iend };
}

function tamanhoJpeg(b: Uint8Array): { w: number; h: number } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marca = b[i + 1];
    if (marca >= 0xc0 && marca <= 0xcf && marca !== 0xc4 && marca !== 0xc8 && marca !== 0xcc) {
      return { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
    }
    i += 2 + ((b[i + 2] << 8) | b[i + 3]);
  }
  return null;
}

const comTempo = <T>(p: Promise<T>, limite: number, rotulo: string): Promise<T> =>
  Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`tempo limite (${limite} ms): ${rotulo}`)), limite)),
  ]);

/** Fila serial: o Bun aceita um cdp() em voo por view; a fila garante isso. */
function filaCdp(view: any) {
  let cauda: Promise<unknown> = Promise.resolve();
  return (metodo: string, params?: object): Promise<any> => {
    const r = cauda.then(() => view.cdp(metodo, params));
    cauda = r.catch(() => {});
    return r;
  };
}

// ---------------------------------------------------------------- processos do Chrome (/proc)

type Mem = { processos: number; rssMB: number; pssMB: number };

function listaProcessos() {
  const out: { pid: number; ppid: number; cmd: string }[] = [];
  for (const nome of readdirSync("/proc")) {
    if (!/^\d+$/.test(nome)) continue;
    try {
      const stat = readFileSync(`/proc/${nome}/stat`, "utf8");
      const ppid = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
      const cmd = readFileSync(`/proc/${nome}/cmdline`, "utf8").replaceAll("\0", " ");
      out.push({ pid: Number(nome), ppid, cmd });
    } catch {}
  }
  return out;
}

function processosDoChrome(): number[] {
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

/** Soma RSS e PSS (smaps_rollup, sem contar duas vezes memória compartilhada) dos processos do Chrome filho do Bun. */
function memoriaDoChrome(): Mem | null {
  const pids = processosDoChrome();
  if (!pids.length) return null;
  let rss = 0;
  let pss = 0;
  for (const pid of pids) {
    try {
      rss += Number(readFileSync(`/proc/${pid}/status`, "utf8").match(/VmRSS:\s+(\d+)/)?.[1] ?? 0);
      pss += Number(readFileSync(`/proc/${pid}/smaps_rollup`, "utf8").match(/Pss:\s+(\d+)/)?.[1] ?? 0);
    } catch {}
  }
  return { processos: pids.length, rssMB: rss / 1024, pssMB: pss / 1024 };
}

/** CPU (utime+stime, em segundos) acumulada por todos os processos do Chrome vivos agora. */
function cpuDoChrome(): number {
  let ticks = 0;
  for (const pid of processosDoChrome()) {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
      const c = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
      ticks += Number(c[11]) + Number(c[12]);
    } catch {}
  }
  return ticks / 100;
}

/** Depois de Browser.close, espera os processos do Chrome sumirem de /proc (é quando o disco já foi gravado). */
async function esperaChromeSair(limite = 5000): Promise<number> {
  const t0 = performance.now();
  while (memoriaDoChrome() && performance.now() - t0 < limite) await Bun.sleep(10);
  return performance.now() - t0;
}

// ---------------------------------------------------------------- site de teste

const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Site de teste</title>
<style>
 body{margin:0;font:16px system-ui,sans-serif;background:#f4f1ea;color:#1c1c1c}
 header{display:flex;gap:12px;align-items:center;padding:16px 24px;background:#fff;border-bottom:1px solid #ddd}
 #caixa{position:absolute;top:90px;right:40px;width:180px;height:180px;border-radius:24px}
 #lista{height:300px;overflow:auto;margin:24px;background:#fff;border:1px solid #ddd;width:560px}
 #lista li{padding:10px 14px;border-bottom:1px solid #eee}
 button{padding:10px 18px;font-size:16px;border-radius:8px;border:1px solid #888;background:#fff}
 input{padding:10px;font-size:16px;width:320px}
</style></head><body>
<header><input id="texto" placeholder="digite aqui"><button id="salvar">Salvar</button><button id="ping">Ping GET</button>
<button id="outros">XHR PUT + beacon</button><span id="status"></span></header>
<div id="caixa"></div>
<ul id="lista"></ul>
<script>
 window.__raf = 0; window.__res = {};
 const caixa = document.getElementById('caixa');
 function tick(t){ window.__raf++; const a=(t/20)%360;
   caixa.style.transform='rotate('+a+'deg) scale('+(1+0.2*Math.sin(t/300))+')';
   caixa.style.background='linear-gradient('+a+'deg,hsl('+a+',80%,55%),hsl('+(a+90)%360+',80%,45%))';
   requestAnimationFrame(tick); }
 requestAnimationFrame(tick);
 const ul = document.getElementById('lista');
 for (let i=0;i<300;i++){ const li=document.createElement('li'); li.textContent='Item '+i+' — descrição do cartão número '+i; ul.appendChild(li); }
 localStorage.setItem('spike-pagina','escrito-no-load'); document.cookie='spike-pagina=1; path=/; max-age=3600';
 const reg = (k,p)=>p.then(r=>window.__res[k]='ok:'+r.status, e=>window.__res[k]='erro:'+e.message);
 document.getElementById('salvar').onclick=()=>reg('salvar',fetch('/api/salvar',{method:'POST',body:'{"x":1}'}));
 document.getElementById('ping').onclick=()=>reg('ping',fetch('/api/ping'));
 document.getElementById('outros').onclick=()=>{
   reg('xhr',new Promise((res,rej)=>{const x=new XMLHttpRequest();x.open('PUT','/api/xhr');x.onload=()=>res({status:x.status});x.onerror=()=>rej(new Error('xhr bloqueado'));x.send('1');}));
   window.__res.beacon = navigator.sendBeacon('/api/beacon','1'); };
</script></body></html>`;

function iniciaServidor() {
  const contagem = { POST: 0, naoGet: 0, GET: 0, porMetodo: {} as Record<string, number> };
  const servidor = Bun.serve({
    port: 0,
    fetch(req) {
      const u = new URL(req.url);
      if (u.pathname.startsWith("/api/")) {
        contagem.porMetodo[req.method] = (contagem.porMetodo[req.method] ?? 0) + 1;
        if (req.method === "GET") contagem.GET++;
        else contagem.naoGet++;
        if (req.method === "POST" && u.pathname === "/api/salvar") contagem.POST++;
        return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } });
      }
      return new Response(PAGINA, { headers: { "content-type": "text/html; charset=utf-8" } });
    },
  });
  return { servidor, contagem, url: `http://localhost:${servidor.port}/` };
}

// ---------------------------------------------------------------- modo filho (persistência entre processos)

const argFilho = process.argv.indexOf("--filho");
if (argFilho > 0) {
  const [modo, url, dir] = process.argv.slice(argFilho + 1);
  const v = new WebView({ width: 800, height: 600, backend: { type: "chrome", path: CHROME }, dataStore: { directory: dir } });
  await v.navigate(url);
  if (modo === "escrever" || modo === "escrever-limpo") {
    await v.evaluate(
      "(()=>{localStorage.setItem('spike','ls-ação');document.cookie='spike='+encodeURIComponent('ck-ação')+'; path=/; max-age=86400';return 1})()",
    );
  }
  const lido = await v.evaluate("({ls: localStorage.getItem('spike'), ck: document.cookie})");
  console.log("FILHO " + JSON.stringify(lido));
  if (modo === "escrever-limpo") {
    await v.cdp("Browser.close").catch(() => {});
    console.log("SAIDA_MS " + (await esperaChromeSair()).toFixed(0));
  }
  try { v.close(); } catch {}
  process.exit(0);
}

// ---------------------------------------------------------------- checagens

type Linha = { id: string; checagem: string; ok: boolean; ressalva?: boolean; resumo: string; numeros?: Record<string, unknown> };
const linhas: Linha[] = [];
const site = iniciaServidor();

async function checagem(id: string, nome: string, fn: () => Promise<Omit<Linha, "id" | "checagem">>, limite = 60_000) {
  let linha: Linha;
  try {
    linha = { id, checagem: nome, ...(await comTempo(fn(), limite, nome)) };
  } catch (e: any) {
    linha = { id, checagem: nome, ok: false, resumo: `ERRO ${e?.code ?? ""} ${e?.message ?? e}`.trim() };
    try {
      await reiniciaChrome();
    } catch {}
  }
  linhas.push(linha);
  console.log(`[${rotulo(linha)}] ${id} ${nome}: ${linha.resumo}`);
}

/**
 * closeAll() mata o Chrome com SIGKILL, mas o evento de morte do pipe chega depois: um `new WebView()`
 * logo em seguida falha com "Chrome process closed the pipe". Com 5 ms já funciona; usamos 100 ms.
 */
async function reiniciaChrome() {
  WebView.closeAll();
  await Bun.sleep(100);
}

const rotulo = (l: Linha) => (!l.ok ? "FAIL" : l.ressalva ? "PASS c/ ressalva" : "PASS");

const novaView = (extra: object = {}) =>
  new WebView({ width: W, height: H, backend: { type: "chrome", path: CHROME }, ...extra });

// 1. Partida com o headless shell do Remotion
await checagem("1", "partida (backend.path)", async () => {
  await reiniciaChrome();
  const t0 = performance.now();
  const v = novaView();
  try {
    await v.navigate(site.url);
    const frio = performance.now() - t0;
    const titulo = v.title;
    const t1 = performance.now();
    const v2 = novaView();
    await v2.navigate(site.url);
    const segunda = performance.now() - t1;
    v2.close();
    const versao = (await v.cdp("Browser.getVersion")).product;
    return {
      ok: titulo === "Site de teste",
      resumo: `1a navegação ${ms(frio)} (spawn a frio); 2ª aba no mesmo Chrome ${ms(segunda)}; ${versao}`,
      numeros: { frioMs: frio, segundaAbaMs: segunda, versao },
    };
  } finally {
    v.close();
  }
});

// 2. Captura em 2x
await checagem("2", "captura 2x (CDP PNG e shmem)", async () => {
  const v = novaView();
  try {
    await v.navigate(site.url);
    const sem = await v.screenshot({ encoding: "buffer" });
    const semDims = tamanhoPng(sem);
    await v.cdp("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });
    const pngCdp: number[] = [];
    let cdpDims = { w: 0, h: 0, valido: false };
    let cdpBytes = 0;
    for (let i = 0; i < 15; i++) {
      const t = performance.now();
      const r = await v.cdp("Page.captureScreenshot", { format: "png" });
      pngCdp.push(performance.now() - t);
      const b = Buffer.from(r.data, "base64");
      cdpDims = tamanhoPng(b);
      cdpBytes = b.length;
    }
    const shm: number[] = [];
    let shmDims = { w: 0, h: 0, valido: false };
    let shmBytes = 0;
    for (let i = 0; i < 15; i++) {
      const t = performance.now();
      const r = await v.screenshot({ encoding: "shmem" });
      shm.push(performance.now() - t);
      const arq = `/dev/shm${r.name}`;
      const b = new Uint8Array(readFileSync(arq));
      unlinkSync(arq);
      shmDims = tamanhoPng(b);
      shmBytes = r.size;
      if (b.length !== r.size) throw new Error(`shmem: size ${r.size} != bytes lidos ${b.length}`);
    }
    const bufDims = tamanhoPng(await v.screenshot({ encoding: "buffer" }));
    const tempo = async (params: object) => {
      const ts: number[] = [];
      let bytes = 0;
      for (let i = 0; i < 10; i++) {
        const t = performance.now();
        const r = await v.cdp("Page.captureScreenshot", params);
        ts.push(performance.now() - t);
        bytes = Buffer.from(r.data, "base64").length;
      }
      return { med: mediana(ts), bytes };
    };
    const rapido = await tempo({ format: "png", optimizeForSpeed: true });
    const jpeg = await tempo({ format: "jpeg", quality: 90 });
    await v.cdp("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    const png1x = await tempo({ format: "png" });
    const ok2x = cdpDims.w === 2880 && cdpDims.h === 1800 && cdpDims.valido;
    const shmHonra = shmDims.w === 2880 && shmDims.h === 1800 && shmDims.valido;
    return {
      ok: ok2x,
      resumo:
        `CDP captureScreenshot ${cdpDims.w}x${cdpDims.h} (${(cdpBytes / 1024).toFixed(0)} KB) mediana ${ms(mediana(pngCdp))} [${faixa(pngCdp)}], n=15; ` +
        `view.screenshot shmem ${shmDims.w}x${shmDims.h} (${(shmBytes / 1024).toFixed(0)} KB) mediana ${ms(mediana(shm))} [${faixa(shm)}], n=15, ` +
        `${shmHonra ? "honra" : "NÃO honra"} o dpr; sem override: ${semDims.w}x${semDims.h}; buffer com override: ${bufDims.w}x${bufDims.h}; ` +
        `limitador (n=10 cada, 2x salvo indicado): PNG optimizeForSpeed ${ms(rapido.med)} (${(rapido.bytes / 1024).toFixed(0)} KB), JPEG q90 ${ms(jpeg.med)} (${(jpeg.bytes / 1024).toFixed(0)} KB), PNG 1x ${ms(png1x.med)}`,
      numeros: { pngRapidoMs: rapido.med, jpegMs: jpeg.med, png1xMs: png1x.med, cdpMs: pngCdp, shmemMs: shm, cdpDims, shmDims, semOverride: semDims, bufferComOverride: bufDims, shmHonraDpr: shmHonra },
    };
  } finally {
    v.close();
  }
});

// 3 e 7. Transmissão ao vivo (screencast) e custo de memória
async function transmissao(dpr: 1 | 2) {
  const v = novaView();
  try {
    await v.navigate(site.url);
    const q = filaCdp(v);
    if (dpr === 2) await q("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });

    // concorrência: duas chamadas sem esperar a primeira
    let semFila = "não lançou";
    const p1 = v.cdp("Runtime.evaluate", { expression: "1" });
    try {
      const p2 = v.cdp("Runtime.evaluate", { expression: "2" });
      p2.catch(() => {});
      semFila = "não lançou";
    } catch (e: any) {
      semFila = e?.code ?? e?.message;
    }
    await p1.catch(() => {});
    const rajada = await Promise.allSettled(Array.from({ length: 50 }, () => q("Runtime.evaluate", { expression: "1" })));
    const falhasFila = rajada.filter((r) => r.status === "rejected").length;

    const dprPagina = Number(await v.evaluate("window.devicePixelRatio"));
    const raf0 = Number(await v.evaluate("window.__raf"));
    const quadros: { t: number; bytes: number; w: number; h: number; dw: number; dh: number }[] = [];
    let primeiro: Uint8Array | null = null;
    const hashes = new Set<number | bigint>();
    let errosAck = 0;
    let acks = 0;
    v.addEventListener("Page.screencastFrame", (ev: any) => {
      const d = ev.data;
      const b = Buffer.from(d.data, "base64");
      if (!primeiro) primeiro = new Uint8Array(b);
      const dims = tamanhoJpeg(b) ?? { w: 0, h: 0 };
      hashes.add(Bun.hash(b));
      quadros.push({ t: performance.now(), bytes: b.length, w: dims.w, h: dims.h, dw: d.metadata.deviceWidth, dh: d.metadata.deviceHeight });
      q("Page.screencastFrameAck", { sessionId: d.sessionId }).then(
        () => acks++,
        () => errosAck++,
      );
    });
    const idle = memoriaDoChrome();
    const amostras: Mem[] = [];
    const cpuChrome0 = cpuDoChrome();
    const cpuBun0 = process.cpuUsage();
    const t0 = performance.now();
    await q("Page.startScreencast", { format: "jpeg", quality: 70, maxWidth: 1280, maxHeight: 800, everyNthFrame: 1 });
    const sampler = setInterval(() => {
      const m = memoriaDoChrome();
      if (m) amostras.push(m);
    }, 1000);
    await Bun.sleep(5000);
    clearInterval(sampler);
    const t1 = performance.now();
    const cpuChrome = (cpuDoChrome() - cpuChrome0) / ((t1 - t0) / 1000);
    const cb = process.cpuUsage(cpuBun0);
    const cpuBun = (cb.user + cb.system) / 1e6 / ((t1 - t0) / 1000);
    await q("Page.stopScreencast");
    const raf1 = Number(await v.evaluate("window.__raf"));
    const dentro = quadros.filter((f) => f.t >= t0 && f.t <= t1);
    const dur = (t1 - t0) / 1000;
    const fps = dentro.length / dur;
    const intervalos = dentro.slice(1).map((f, i) => f.t - dentro[i].t);
    const medio = dentro.length ? dentro.reduce((s, f) => s + f.bytes, 0) / dentro.length : 0;
    const jpegValido = primeiro ? tamanhoJpeg(primeiro) : null;
    const maxW = Math.max(...dentro.map((f) => f.w));
    const maxH = Math.max(...dentro.map((f) => f.h));
    return {
      ok: dprPagina === dpr && dentro.length > 30 && errosAck === 0 && !!jpegValido && maxW <= 1280 && maxH <= 800,
      semFila,
      falhasFila,
      resumo:
        `dpr${dpr} (página vê ${dprPagina}): ${dentro.length} quadros em ${dur.toFixed(2)} s = ${fps.toFixed(1)} fps ` +
        `(rAF da página: ${((raf1 - raf0) / dur).toFixed(0)}/s), média ${(medio / 1024).toFixed(0)} KB/quadro ` +
        `(${((medio * fps * 8) / 1e6).toFixed(1)} Mbit/s), JPEG até ${maxW}x${maxH}, ` +
        `${hashes.size} quadros distintos, intervalo mediano ${mediana(intervalos).toFixed(0)} ms, CPU Chrome ${(cpuChrome * 100).toFixed(0)}% de um núcleo, CPU Bun ${(cpuBun * 100).toFixed(0)}%, ack ${acks}/${quadros.length} (erros ${errosAck})`,
      numeros: { quadros: dentro.length, distintos: hashes.size, cpuChromeNucleos: cpuChrome, cpuBunNucleos: cpuBun, fps, bytesMedios: medio, rafPorS: (raf1 - raf0) / dur, maxW, maxH, acks, errosAck },
      mem: { idle, amostras },
    };
  } finally {
    v.close();
  }
}

{
  const ordem = process.env.SPIKE_ORDEM === "21" ? ([2, 1] as const) : ([1, 2] as const);
  const resultados: Record<number, Awaited<ReturnType<typeof transmissao>>> = {};
  for (const dpr of ordem) {
    await checagem(`3${dpr === 1 ? "a" : "b"}`, `transmissão screencast jpeg q70 ≤1280x800, dpr ${dpr}`, async () => {
      const r = await transmissao(dpr);
      resultados[dpr] = r;
      return { ok: r.ok, resumo: r.resumo, numeros: r.numeros };
    }, 30_000);
  }
  const r1 = resultados[1];
  await checagem("3c", "concorrência de cdp() e fila serial", async () => {
    if (!r1) throw new Error("sem resultado da transmissão para avaliar");
    const lanca = r1.semFila !== "não lançou";
    return {
      ok: lanca ? r1.falhasFila === 0 : r1.falhasFila === 0,
      resumo:
        `duas cdp() simultâneas sem fila: ${lanca ? `lançou ${r1.semFila}` : "NÃO lançou"}; ` +
        `50 chamadas disparadas juntas pela fila serial: ${r1.falhasFila} falhas`,
      numeros: { semFila: r1.semFila, falhasComFila: r1.falhasFila },
    };
  });
  await checagem("7", "custo: RSS/PSS do Chrome", async () => {
    const r = resultados[1] ?? resultados[2];
    if (!r || !r.mem.amostras.length) throw new Error("sem amostras de /proc");
    const rss = r.mem.amostras.map((m) => m.rssMB);
    const pss = r.mem.amostras.map((m) => m.pssMB);
    const idle = r.mem.idle;
    const dpr2 = resultados[2]?.mem.amostras.map((m) => m.rssMB);
    return {
      ok: true,
      resumo:
        `${r.mem.amostras[0].processos} processos; parado ${idle ? `${idle.rssMB.toFixed(0)} MB RSS / ${idle.pssMB.toFixed(0)} MB PSS` : "n/d"}; ` +
        `transmitindo dpr1 RSS mediana ${mediana(rss).toFixed(0)} MB [${faixa(rss)}], PSS mediana ${mediana(pss).toFixed(0)} MB` +
        (dpr2?.length ? `; dpr2 RSS mediana ${mediana(dpr2).toFixed(0)} MB [${faixa(dpr2)}]` : ""),
      numeros: { idle, rss, pss, rssDpr2: dpr2 },
    };
  });
}

// 4. Acentos
await checagem("4", "acentos (Input.insertText e view.type)", async () => {
  const v = novaView();
  try {
    await v.navigate(site.url);
    const q = filaCdp(v);
    const ler = () => v.evaluate("document.getElementById('texto').value") as Promise<string>;
    const limpa = () => v.evaluate("(()=>{const e=document.getElementById('texto');e.value='';e.focus();return 1})()");
    await limpa();
    await q("Input.insertText", { text: TEXTO_ACENTOS });
    const viaCdp = await ler();
    await limpa();
    await v.type(TEXTO_ACENTOS);
    const viaType = await ler();
    await limpa();
    await v.click("#texto");
    await v.type(TEXTO_ACENTOS);
    const viaClick = await ler();
    const cps = (s: string) => [...s].map((c) => c.codePointAt(0)!.toString(16)).join(" ");
    const igual = (s: string) => s === TEXTO_ACENTOS;
    return {
      ok: igual(viaCdp) && igual(viaType) && igual(viaClick),
      resumo:
        `Input.insertText ${igual(viaCdp) ? "idêntico" : `DIFERENTE "${viaCdp}" (${cps(viaCdp)})`}; ` +
        `view.type ${igual(viaType) ? "idêntico" : `DIFERENTE "${viaType}"`}; click+type ${igual(viaClick) ? "idêntico" : "DIFERENTE"}; ` +
        `esperado ${[...TEXTO_ACENTOS].length} pontos de código`,
      numeros: { viaCdp, viaType, viaClick },
    };
  } finally {
    v.close();
  }
});

// 5. Bloqueio de escrita com Fetch
await checagem("5", "bloqueio de escrita (Fetch.failRequest)", async () => {
  const v = novaView();
  try {
    await v.navigate(site.url);
    const q = filaCdp(v);
    let capturaLigada = true;
    const eventos = { bloqueados: 0, continuados: 0 };
    v.addEventListener("Fetch.requestPaused", (ev: any) => {
      const { requestId, request } = ev.data;
      if (capturaLigada && request.method !== "GET") {
        eventos.bloqueados++;
        q("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
      } else {
        eventos.continuados++;
        q("Fetch.continueRequest", { requestId }).catch(() => {});
      }
    });
    await q("Fetch.enable", { patterns: [{ urlPattern: "*/api/*", requestStage: "Request" }] });
    const res = () => v.evaluate("JSON.stringify(window.__res)").then((s: any) => JSON.parse(s));
    const espera = (cond: () => Promise<boolean>) =>
      comTempo((async () => { while (!(await cond())) await Bun.sleep(25); })(), 5000, "esperando resultado da página");

    // modo captura ligado
    const antes = { ...site.contagem };
    await v.click("#salvar");
    await espera(async () => "salvar" in (await res()));
    await v.click("#ping");
    await espera(async () => "ping" in (await res()));
    await v.click("#outros");
    await espera(async () => "xhr" in (await res()));
    await Bun.sleep(300);
    const r1 = await res();
    const posts1 = site.contagem.POST - antes.POST;
    const naoGet1 = site.contagem.naoGet - antes.naoGet;
    const gets1 = site.contagem.GET - antes.GET;

    // modo captura desligado
    capturaLigada = false;
    await v.evaluate("(()=>{window.__res={};return 1})()");
    await v.click("#salvar");
    await espera(async () => "salvar" in (await res()));
    const r2 = await res();
    const posts2 = site.contagem.POST - antes.POST - posts1;

    const bloqueou = posts1 === 0 && naoGet1 === 0 && String(r1.salvar).startsWith("erro") && gets1 === 1 && String(r1.ping).startsWith("ok");
    const liberou = posts2 === 1 && String(r2.salvar).startsWith("ok");
    return {
      ok: bloqueou && liberou,
      resumo:
        `captura ligada: POST no servidor ${posts1}, não-GET no servidor ${naoGet1} (fetch POST, XHR PUT e sendBeacon), GET passou ${gets1}x; ` +
        `página viu salvar=${r1.salvar}, xhr=${r1.xhr}, beacon=${r1.beacon}; captura desligada: POST no servidor ${posts2}, página viu ${r2.salvar}; ` +
        `Fetch.requestPaused: ${eventos.bloqueados} bloqueados, ${eventos.continuados} continuados`,
      numeros: { posts1, naoGet1, gets1, posts2, r1, r2, eventos },
    };
  } finally {
    v.close();
  }
});

// 6. Persistência do dataStore
await checagem("6", "persistência (dataStore.directory)", async () => {
  const lerNaView = async (dir: string) => {
    const v = novaView({ dataStore: { directory: dir } });
    try {
      await v.navigate(site.url);
      return (await v.evaluate("({ls: localStorage.getItem('spike'), ck: document.cookie})")) as { ls: string | null; ck: string };
    } finally {
      v.close();
    }
  };
  const esperado = (r: { ls: string | null; ck: string }) =>
    r.ls === "ls-ação" && decodeURIComponent(r.ck).includes("spike=ck-ação");
  const escreveNaView = async (dir: string) => {
    const v = novaView({ dataStore: { directory: dir } });
    try {
      await v.navigate(site.url);
      await v.evaluate(
        "(()=>{localStorage.setItem('spike','ls-ação');document.cookie='spike='+encodeURIComponent('ck-ação')+'; path=/; max-age=86400';return 1})()",
      );
    } finally {
      v.close();
    }
  };
  const filho = async (modo: "escrever" | "escrever-limpo" | "ler", dir: string) => {
    const p = Bun.spawn(["bun", import.meta.path, "--filho", modo, site.url, dir], { stdout: "pipe", stderr: "pipe" });
    const saida = await new Response(p.stdout).text();
    await p.exited;
    const m = saida.match(/FILHO (.*)/);
    if (!m) throw new Error(`filho sem saída: ${saida} ${await new Response(p.stderr).text()}`);
    return JSON.parse(m[1]) as { ls: string | null; ck: string };
  };

  const dirs = [1, 2, 3, 4, 5].map(() => mkdtempSync(join(tmpdir(), "spike-webview-")));
  try {
    // (a) fecha a view, mesma instância do Chrome
    await reiniciaChrome();
    await escreveNaView(dirs[0]);
    const a = await lerNaView(dirs[0]);
    // (b) closeAll (SIGKILL no Chrome) e nova instância, mesmo diretório
    await reiniciaChrome();
    await escreveNaView(dirs[1]);
    await reiniciaChrome();
    const b = await lerNaView(dirs[1]);
    // (c) outro processo Bun, que sai do jeito normal (o Bun mata o Chrome com SIGKILL na saída)
    await reiniciaChrome();
    await filho("escrever", dirs[2]);
    const c = await filho("ler", dirs[2]);
    let saidaMs = 0;
    // (e) Browser.close pelo cdp() da view: o Chrome sai de forma limpa e grava no disco
    await reiniciaChrome();
    {
      const v = novaView({ dataStore: { directory: dirs[3] } });
      await v.navigate(site.url);
      await v.evaluate(
        "(()=>{localStorage.setItem('spike','ls-ação');document.cookie='spike='+encodeURIComponent('ck-ação')+'; path=/; max-age=86400';return 1})()",
      );
      await v.cdp("Browser.close").catch(() => {});
      saidaMs = await esperaChromeSair();
      try { v.close(); } catch {}
    }
    const e = await lerNaView(dirs[3]);
    // (f) igual a (c), mas o filho chama Browser.close antes de sair
    await reiniciaChrome();
    await filho("escrever-limpo", dirs[4]);
    const f = await filho("ler", dirs[4]);
    // (d) mesma instância, sem fechar, outra aba, outro dataStore pedido (a doc diz que o primeiro vence)
    await reiniciaChrome();
    const vA = novaView({ dataStore: { directory: dirs[0] } });
    await vA.navigate(site.url);
    const vB = novaView({ dataStore: { directory: dirs[1] } });
    await vB.navigate(site.url);
    const mesmaPasta = (await vB.evaluate("localStorage.getItem('spike')")) === (await vA.evaluate("localStorage.getItem('spike')"));
    vA.close();
    vB.close();
    await reiniciaChrome();

    const fmt = (r: { ls: string | null; ck: string }) => `ls=${JSON.stringify(r.ls)} ck=${JSON.stringify(decodeURIComponent(r.ck))}`;
    return {
      ok: esperado(a) && esperado(e) && esperado(f),
      ressalva: !esperado(b) || !esperado(c),
      resumo:
        `(a) fechar a view, mesmo Chrome: ${esperado(a) ? "sobrevive" : "PERDEU " + fmt(a)}; ` +
        `(e) Browser.close via cdp + esperar o Chrome sair (${saidaMs.toFixed(0)} ms), novo Chrome: ${esperado(e) ? "sobrevive" : "PERDEU " + fmt(e)}; ` +
        `(f) outro processo Bun que chama Browser.close e espera o Chrome sair antes de terminar: ${esperado(f) ? "sobrevive" : "PERDEU " + fmt(f)}; ` +
        `(b) closeAll() (SIGKILL) sem Browser.close, novo Chrome: ${esperado(b) ? "sobrevive" : "PERDEU " + fmt(b)}; ` +
        `(c) outro processo Bun que só sai (o Bun faz closeAll/SIGKILL): ${esperado(c) ? "sobrevive" : "PERDEU " + fmt(c)}; ` +
        `(d) duas views com diretórios diferentes: ${mesmaPasta ? "mesmo armazenamento (o primeiro vence, como na doc)" : "armazenamentos separados"}`,
      numeros: { a, b, c, e, f, mesmaPasta, saidaMs },
    };
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
  }
}, 120_000);

// ---------------------------------------------------------------- relatório

try {
  WebView.closeAll();
} catch {}
site.servidor.stop(true);

console.log("\n| # | checagem | resultado | números |\n|---|---|---|---|");
for (const l of linhas) console.log(`| ${l.id} | ${l.checagem} | ${rotulo(l)} | ${l.resumo} |`);
const falhas = linhas.filter((l) => !l.ok).length;
console.log(`\n${linhas.length - falhas}/${linhas.length} checagens passaram`);

const jsonArg = process.argv.find((a) => a.startsWith("--json="));
if (jsonArg) await Bun.write(jsonArg.slice(7), JSON.stringify(linhas, null, 2));
process.exit(falhas ? 1 : 0);
