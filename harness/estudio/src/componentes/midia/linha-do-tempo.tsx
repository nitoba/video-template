// A linha do tempo do player (docs/harness/referencias/player.png): trilha fina, progresso, traços dos marcos com o
// rótulo embaixo, pontos âmbar dos comentários, pontos vermelhos dos achados e o cursor. Clicar ou arrastar na trilha
// busca o quadro. O GPUIX não tem captura de ponteiro: o arrasto vale enquanto o mouse está sobre a trilha. Todo filho
// absoluto que não é botão leva `pointerEvents: none`: sem isso ele tapa o pai e o clique na trilha não chega (medido).
import { useState } from "react";
import { cor, espaco } from "../../tema/tokens";
import { estilo } from "../../tema/estilo";
import { Texto } from "../base/texto";
import { useQuadroAtual, type FonteDeQuadro } from "./fonte-de-quadro";
import { fracaoDoQuadro, quadroDoPonto } from "./tempo";
import { useLimites } from "./usar-limites";
import type { AchadoDoVideo, ComentarioDoVideo, DadosDoVideo, MarcaDoVideo } from "./tipos";

export interface LinhaDoTempoProps {
  /** Sem dados (sem render, erro) a trilha fica vazia e parada, com os traços onde os marcos estariam. */
  dados: DadosDoVideo | null;
  /** Duração dos marcos quando ainda não há arquivo: para desenhar os traços do estado vazio. */
  duracaoDeReferencia?: number;
  fonte: FonteDeQuadro;
  marcas: MarcaDoVideo[];
  comentarios?: ComentarioDoVideo[];
  achados?: AchadoDoVideo[];
  /** O comentário aberto ganha anel no ponto. */
  comentarioAbertoId?: string;
  aoBuscar?: (quadro: number) => void;
  aoAbrirComentario?: (id: string) => void;
  aoAbrirAchado?: (id: string) => void;
}

const ALTURA_DA_AREA = 20;
const TRILHA = 4;
const CURSOR = 14;
const PONTO = 8;

const posicaoDoTempo = (t: number, duracao: number, largura: number) => (duracao > 0 ? Math.min(1, Math.max(0, t / duracao)) * largura : 0);

/** O preenchimento e o cursor: separados da trilha porque são só eles que mudam a cada quadro. */
function Progresso({ fonte, quadros, largura }: { fonte: FonteDeQuadro; quadros: number; largura: number }) {
  const quadro = useQuadroAtual(fonte);
  const x = fracaoDoQuadro(quadro, quadros) * largura;
  return (
    <>
      <div style={estilo({ position: "absolute", left: 0, top: (ALTURA_DA_AREA - TRILHA) / 2, width: x, height: TRILHA, borderRadius: TRILHA / 2, backgroundColor: cor.textMuted, pointerEvents: "none" }, "LinhaDoTempo.progresso")} />
      <div
        testId="cursor-do-player"
        style={estilo(
          {
            position: "absolute",
            left: x - CURSOR / 2,
            top: (ALTURA_DA_AREA - CURSOR) / 2,
            width: CURSOR,
            height: CURSOR,
            borderRadius: CURSOR / 2,
            backgroundColor: cor.text,
            borderWidth: 1,
            borderColor: cor.ground,
            pointerEvents: "none",
          },
          "LinhaDoTempo.cursor",
        )}
      />
    </>
  );
}

export function LinhaDoTempo({ dados, duracaoDeReferencia = 18.67, fonte, marcas, comentarios = [], achados = [], comentarioAbertoId, aoBuscar, aoAbrirComentario, aoAbrirAchado }: LinhaDoTempoProps) {
  const [caixa, setCaixa] = useState({ w: 0 });
  const limites = useLimites();
  const duracao = dados ? dados.quadros / dados.fps : duracaoDeReferencia;
  const buscar = (x: number | undefined) => {
    const lim = limites.ler();
    if (!dados || !aoBuscar || x === undefined || !lim) return;
    aoBuscar(quadroDoPonto(x, lim.x, lim.w, dados.quadros));
  };
  const quadroParaX = (q: number) => (dados ? fracaoDoQuadro(q, dados.quadros) * caixa.w : 0);

  return (
    <div style={estilo({ display: "flex", flexDirection: "column", gap: espaco[2] + 1 }, "LinhaDoTempo")}>
      <div
        testId="linha-do-tempo"
        ref={limites.ref}
        onLayout={(e) => setCaixa({ w: e.width ?? 0 })}
        onMouseDown={(e) => buscar(e.x)}
        onMouseMove={(e) => e.pressedButton === 0 && buscar(e.x)}
        style={estilo({ position: "relative", height: ALTURA_DA_AREA, cursor: dados ? "pointer" : "default" }, "LinhaDoTempo.area")}
      >
        <div style={estilo({ position: "absolute", left: 0, top: (ALTURA_DA_AREA - TRILHA) / 2, width: caixa.w, height: TRILHA, borderRadius: TRILHA / 2, backgroundColor: cor.fill2, pointerEvents: "none" }, "LinhaDoTempo.trilha")} />
        {dados && <Progresso fonte={fonte} quadros={dados.quadros} largura={caixa.w} />}
        {marcas.map((m) => (
          <div key={m.id} style={estilo({ position: "absolute", left: posicaoDoTempo(m.tempo, duracao, caixa.w), top: 5, width: 1, height: 10, backgroundColor: cor.textPlaceholder, pointerEvents: "none" }, "LinhaDoTempo.traco")} />
        ))}
        {dados &&
          comentarios.map((c) => {
            const aberto = c.id === comentarioAbertoId;
            return (
              <div
                key={c.id}
                testId={`ponto-comentario-${c.id}`}
                onClick={() => aoAbrirComentario?.(c.id)}
                style={estilo(
                  {
                    position: "absolute",
                    left: quadroParaX(c.quadro) + 3 - PONTO / 2,
                    top: -4,
                    width: PONTO,
                    height: PONTO,
                    borderRadius: PONTO / 2,
                    backgroundColor: c.resolvido ? cor.textPlaceholder : cor.warnStrong,
                    ...(aberto && { outlineWidth: 2, outlineColor: cor.warnText, outlineOffset: 1 }),
                    cursor: "pointer",
                  },
                  "LinhaDoTempo.comentario",
                )}
              />
            );
          })}
        {dados &&
          achados.map((a) => (
            <div
              key={a.id}
              testId={`ponto-achado-${a.id}`}
              onClick={() => aoAbrirAchado?.(a.id)}
              style={estilo({ position: "absolute", left: quadroParaX(a.quadro) - 3, top: ALTURA_DA_AREA - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: cor.dangerStrong, cursor: "pointer" }, "LinhaDoTempo.achado")}
            />
          ))}
      </div>
      <div style={estilo({ position: "relative", height: 16, pointerEvents: "none" }, "LinhaDoTempo.rotulos")}>
        {marcas.map((m) => (
          <div key={m.id} style={estilo({ position: "absolute", left: Math.max(0, posicaoDoTempo(m.tempo, duracao, caixa.w) - 2), top: 0 }, "LinhaDoTempo.rotulo")}>
            <Texto tipo="mono" cor="textPlaceholder" fixo e={{ fontSize: 11 }}>{m.rotulo}</Texto>
          </div>
        ))}
      </div>
    </div>
  );
}
