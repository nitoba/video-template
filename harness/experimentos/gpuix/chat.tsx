// Teste 3: layout de chat. Barra lateral rolavel + conversa de 500 mensagens rolavel + compositor.
// CHAT_LAYOUT=irmaos   duas areas de rolagem irmas (barra lateral e <virtual-list>), nenhuma dentro da outra
// CHAT_LAYOUT=aninhado a pagina inteira rola (overflow scroll) e a barra lateral e a lista rolam dentro dela
// CHAT_LAYOUT=lista-simples  como irmaos, mas a conversa e um div com overflow scroll (sem virtualizar)
import { useState, useCallback } from "react";
import { render } from "@gpuix/react";

const LAYOUT = process.env.CHAT_LAYOUT ?? "irmaos";
const N = Number(process.env.CHAT_N ?? 500);
const ALINHA = (process.env.CHAT_ALINHA ?? "bottom") as "top" | "bottom";

const FRASES = [
  "Pronto.",
  "Rodei o conferir e a ação do botão saiu no marco certo, mas o coração do vídeo (a narração) passou do limite em 0,4 s.",
  "Aprovado.",
  "Mudança pedida no quadro 214: a legenda cobre o ícone. Pode subir 24 px e reduzir o corpo para 38?",
  "Gerei a prova. São 18,6 s, 560 quadros, e o áudio da trilha ficou 6 dB abaixo da voz, como no guia.",
  "Ãé? Acentos: ção, ões, ãe, çü, É, Ó, Ú, â, ê, ô, à.",
];
type Msg = { id: number; quem: "voce" | "agente"; texto: string };
const inicial: Msg[] = Array.from({ length: N }, (_, i) => ({ id: i, quem: i % 3 === 1 ? "agente" : "voce", texto: `#${i} ${FRASES[(i * 7 + (i % 5)) % FRASES.length]}` }));
const conversas = Array.from({ length: 80 }, (_, i) => `Vídeo ${String(i).padStart(2, "0")} · exemplo-${i % 7}`);

const Bolha = ({ m }: { m: Msg }) => (
  <div style={{ paddingBottom: 10, display: "flex", flexDirection: "column", alignItems: m.quem === "voce" ? "end" : "start" }}>
    <div
      style={{
        maxWidth: 520,
        padding: 10,
        borderRadius: 12,
        backgroundColor: m.quem === "voce" ? "#2f4f8f" : "#2a2f3a",
        hover: { backgroundColor: m.quem === "voce" ? "#3a5faa" : "#343b49" },
      }}
    >
      <text style={{ color: "#f1f3f7", fontSize: 14, lineHeight: 20 }}>{m.texto}</text>
    </div>
  </div>
);

function App() {
  const [msgs, setMsgs] = useState(inicial);
  const [rascunho, setRascunho] = useState("");
  const [sbY, setSbY] = useState(0);
  const [externoY, setExternoY] = useState(0);
  const [listaY, setListaY] = useState(0);
  const [faixa, setFaixa] = useState("-");
  const [selecionada, setSelecionada] = useState(0);
  const enviar = useCallback((t: string) => {
    if (!t.trim()) return;
    setMsgs((m) => [...m, { id: m.length, quem: "voce", texto: t }]);
    setRascunho("");
  }, []);

  const lateral = (altura: number | string) => (
    <div style={{ width: 260, height: altura, flexShrink: 0, display: "flex", flexDirection: "column", backgroundColor: "#1b1e26" }}>
      <div style={{ padding: 10 }}>
        <text style={{ color: "#8aa4ff", fontSize: 15 }}>Vídeos</text>
      </div>
      <div
        testId="lateral"
        onScrollChange={(e) => setSbY(e.scrollY ?? 0)}
        style={{ flexGrow: 1, minHeight: 0, overflowY: "scroll", scrollbarColor: "#8c92a455", scrollbarWidth: 6 }}
      >
        {conversas.map((c, i) => (
          <div
            key={i}
            testId={`conv-${i}`}
            onClick={() => setSelecionada(i)}
            style={{ padding: 10, cursor: "pointer", backgroundColor: i === selecionada ? "#2b3350" : "transparent", hover: { backgroundColor: "#242a3b" } }}
          >
            <text style={{ color: "#d7dbe6", fontSize: 13 }}>{c}</text>
          </div>
        ))}
      </div>
    </div>
  );

  const conversa = (altura: number | string) => (
    <div style={{ flexGrow: 1, minWidth: 0, height: altura, display: "flex", flexDirection: "column", backgroundColor: "#14161c" }}>
      {LAYOUT === "lista-simples" ? (
        <div
          testId="conversa"
          onScrollChange={(e) => setListaY(e.scrollY ?? 0)}
          style={{ flexGrow: 1, minHeight: 0, overflowY: "scroll", padding: 12, scrollbarColor: "#8c92a455" }}
        >
          {msgs.map((m) => (
            <Bolha key={m.id} m={m} />
          ))}
        </div>
      ) : (
        <virtual-list
          alignment={ALINHA}
          followTail={ALINHA === "bottom"}
          estimatedItemHeight={64}
          onVisibleRange={(e) => setFaixa(`${Math.floor(e.startIndex ?? 0)}-${Math.floor(e.endIndex ?? 0)}`)}
          style={{ flexGrow: 1, minHeight: 0, padding: 12, scrollbarColor: "#8c92a455" }}
        >
          {msgs.map((m) => (
            <Bolha key={m.id} m={m} />
          ))}
        </virtual-list>
      )}
      <div style={{ padding: 10, backgroundColor: "#1b1e26", display: "flex", flexDirection: "row", gap: 8, alignItems: "end" }}>
        <textarea
          testId="compositor"
          value={rascunho}
          minRows={1}
          maxRows={5}
          placeholder="Escreva e Enter envia (Shift+Enter quebra a linha)"
          onChange={(e) => setRascunho(e.value ?? "")}
          onSubmit={(e) => enviar(e.value ?? rascunho)}
          style={{ flexGrow: 1, minWidth: 0, fontSize: 14, lineHeight: 20, padding: 8, color: "#fff", backgroundColor: "#272b34", borderRadius: 8 }}
        />
        <div testId="enviar" onClick={() => enviar(rascunho)} style={{ padding: 10, borderRadius: 8, backgroundColor: "#2f6f4f", cursor: "pointer" }}>
          <text style={{ color: "#fff", fontSize: 14 }}>Enviar</text>
        </div>
      </div>
    </div>
  );

  const leitura = (
    <text testId="leitura" style={{ color: "#ffd479", fontSize: 12 }}>
      {`layout=${LAYOUT} msgs=${msgs.length} lateral.y=${sbY.toFixed(0)} conversa.y=${listaY.toFixed(0)} faixa=${faixa} externo.y=${externoY.toFixed(0)} sel=${selecionada}`}
    </text>
  );

  if (LAYOUT === "aninhado") {
    return (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: "#0f1115" }}>
        {leitura}
        <div testId="externo" onScrollChange={(e) => setExternoY(e.scrollY ?? 0)} style={{ flexGrow: 1, minHeight: 0, overflowY: "scroll", scrollbarColor: "#ffffff66", scrollbarWidth: 8 }}>
          <div style={{ padding: 8 }}><text style={{ color: "#fff", fontSize: 14 }}>Cabeçalho da pagina rolavel (externo)</text></div>
          <div style={{ display: "flex", flexDirection: "row", height: 520 }}>
            {lateral(520)}
            {conversa(520)}
          </div>
          <div style={{ height: 700, padding: 8 }}><text style={{ color: "#fff", fontSize: 14 }}>Rodape (faz o externo ter o que rolar)</text></div>
        </div>
      </div>
    );
  }
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: "#0f1115" }}>
      {leitura}
      <div style={{ display: "flex", flexDirection: "row", flexGrow: 1, minHeight: 0 }}>
        {lateral("100%")}
        {conversa("100%")}
      </div>
    </div>
  );
}

render(<App />, { title: "chat " + LAYOUT, width: 1000, height: 640, focus: process.env.GPUIX_BACKGROUND !== "1" });
