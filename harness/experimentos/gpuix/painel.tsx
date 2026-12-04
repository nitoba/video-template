// Teste 1: painel de navegador ao vivo. Bun.WebView (screencast JPEG) -> <img>.setImage, e entrada de volta pelo CDP.
// Modos (env PAINEL_MODO):
//   bench       mede quadros aplicados por segundo e CPU durante PAINEL_SEGUNDOS, grava PAINEL_SAIDA (json) e sai
//   interativo  fica aberto para o `launch()` (automacao) clicar, digitar e ler o estado
// PAINEL_VARIANTE=sem-img descarta o quadro sem chamar setImage (isola o custo do GPUIX).
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { render, useGpuixRequired, type ImgInstance } from "@gpuix/react";
import { abrirNavegador, cpuDoChrome, PAGINA_H, PAGINA_W, processosDoChrome, rssMB, servidorDaPagina, type Navegador } from "./navegador";
import { writeFileSync } from "node:fs";

const MODO = process.env.PAINEL_MODO ?? "interativo";
const SEGUNDOS = Number(process.env.PAINEL_SEGUNDOS ?? 10);
const VARIANTE = process.env.PAINEL_VARIANTE ?? "com-img";
const SAIDA = process.env.PAINEL_SAIDA ?? "";
const CAIXA_W = 960;
const CAIXA_H = Math.round((CAIXA_W * PAGINA_H) / PAGINA_W); // 540

const mediana = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]! : NaN);
const p = (xs: number[], q: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))]! : NaN);

type Cx = { x: number; y: number; w: number; h: number };

function App() {
  const gpuix: any = useGpuixRequired();
  const img = useRef<ImgInstance>(null);
  const nav = useRef<Navegador | null>(null);
  const caixa = useRef<Cx>({ x: 0, y: 0, w: CAIXA_W, h: CAIXA_H });
  const [leitura, setLeitura] = useState("iniciando");
  const [pagina, setPagina] = useState("(sem estado)");
  const [ultimoClique, setUltimoClique] = useState("nenhum");
  const [rascunho, setRascunho] = useState("");

  useEffect(() => {
    const site = servidorDaPagina();
    const stats = { recebidos: 0, aplicados: 0, bytes: 0, aplicarMs: [] as number[], chegada: [] as number[], latCaptura: [] as number[], erros: 0 };
    let medindo = false;
    (async () => {
      const n = await abrirNavegador(site.url);
      nav.current = n;
      await n.transmitir(async (jpeg, meta) => {
        const agora = performance.now();
        if (medindo) {
          stats.recebidos++;
          stats.bytes += jpeg.length;
          stats.chegada.push(agora);
          // metadata.timestamp: segundos desde a epoca, relogio do Chrome. Mesma maquina, mesmo relogio.
          if (meta?.timestamp) stats.latCaptura.push(Date.now() - meta.timestamp * 1000);
        }
        if (VARIANTE !== "sem-img") {
          const t = performance.now();
          try {
            img.current?.setImage(jpeg);
            if (medindo) {
              stats.aplicados++;
              stats.aplicarMs.push(performance.now() - t);
            }
          } catch {
            stats.erros++;
          }
        }
      });
      if (MODO === "bench") {
        await Bun.sleep(2500); // aquecimento: primeiro quadro, decodificacao, cache de textura
        const cpuB0 = process.cpuUsage();
        const cpuC0 = cpuDoChrome();
        const rss0 = process.memoryUsage().rss / 1048576;
        // quadros PINTADOS: o overlay de depuracao do GPUIX conta cada frame desenhado e o tempo de desenho
        gpuix.setDebugFrameOverlay?.("minimal");
        await Bun.sleep(300);
        gpuix.resetDebugFrameOverlayStats?.();
        const rssChrome0 = rssMB(processosDoChrome());
        const raf0 = Number(await n.view.evaluate("window.__raf"));
        const t0 = performance.now();
        medindo = true;
        await Bun.sleep(SEGUNDOS * 1000);
        medindo = false;
        const dur = (performance.now() - t0) / 1000;
        const pintura = gpuix.getDebugFrameOverlayStats?.() ?? null;
        const cb = process.cpuUsage(cpuB0);
        const cpuBun = (cb.user + cb.system) / 1e6 / dur;
        const cpuChrome = (cpuDoChrome() - cpuC0) / dur;
        const raf1 = Number(await n.view.evaluate("window.__raf"));
        const intervalos = stats.chegada.slice(1).map((t, i) => t - stats.chegada[i]!);
        const res = {
          variante: VARIANTE,
          segundos: dur,
          quadrosRecebidosPorS: stats.recebidos / dur,
          setImagePorS: stats.aplicados / dur,
          rafDaPaginaPorS: (raf1 - raf0) / dur,
          kbPorQuadro: stats.recebidos ? stats.bytes / stats.recebidos / 1024 : 0,
          aplicarMsMediana: mediana(stats.aplicarMs),
          aplicarMsP95: p(stats.aplicarMs, 0.95),
          aplicarMsMax: Math.max(...stats.aplicarMs, 0),
          intervaloMsMediana: mediana(intervalos),
          intervaloMsP95: p(intervalos, 0.95),
          intervaloMsMax: Math.max(...intervalos, 0),
          latenciaCapturaMsMediana: mediana(stats.latCaptura),
          latenciaCapturaMsP95: p(stats.latCaptura, 0.95),
          cpuBunNucleos: cpuBun,
          cpuChromeNucleos: cpuChrome,
          rssBunMB: [rss0, process.memoryUsage().rss / 1048576],
          rssChromeMB: [rssChrome0, rssMB(processosDoChrome())],
          erros: stats.erros,
          pintadosPorS: pintura ? pintura.frames / dur : null,
          desenhoMsP90: pintura?.p90Ms ?? null,
          desenhoMsP99: pintura?.p99Ms ?? null,
          desenhoMsMax: pintura?.maxMs ?? null,
        };
        if (SAIDA) writeFileSync(SAIDA, JSON.stringify(res, null, 2));
        console.log(JSON.stringify(res));
        await n.fechar();
        site.parar();
        process.exit(0);
      } else {
        medindo = true;
        const t0 = performance.now();
        setInterval(async () => {
          try {
            const e = await n.estado();
            setPagina(
              `cliques=${e.cliques.length} ultimo=${e.cliques.at(-1) ? `${e.cliques.at(-1).x},${e.cliques.at(-1).y}@${e.cliques.at(-1).alvo}` : "-"} foco=${e.focoEm} texto=[${e.texto}]`,
            );
            const s = (performance.now() - t0) / 1000;
            setLeitura(`setImage=${stats.aplicados} em ${s.toFixed(0)}s (${(stats.aplicados / s).toFixed(1)}/s) erros=${stats.erros}`);
          } catch (err: any) {
            setPagina("erro: " + err?.message);
          }
        }, 400);
      }
    })().catch((e) => {
      console.error("FALHA", e);
      setLeitura("falha: " + e?.message);
    });
    return () => {
      nav.current?.fechar();
      site.parar();
    };
  }, []);

  useLayoutEffect(() => {}, []);

  const aoClicar = (ev: { x?: number; y?: number }) => {
    const c = caixa.current;
    const px = (((ev.x ?? 0) - c.x) * PAGINA_W) / c.w;
    const py = (((ev.y ?? 0) - c.y) * PAGINA_H) / c.h;
    setUltimoClique(`janela(${ev.x?.toFixed(0)},${ev.y?.toFixed(0)}) caixa(${c.x.toFixed(0)},${c.y.toFixed(0)} ${c.w.toFixed(0)}x${c.h.toFixed(0)}) -> pagina(${px.toFixed(1)},${py.toFixed(1)})`);
    nav.current?.clicar(px, py);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", backgroundColor: "#15171c", padding: 8, gap: 6 }}>
      <div
        testId="caixa"
        onLayout={(e) => (caixa.current = { x: e.x ?? 0, y: e.y ?? 0, w: e.width ?? CAIXA_W, h: e.height ?? CAIXA_H })}
        style={{ width: CAIXA_W, height: CAIXA_H, flexShrink: 0 }}
      >
        <img ref={img} testId="tela" objectFit="fill" onClick={aoClicar} style={{ width: CAIXA_W, height: CAIXA_H }} />
      </div>
      <text testId="leitura" style={{ color: "#9fe8a8", fontSize: 13 }}>{leitura}</text>
      <text testId="pagina" style={{ color: "#9fd3ff", fontSize: 13 }}>{pagina}</text>
      <text testId="clique" style={{ color: "#ffd479", fontSize: 13 }}>{ultimoClique}</text>
      <div style={{ display: "flex", flexDirection: "row", gap: 8, alignItems: "center" }}>
        <input
          testId="entrada"
          value={rascunho}
          onChange={(e) => setRascunho(e.value ?? "")}
          onSubmit={(e) => {
            nav.current?.texto(e.value ?? rascunho);
            setRascunho("");
          }}
          placeholder="digite aqui e Enter envia ao navegador"
          style={{ width: 520, height: 30, paddingLeft: 8, fontSize: 15, color: "#fff", backgroundColor: "#272b34", borderRadius: 6 }}
        />
        <div
          testId="enviar"
          onClick={() => {
            nav.current?.texto(rascunho);
            setRascunho("");
          }}
          style={{ padding: 6, backgroundColor: "#2f6f4f", borderRadius: 6, cursor: "pointer" }}
        >
          <text style={{ color: "#fff", fontSize: 14 }}>enviar</text>
        </div>
      </div>
    </div>
  );
}

render(<App />, { title: "painel ao vivo", width: CAIXA_W + 16, height: CAIXA_H + 170, focus: process.env.GPUIX_BACKGROUND !== "1" });
