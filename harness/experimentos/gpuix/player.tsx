// Teste 2: tocador de video. ffmpeg -> rawvideo 960x540 -> <img>.setImagePixels a 30 fps.
// Env: PLAYER_MODO=bench|interativo  PLAYER_FORMATO=rgba|bgra  PLAYER_SEGUNDOS=15  PLAYER_SAIDA=<json>
//      PLAYER_CENARIO=reproducao|seek|audio
import { useEffect, useRef, useState } from "react";
import { render, useGpuixRequired, type ImgInstance } from "@gpuix/react";
import { writeFileSync, readFileSync } from "node:fs";
import { Tocador, cpuDoPid, W, H, FPS, VIDEO, BYTES, type Formato } from "./video";

const MODO = process.env.PLAYER_MODO ?? "interativo";
const FORMATO = (process.env.PLAYER_FORMATO ?? "rgba") as Formato;
const SEGUNDOS = Number(process.env.PLAYER_SEGUNDOS ?? 15);
const SAIDA = process.env.PLAYER_SAIDA ?? "";
const CENARIO = process.env.PLAYER_CENARIO ?? "reproducao";
const INICIO = Number(process.env.PLAYER_INICIO ?? 0);

const mediana = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]! : NaN);
const pct = (xs: number[], q: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))]! : NaN);
const cpuProc = () => {
  const c = process.cpuUsage();
  return (c.user + c.system) / 1e6;
};

/** Quadro exato n do video, com o mesmo filtro do player, para comparar byte a byte. */
async function quadroDeReferencia(n: number): Promise<Buffer> {
  const p = Bun.spawn(
    ["ffmpeg", "-v", "error", "-nostdin", "-i", VIDEO, "-an", "-vf", `select=eq(n\\,${n}),scale=${W}:${H}:flags=bilinear`, "-fps_mode", "passthrough", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", FORMATO, "-"],
    { stdout: "pipe" },
  );
  const out = Buffer.from(await new Response(p.stdout).arrayBuffer());
  await p.exited;
  return out;
}

function diferenca(a: Buffer, b: Buffer) {
  if (a.length !== b.length) return { iguais: false, maxDif: -1, mediaDif: -1 };
  let max = 0;
  let soma = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i]! - b[i]!);
    if (d > max) max = d;
    soma += d;
  }
  return { iguais: max === 0, maxDif: max, mediaDif: soma / a.length };
}

function App() {
  const gpuix: any = useGpuixRequired();
  const img = useRef<ImgInstance>(null);
  const tocador = useRef<Tocador | null>(null);
  const [leitura, setLeitura] = useState("parado");
  const [pos, setPos] = useState(0);
  const posRef = useRef(0);

  useEffect(() => {
    const t = new Tocador((rgba, _idx, p) => {
      img.current?.setImagePixels(W, H, rgba, FORMATO === "bgra" ? { format: "bgra" } : undefined);
      posRef.current = p;
    }, FORMATO);
    tocador.current = t;
    const rotulo = process.env.PLAYER_SEM_ROTULO ? (0 as any) : setInterval(() => setLeitura(`t=${posRef.current.toFixed(2)}s exibidos=${t.est.exibidos} desc=${t.est.descartados}`), 250);
    (async () => {
      if (MODO !== "bench") {
        await t.tocar(INICIO);
        return;
      }
      const res: Record<string, unknown> = { formato: FORMATO, cenario: CENARIO };
      await Bun.sleep(1200); // janela e textura quentes
      // atraso do laco de eventos: um sleep(5) em paralelo mostra se algo trava a thread do JS
      const lag: number[] = [];
      let medindoLag = true;
      (async () => {
        while (medindoLag) {
          const a = performance.now();
          await Bun.sleep(5);
          lag.push(performance.now() - a - 5);
        }
      })();
      if (CENARIO === "reproducao") {
        if (process.env.PLAYER_OCIOSO) {
          await Bun.sleep(SEGUNDOS * 1000);
          medindoLag = false;
          Object.assign(res, { ocioso: true, lagMsP50: mediana(lag), lagMsP99: pct(lag, 0.99), lagMsMax: Math.max(...lag), lagAcima8ms: lag.filter((x) => x > 8).length, amostras: lag.length });
          if (SAIDA) writeFileSync(SAIDA, JSON.stringify(res, null, 2));
          console.log(JSON.stringify(res));
          process.exit(0);
        }
        gpuix.setDebugFrameOverlay?.(process.env.PLAYER_SEM_PINTURA ? "hidden" : "minimal");
        await Bun.sleep(200);
        const b0 = cpuProc();
        const w0 = performance.now();
        await t.tocar(0);
        gpuix.resetDebugFrameOverlayStats?.();
        const p0 = performance.now();
        const f0 = cpuDoPid(t.ffmpegPid);
        const pid = t.ffmpegPid;
        await Bun.sleep(SEGUNDOS * 1000);
        const dur = (performance.now() - w0) / 1000;
        const pintura = gpuix.getDebugFrameOverlayStats?.() ?? null;
        const durPintura = (performance.now() - p0) / 1000;
        const e = t.est;
        const exibidos = e.exibidos;
        Object.assign(res, {
          segundos: dur,
          exibidos,
          fpsExibidos: exibidos / dur,
          fpsPeloRelogio: t.linha.length > 1 ? (t.linha.length - 1) / ((t.linha.at(-1)![0] - t.linha[0]![0]) / 1000) : 0,
          descartados: e.descartados,
          atrasados: e.atrasados,
          vazio: e.vazio,
          aplicarMsMediana: mediana(e.aplicarMs),
          aplicarMsP95: pct(e.aplicarMs, 0.95),
          aplicarMsMax: Math.max(...e.aplicarMs),
          atrasoMsMediana: mediana(e.atrasoMs),
          atrasoMsP95: pct(e.atrasoMs, 0.95),
          atrasoMsMax: Math.max(...e.atrasoMs),
          cpuBunNucleos: (cpuProc() - b0) / dur,
          cpuFfmpegNucleos: (cpuDoPid(pid) - f0) / dur,
          rssBunMB: process.memoryUsage().rss / 1048576,
          mbPorS: (exibidos * BYTES) / 1048576 / dur,
          pintadosPorS: pintura ? pintura.frames / durPintura : null,
          desenhoMsP90: pintura?.p90Ms ?? null,
          desenhoMsP99: pintura?.p99Ms ?? null,
          desenhoMsMax: pintura?.maxMs ?? null,
          lagMsP50: mediana(lag),
          lagMsP99: pct(lag, 0.99),
          lagMsMax: Math.max(...lag),
          lagAcima8ms: lag.filter((x) => x > 8).length,
          amostrasLag: lag.length,
        });
        medindoLag = false;
        t.parar();
      } else if (CENARIO === "seek") {
        const casos: unknown[] = [];
        for (const alvo of [2, 9, 15.5, 0.5]) {
          let primeiroMs = NaN;
          let primeiroBuf: Buffer | null = null;
          const antes = t.est.exibidos;
          const p0 = performance.now();
          await t.tocar(alvo, { aoPrimeiro: (ms) => (primeiroMs = ms) });
          // captura o primeiro quadro exibido: aguarda a exibicao e le o buffer pelo callback seguinte
          void antes; void p0;
          await Bun.sleep(1000);
          const tPrimeiroExibido = t.primeiroExibidoMs;
          const n = Math.round(alvo * FPS);
          // refaz o primeiro quadro do player para comparar com o quadro n exato
          const ref = await quadroDeReferencia(n);
          const p = Bun.spawn(
            ["ffmpeg", "-v", "error", "-nostdin", "-ss", alvo.toFixed(3), "-i", VIDEO, "-an", "-vf", `scale=${W}:${H}:flags=bilinear`, "-r", String(FPS), "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", FORMATO, "-"],
            { stdout: "pipe" },
          );
          primeiroBuf = Buffer.from(await new Response(p.stdout).arrayBuffer());
          await p.exited;
          casos.push({ alvoS: alvo, quadroEsperado: n, ate1oQuadroProntoMs: primeiroMs, ate1oQuadroExibidoMs: tPrimeiroExibido, vsReferenciaExata: diferenca(primeiroBuf, ref), exibidosEm1s: t.est.exibidos, posAposS: posRef.current });
        }
        res.seeks = casos;
        t.parar();
      } else if (CENARIO === "audio") {
        res.audio = await cenarioAudio(t, process.env.PLAYER_SINCRONIZADO === "1");
      }
      if (SAIDA) writeFileSync(SAIDA, JSON.stringify(res, null, 2));
      console.log(JSON.stringify(res));
      clearInterval(rotulo);
      process.exit(0);
    })().catch((e) => {
      console.error("FALHA", e);
      process.exit(1);
    });
    return () => {
      clearInterval(rotulo);
      t.parar();
    };
  }, []);

  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", backgroundColor: "#15171c", padding: 8, gap: 6 }}>
      <img ref={img} testId="video" objectFit="fill" style={{ width: W, height: H }} />
      <text testId="leitura" style={{ color: "#9fe8a8", fontSize: 13 }}>{leitura}</text>
      <div style={{ display: "flex", flexDirection: "row", gap: 8 }}>
        {[0, 5, 9, 15].map((s) => (
          <div key={s} testId={`ir-${s}`} onClick={() => tocador.current?.tocar(s)} style={{ padding: 6, backgroundColor: "#2f6f4f", borderRadius: 6, cursor: "pointer" }}>
            <text style={{ color: "#fff", fontSize: 14 }}>{`ir para ${s}s`}</text>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Audio: ffplay -nodisp -vn -autoexit toca o arquivo; o relogio do audio vem das linhas de estado do ffplay
 * ("  2.47 M-A:  0.000 ..."). O video comeca junto, sem compensacao (offset inicial) e depois comparamos os dois relogios.
 */
async function cenarioAudio(t: Tocador, sincronizado = false) {
  const ff = Bun.spawn(["ffplay", "-nodisp", "-vn", "-autoexit", "-volume", "4", "-loglevel", "info", VIDEO], { stdout: "ignore", stderr: "pipe" });
  const spawnMs = performance.now();
  const pontos: [number, number][] = []; // [instante real ms, relogio do audio s]
  let primeiroAudioMs = NaN;
  const dec = new TextDecoder();
  const primeiroRelogio = Promise.withResolvers<[number, number]>();
  (async () => {
    let resto = "";
    for await (const chunk of ff.stderr as unknown as AsyncIterable<Uint8Array>) {
      const agora = performance.now();
      resto += dec.decode(chunk);
      const partes = resto.split(/[\r\n]/);
      resto = partes.pop() ?? "";
      for (const l of partes) {
        const m = l.match(/^\s*(\d+\.\d+)\s+M-A:/);
        if (m) {
          const a = Number(m[1]);
          if (a > 0 && Number.isNaN(primeiroAudioMs)) {
            primeiroAudioMs = agora;
            primeiroRelogio.resolve([agora, a]);
          }
          pontos.push([agora, a]);
        }
      }
    }
  })();
  if (sincronizado) {
    // o audio manda: espera o primeiro relogio do ffplay e agenda o video 300 ms a frente dele (o ffmpeg leva ~100 ms para o 1o quadro)
    const [w, a] = await primeiroRelogio.promise;
    const p0 = a + 0.3;
    await t.tocar(p0, { inicioFixoMs: w + (p0 - a) * 1000 });
  } else {
    await t.tocar(0); // o relogio do video comeca no primeiro quadro pronto, sem olhar o audio
  }
  await Promise.race([ff.exited, Bun.sleep(25_000)]);
  const fim = performance.now();
  t.parar();
  try { ff.kill(); } catch {}
  // relogio do video no instante w: (w - inicioMs)/1000 + posicao0. offset(w) = audio - video
  const val = pontos.filter(([, a]) => a > 0.5 && a < 17.9);
  const offs = val.map(([w, a]) => ({ w: (w - spawnMs) / 1000, o: (a - ((w - t.inicioMs) / 1000 + t.posicao0)) * 1000 }));
  // regressao linear offset = o0 + k*w
  const n = offs.length;
  const mx = offs.reduce((s, x) => s + x.w, 0) / n;
  const my = offs.reduce((s, x) => s + x.o, 0) / n;
  const k = offs.reduce((s, x) => s + (x.w - mx) * (x.o - my), 0) / offs.reduce((s, x) => s + (x.w - mx) ** 2, 0);
  const o0 = my - k * mx;
  const resid = offs.map((x) => x.o - (o0 + k * x.w));
  const dpAbs = Math.sqrt(resid.reduce((s, r) => s + r * r, 0) / n);
  return {
    linhasDeEstado: pontos.length,
    ffplayAteOPrimeiroTempoDeAudioMs: primeiroAudioMs - spawnMs,
    videoPrimeiroQuadroMs: t.inicioMs - spawnMs,
    audioMenosVideoNoInicioMs: o0 + k * ((t.inicioMs - spawnMs) / 1000),
    offsetMedioMs: my,
    derivaMsPorSegundo: k,
    ruidoDeMedicaoMs: dpAbs,
    janelaS: (fim - spawnMs) / 1000,
    offsetPrimeirosEUltimosMs: [offs.slice(0, 5).reduce((s, x) => s + x.o, 0) / 5, offs.slice(-5).reduce((s, x) => s + x.o, 0) / 5],
    exibidos: t.est.exibidos,
  };
}

render(<App />, { title: "player", width: W + 16, height: H + 90, focus: process.env.GPUIX_BACKGROUND !== "1" });
