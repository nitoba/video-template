// Teste 4: inventario visual para um design system "premium". Uma tela, varias celulas, cada uma com um id (A1, B2...)
// que a tabela do README usa. Onde o GPUIX nao tem a propriedade, a celula usa a propriedade mesmo assim (sondagem):
// se aparecer igual ao controle, a propriedade foi ignorada.
// CAP_FONTES=estaticas (padrao) | variaveis. Entrada em modo terminal para fotografar (ver captura.ts).
import { useEffect, useState, type ReactNode } from "react";
import { render, motion, AnimatePresence, useGpuixRequired } from "@gpuix/react";
import * as TooltipPrimitive from "@gpuix/react/tooltip";
import * as SelectPrimitive from "@gpuix/react/select";
import * as Dialog from "@gpuix/react/dialog";
import { Button } from "@gpuix/react/button";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const FONTES = process.env.CAP_FONTES ?? "estaticas";
const DIR = import.meta.dir;
const ARQ_FONTES =
  FONTES === "variaveis" ? ["Rubik-variavel.ttf", "Saira-variavel.ttf"] : ["Rubik-400.ttf", "Rubik-700.ttf", "Saira-400.ttf", "Saira-700.ttf"];

// PNG de teste (degrade) sem dependencias
function pngDegrade(w: number, h: number) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      raw[o] = (x * 255) / w;
      raw[o + 1] = (y * 255) / h;
      raw[o + 2] = 160;
    }
  }
  const crc = (b: Buffer) => {
    let c = ~0;
    for (const x of b) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    return ~c >>> 0;
  };
  const bl = (t: string, d: Buffer) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const c = Buffer.concat([Buffer.from(t), d]);
    const k = Buffer.alloc(4);
    k.writeUInt32BE(crc(c));
    return Buffer.concat([l, c, k]);
  };
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(w, 0);
  ih.writeUInt32BE(h, 4);
  ih[8] = 8;
  ih[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bl("IHDR", ih), bl("IDAT", deflateSync(raw)), bl("IEND", Buffer.alloc(0))]);
}
const PNG_URL = `data:image/png;base64,${pngDegrade(160, 100).toString("base64")}`;
const SVG_COR = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3d71"/><stop offset="1" stop-color="#3366ff"/></linearGradient></defs><circle cx="32" cy="32" r="28" fill="url(#g)"/><path d="M20 34l8 8 16-18" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/></svg>`;
const SVG_URL = `data:image/svg+xml;base64,${Buffer.from(SVG_COR).toString("base64")}`;
const SVG_ICONE = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z"/></svg>`;
const SVG_PREENCHIDO = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><defs><linearGradient id="g2"><stop offset="0" stop-color="#ff0"/><stop offset="1" stop-color="#f0f"/></linearGradient></defs><circle cx="12" cy="12" r="10" fill="url(#g2)"/></svg>`;
const FOTO = join(DIR, "evidencias", "amostra.jpg");

const FUNDO = "#14161c";
const CARTAO = "#1d212b";
const T = { color: "#e6e9f2", fontSize: 12 } as const;
const stripes = (
  <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", flexDirection: "row" }}>
    {Array.from({ length: 12 }, (_, i) => (
      <div key={i} style={{ flexGrow: 1, backgroundColor: i % 2 ? "#ff7a59" : "#3ddc97" }} />
    ))}
  </div>
);

function Cel({ id, nome, children, h = 118 }: { id: string; nome: string; children: ReactNode; h?: number }) {
  return (
    <div style={{ width: 232, height: h + 36, padding: 8, display: "flex", flexDirection: "column", gap: 6, backgroundColor: CARTAO, borderRadius: 10 }}>
      <text style={{ color: "#8aa4ff", fontSize: 11 }}>{`${id}  ${nome}`}</text>
      <div style={{ position: "relative", height: h, display: "flex", alignItems: "center", justifyContent: "center" }}>{children}</div>
    </div>
  );
}

const Caixa = ({ style, children }: { style?: object; children?: ReactNode }) => (
  <div style={{ width: 90, height: 70, backgroundColor: "#4d6bff", display: "flex", alignItems: "center", justifyContent: "center", ...style }}>{children}</div>
);

function Fontes() {
  const r = useGpuixRequired();
  useEffect(() => {
    for (const f of ARQ_FONTES) {
      try {
        (r as any).registerFont?.(readFileSync(join(DIR, "fontes", f)));
      } catch (e: any) {
        console.error("registerFont falhou:", f, e?.message);
      }
    }
  }, [r]);
  return null;
}

function App() {
  const [modelo, setModelo] = useState("opus");
  const [aberto, setAberto] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setAberto(false), 99999);
    return () => clearTimeout(t);
  }, []);
  const modelos = [
    { value: "sonnet", label: "Sonnet 5.5" },
    { value: "opus", label: "Opus 5.5" },
  ];
  return (
    <TooltipPrimitive.Provider delayDuration={100}>
      <div style={{ width: "100%", height: "100%", backgroundColor: FUNDO, padding: 10, display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 8, alignContent: "start" }}>
        <Fontes />
        {/* A: raios */}
        <Cel id="A1" nome="raio 16 / TL+BR / pílula / círculo">
          <div style={{ display: "flex", flexDirection: "row", gap: 6 }}>
            <Caixa style={{ width: 46, borderRadius: 16 }} />
            <Caixa style={{ width: 46, borderTopLeftRadius: 24, borderBottomRightRadius: 24 }} />
            <Caixa style={{ width: 60, height: 28, borderRadius: 999 }} />
            <Caixa style={{ width: 40, height: 40, borderRadius: 20 }} />
          </div>
        </Cel>
        <Cel id="A2" nome="overflow hidden recorta filho?">
          <div style={{ width: 100, height: 80, borderRadius: 24, overflow: "hidden", backgroundColor: "#2b3350" }}>
            <div style={{ width: 120, height: 40, backgroundColor: "#ff3d71" }} />
          </div>
        </Cel>
        <Cel id="B1" nome="bordas por lado (top 4, left 4, bottom 1)">
          <Caixa style={{ backgroundColor: "#0f1115", borderTopWidth: 4, borderLeftWidth: 4, borderBottomWidth: 1, borderColor: "#7fe0ff" }} />
        </Cel>
        <Cel id="B2" nome="borda + raio; tracejada; cor por lado?">
          <div style={{ display: "flex", flexDirection: "row", gap: 6 }}>
            <Caixa style={{ width: 54, backgroundColor: "#0f1115", borderWidth: 3, borderColor: "#ffd479", borderRadius: 12 }} />
            <Caixa style={{ width: 54, backgroundColor: "#0f1115", borderWidth: 2, borderStyle: "dashed", borderColor: "#ffd479" }} />
            <Caixa style={{ width: 54, backgroundColor: "#0f1115", borderWidth: 4, borderTopColor: "#ff3d71", borderBottomColor: "#3ddc97", borderColor: "#7fe0ff" } as any} />
          </div>
        </Cel>
        <Cel id="B3" nome="outline + offset (anel)">
          <Caixa style={{ borderRadius: 10, outlineWidth: 3, outlineColor: "#3ddc97", outlineOffset: 5 }} />
        </Cel>
        <Cel id="C1" nome="sombras: suave / dupla / glow" h={118}>
          <div style={{ display: "flex", flexDirection: "row", gap: 14 }}>
            <Caixa style={{ width: 50, borderRadius: 10, backgroundColor: "#e6e9f2", boxShadow: { offsetX: 0, offsetY: 8, blurRadius: 18, spreadRadius: 0, color: "#000000cc" } }} />
            <Caixa style={{ width: 50, borderRadius: 10, backgroundColor: "#e6e9f2", boxShadow: [{ offsetX: 0, offsetY: 1, blurRadius: 2, spreadRadius: 0, color: "#0000004d" }, { offsetX: 0, offsetY: 10, blurRadius: 24, spreadRadius: -4, color: "#4d6bff99" }] }} />
            <Caixa style={{ width: 50, borderRadius: 25, height: 50, backgroundColor: "#0f1115", boxShadow: { offsetX: 0, offsetY: 0, blurRadius: 24, spreadRadius: 4, color: "#7fe0ffcc" } }} />
          </div>
        </Cel>
        <Cel id="C2" nome="sombra inset">
          <Caixa style={{ borderRadius: 14, backgroundColor: "#2b3350", boxShadow: [{ offsetX: 0, offsetY: 3, blurRadius: 10, spreadRadius: 0, color: "#000000cc", inset: true }, { offsetX: 0, offsetY: 0, blurRadius: 0, spreadRadius: 1, color: "#ffffff30", inset: true }] }} />
        </Cel>
        <Cel id="D1" nome="degradê 2 paradas: 90°, 45° oklab">
          <div style={{ display: "flex", flexDirection: "row", gap: 6 }}>
            <Caixa style={{ width: 70, borderRadius: 12, backgroundColor: undefined, background: { type: "linear-gradient", angle: 90, stops: [{ color: "#7c3aed", position: 0 }, { color: "#06b6d4", position: 1 }] } } as any} />
            <Caixa style={{ width: 70, borderRadius: 12, backgroundColor: undefined, background: { type: "linear-gradient", angle: 45, colorSpace: "oklab", stops: [{ color: "#ff3d71", position: 0 }, { color: "#ffd479", position: 1 }] } } as any} />
          </div>
        </Cel>
        <Cel id="D2" nome="3 paradas = 2 divs; string CSS; alfa sobre listras">
          <div style={{ display: "flex", flexDirection: "row", gap: 6 }}>
            <div style={{ display: "flex", flexDirection: "row", width: 62, height: 70, borderRadius: 12, overflow: "hidden" }}>
              <div style={{ width: 31, height: 70, background: { type: "linear-gradient", angle: 90, stops: [{ color: "#ff0000", position: 0 }, { color: "#00ff00", position: 1 }] } as any }} />
              <div style={{ width: 31, height: 70, background: { type: "linear-gradient", angle: 90, stops: [{ color: "#00ff00", position: 0 }, { color: "#0000ff", position: 1 }] } as any }} />
            </div>
            <Caixa style={{ width: 62, borderRadius: 12, backgroundColor: undefined, background: "linear-gradient(90deg,#f00,#00f)" } as any} />
            <div style={{ position: "relative", width: 62, height: 70, borderRadius: 12, overflow: "hidden" }}>
              {stripes}
              <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, background: { type: "linear-gradient", angle: 180, stops: [{ color: "#14161c00", position: 0 }, { color: "#14161cff", position: 1 }] } as any }} />
            </div>
          </div>
        </Cel>
        <Cel id="E1" nome="opacidade 40% / fundo translúcido">
          <div style={{ position: "relative", width: 200, height: 80, borderRadius: 10, overflow: "hidden" }}>
            {stripes}
            <div style={{ position: "absolute", left: 10, top: 10, width: 80, height: 60, backgroundColor: "#14161c", opacity: 0.4, borderRadius: 8 }} />
            <div style={{ position: "absolute", left: 110, top: 10, width: 80, height: 60, backgroundColor: "#14161ccc", borderRadius: 8 }} />
          </div>
        </Cel>
        <Cel id="F1" nome="backdrop-filter blur / filter blur (sondagem)">
          <div style={{ position: "relative", width: 200, height: 80, borderRadius: 10, overflow: "hidden" }}>
            {stripes}
            <div style={{ position: "absolute", left: 10, top: 10, width: 86, height: 60, backgroundColor: "#ffffff22", borderRadius: 8, backdropFilter: "blur(12px)" } as any} />
            <div style={{ position: "absolute", left: 106, top: 14, filter: "blur(4px)" } as any}><text style={{ color: "#fff", fontSize: 22 }}>nítido?</text></div>
          </div>
        </Cel>
        <Cel id="G1" nome="Saira 400/700 e Rubik 400/700">
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <text style={{ ...T, fontFamily: "Saira", fontWeight: 400, fontSize: 17 }}>Saira 400 ação coração Ãé</text>
            <text style={{ ...T, fontFamily: "Saira", fontWeight: 700, fontSize: 17 }}>Saira 700 ação coração Ãé</text>
            <text style={{ ...T, fontFamily: "Rubik", fontWeight: 400, fontSize: 17 }}>Rubik 400 ação coração Ãé</text>
            <text style={{ ...T, fontFamily: "Rubik", fontWeight: 700, fontSize: 17 }}>Rubik 700 ação coração Ãé</text>
            <text style={{ ...T, fontSize: 17 }}>Padrão ação coração Ãé</text>
          </div>
        </Cel>
        <Cel id="G2" nome="pesos 300/500/600/800; itálico; letterSpacing" h={150}>
          <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
            <text style={{ ...T, fontFamily: "Rubik", fontWeight: 300, fontSize: 14 }}>Rubik 300 leve</text>
            <text style={{ ...T, fontFamily: "Rubik", fontWeight: 500, fontSize: 14 }}>Rubik 500 médio</text>
            <text style={{ ...T, fontFamily: "Rubik", fontWeight: 600, fontSize: 14 }}>Rubik 600 semi</text>
            <text style={{ ...T, fontFamily: "Rubik", fontWeight: 800, fontSize: 14 }}>Rubik 800 extra</text>
            <text style={{ ...T, fontFamily: "Saira", fontSize: 14, fontStyle: "italic" } as any}>Saira fontStyle italic</text>
            <text style={{ ...T, fontFamily: "Saira", fontSize: 14, letterSpacing: 4 } as any}>letterSpacing 4</text>
          </div>
        </Cel>
        <Cel id="H1" nome="<svg source> tingido; traço; gradiente">
          <div style={{ display: "flex", flexDirection: "row", gap: 10, alignItems: "center" }}>
            <svg source={SVG_ICONE} style={{ width: 36, height: 36, color: "#ffd479" }} />
            <svg source={SVG_ICONE} style={{ width: 36, height: 36, color: "#3ddc97" }} />
            <svg source={SVG_PREENCHIDO} style={{ width: 36, height: 36, color: "#7fe0ff" }} />
            <img src={SVG_URL} style={{ width: 48, height: 48 }} />
          </div>
        </Cel>
        <Cel id="I1" nome="imagens: PNG, JPEG, cover, raio, remota">
          <div style={{ display: "flex", flexDirection: "row", gap: 6 }}>
            <img src={PNG_URL} objectFit="cover" style={{ width: 44, height: 70, borderRadius: 10 }} />
            <img src={FOTO} objectFit="cover" style={{ width: 44, height: 70, borderRadius: 22 }} />
            <img src={FOTO} objectFit="contain" style={{ width: 44, height: 70 }} />
            <img src="https://github.com/remorses.png" objectFit="cover" style={{ width: 44, height: 70, borderRadius: 6 }} />
          </div>
        </Cel>
        <Cel id="J1" nome="hover / pressionado (passe o mouse; segure)">
          <div testId="hover" style={{ width: 150, height: 50, borderRadius: 10, backgroundColor: "#2b3350", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", hover: { backgroundColor: "#4d6bff", borderRadius: 25 }, active: { backgroundColor: "#ff3d71", opacity: 0.8 } }}>
            <text style={{ color: "#fff", fontSize: 13 }}>hover / active</text>
          </div>
        </Cel>
        <Cel id="J2" nome="focus ring (Tab): focusVisible + dim">
          <div style={{ display: "flex", flexDirection: "row", gap: 10 }}>
            {[1, 2, 3].map((n) => (
              <div key={n} tabIndex={0} testId={`foco-${n}`} style={{ width: 50, height: 40, borderRadius: 8, backgroundColor: "#2b3350", display: "flex", alignItems: "center", justifyContent: "center", focusVisible: { outlineWidth: 2, outlineColor: "#7fe0ff", outlineOffset: 3 } }}>
                <text style={{ color: "#fff", fontSize: 13 }}>{String(n)}</text>
              </div>
            ))}
          </div>
        </Cel>
        <Cel id="K1" nome="motion.div (largura/raio/opacidade, 1,5 s)">
          <div style={{ display: "flex", flexDirection: "column", gap: 6, width: 210 }}>
            <motion.div testId="motion" initial={{ width: 20, opacity: 0.2, borderRadius: 2 }} animate={{ width: 200, opacity: 1, borderRadius: 18 }} transition={{ duration: 1.5, ease: "easeInOut" }} style={{ height: 30, backgroundColor: "#3ddc97" }} />
            <div style={{ width: 90, height: 30, backgroundColor: "#ff7a59", transform: "rotate(12deg) scale(1.2)" } as any}><text style={{ color: "#000", fontSize: 11 }}>transform?</text></div>
          </div>
        </Cel>
        <Cel id="K2" nome="AnimatePresence (saída com fade)">
          <AnimatePresence>
            {aberto ? (
              <motion.div key="t" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} style={{ padding: 10, backgroundColor: "#2b3350", borderRadius: 8 }}>
                <text style={{ color: "#fff", fontSize: 13 }}>Toast</text>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </Cel>
        <Cel id="L1" nome="scrollbar (scrollbarColor) / sem">
          <div style={{ display: "flex", flexDirection: "row", gap: 10 }}>
            <div style={{ width: 90, height: 100, overflowY: "scroll", scrollbarColor: "#8aa4ffcc", scrollbarWidth: 6, backgroundColor: "#0f1115", borderRadius: 8 }}>
              {Array.from({ length: 20 }, (_, i) => <div key={i} style={{ padding: 4 }}><text style={T}>{`linha ${i}`}</text></div>)}
            </div>
            <div style={{ width: 90, height: 100, overflowY: "scroll", backgroundColor: "#0f1115", borderRadius: 8 }}>
              {Array.from({ length: 20 }, (_, i) => <div key={i} style={{ padding: 4 }}><text style={T}>{`linha ${i}`}</text></div>)}
            </div>
          </div>
        </Cel>
        <Cel id="M1" nome="tooltip (hover) e select (clique)">
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <TooltipPrimitive.Root>
              <TooltipPrimitive.Trigger asChild>
                <div tabIndex={0} testId="dica" style={{ padding: 8, backgroundColor: "#2b3350", borderRadius: 8 }}><text style={T}>passe aqui</text></div>
              </TooltipPrimitive.Trigger>
              <TooltipPrimitive.Content side="top" sideOffset={6} style={{ padding: 6, backgroundColor: "#0a0c10", borderRadius: 6, boxShadow: { offsetX: 0, offsetY: 6, blurRadius: 16, spreadRadius: 0, color: "#000000aa" } }}>
                <text style={{ color: "#fff", fontSize: 12 }}>Dica com raio e sombra</text>
              </TooltipPrimitive.Content>
            </TooltipPrimitive.Root>
            <SelectPrimitive.Root items={modelos} value={modelo} onValueChange={setModelo}>
              <SelectPrimitive.Trigger testId="select" style={{ width: 150, height: 30, padding: 6, backgroundColor: "#2b3350", borderRadius: 8 }}>
                <SelectPrimitive.Value style={{ color: "#fff", fontSize: 12 }} />
              </SelectPrimitive.Trigger>
              <SelectPrimitive.Content sideOffset={4} style={{ width: 150, padding: 4, backgroundColor: "#0a0c10", borderRadius: 10, borderWidth: 1, borderColor: "#ffffff22", boxShadow: { offsetX: 0, offsetY: 10, blurRadius: 24, spreadRadius: 0, color: "#000000cc" } }}>
                {modelos.map((m) => (
                  <SelectPrimitive.Item key={m.value} value={m.value} style={(s: any) => ({ padding: 6, borderRadius: 6, backgroundColor: s.highlighted ? "#4d6bff" : "#0a0c10" })}>
                    <text style={{ color: "#fff", fontSize: 12 }}>{m.label}</text>
                  </SelectPrimitive.Item>
                ))}
              </SelectPrimitive.Content>
            </SelectPrimitive.Root>
          </div>
        </Cel>
        <Cel id="M2" nome="dialog (modal) e <anchored> popover">
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <Dialog.Root>
              <Dialog.Trigger style={{ padding: 8, backgroundColor: "#2f6f4f", borderRadius: 8 }} testId="abrir-dialogo"><text style={{ color: "#fff", fontSize: 12 }}>abrir diálogo</text></Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Backdrop style={{ backgroundColor: "#000000aa" }} />
                <Dialog.Popup style={{ width: 320, padding: 16, backgroundColor: "#1d212b", borderRadius: 16, borderWidth: 1, borderColor: "#ffffff22", boxShadow: { offsetX: 0, offsetY: 20, blurRadius: 50, spreadRadius: 0, color: "#000000dd" } }}>
                  <Dialog.Title><text style={{ color: "#fff", fontSize: 16, fontFamily: "Saira", fontWeight: 700 }}>Aprovar a prova?</text></Dialog.Title>
                  <div style={{ height: 8 }} />
                  <Dialog.Close testId="fechar-dialogo" style={{ padding: 8, backgroundColor: "#4d6bff", borderRadius: 8 }}><text style={{ color: "#fff", fontSize: 13 }}>Fechar</text></Dialog.Close>
                </Dialog.Popup>
              </Dialog.Portal>
            </Dialog.Root>
            <Button testId="botao" style={{ padding: 8, backgroundColor: "#2b3350", borderRadius: 8 }}><text style={{ color: "#fff", fontSize: 12 }}>Button (tab stop)</text></Button>
          </div>
        </Cel>
        <Cel id="N1" nome="texto: ellipsis, lineClamp, sublinhado, seleção">
          <div style={{ width: 200, display: "flex", flexDirection: "column", gap: 3 }}>
            <text style={{ ...T, width: 200, whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }}>Texto muito longo que deve virar reticências no fim da linha</text>
            <text style={{ ...T, lineClamp: 2 } as any}>Texto de várias linhas que deve ser cortado em duas linhas com reticências no fim, aqui um pouco mais de texto.</text>
            <text style={{ ...T, textDecoration: "underline" }}>sublinhado</text>
            <text style={{ ...T, textAlign: "right", width: 200 }}>à direita</text>
          </div>
        </Cel>
        <Cel id="N2" nome="markdown / code nativos">
          <div style={{ width: 210, height: 110, overflow: "hidden" }}>
            <markdown source={"**negrito** e `código`\n\n- item um\n- item dois"} style={{ width: 210 }} />
          </div>
        </Cel>
      </div>
    </TooltipPrimitive.Provider>
  );
}

render(<App />, { title: "capacidades", width: Number(process.env.CAP_W ?? 1000), height: Number(process.env.CAP_H ?? 780), focus: process.env.GPUIX_BACKGROUND !== "1" });
