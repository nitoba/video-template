// Tooltip sobre o primitivo do GPUIX (camada ancorada, aparece no hover e no foco do filho). Superfície opaca com
// borda e a sombra `shadow`. O filho precisa ser um elemento que repassa ref e props do GPUIX (o `Button` do GPUIX,
// o `Botao` com `dica`, ou um `<div tabIndex={0}>`): o tooltip se prende a ele.
import { useEffect, useState, type ReactElement } from "react";
import * as Primitivo from "@gpuix/react/tooltip";
import { cor, espaco, raio, sombra } from "../../tema/tokens";
import { estilo } from "../../tema/estilo";
import { Linha } from "./caixa";
import { Texto } from "./texto";

export interface TooltipProps {
  texto: string;
  /** Atalho de teclado, em mono ao lado do texto ("Ctrl K"). */
  atalho?: string;
  lado?: "top" | "right" | "bottom" | "left";
  /** Abre já aberto (galeria e testes). */
  abertoInicial?: boolean;
  children: ReactElement;
}

export function ConteudoDaDica({ texto, atalho }: Pick<TooltipProps, "texto" | "atalho">) {
  return (
    <Linha e={{ alignItems: "center", gap: espaco[2] }}>
      <Texto tipo="small" fixo>{texto}</Texto>
      {atalho && <Texto tipo="mono" cor="textMuted" fixo e={{ fontSize: 11 }}>{atalho}</Texto>}
    </Linha>
  );
}

export function Tooltip({ texto, atalho, lado = "top", abertoInicial, children }: TooltipProps) {
  // Aberto já no primeiro quadro, a camada ancora num lugar que o layout ainda não mediu e sai fora do gatilho.
  // Por isso `abertoInicial` espera o gatilho pintar antes de abrir.
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    if (!abertoInicial) return;
    const id = setTimeout(() => setAberto(true), 300);
    return () => clearTimeout(id);
  }, [abertoInicial]);
  // GPUIX 0.11 (medido numa janela real): com align="center" a camada põe a BORDA DIREITA (ou a de baixo) no centro do
  // gatilho em vez do centro dela. Medida a camada, o deslocamento de meia largura a centraliza de verdade.
  const [medida, setMedida] = useState({ largura: 0, altura: 0 });
  const controle = abertoInicial ? { open: aberto, onOpenChange: setAberto } : {};
  return (
    // Casca em linha: a raiz do tooltip é o que a camada ancora, e num pai em coluna ela esticaria até a largura toda.
    <div style={estilo({ display: "flex", flexDirection: "row" }, "Tooltip.casca")}>
    <Primitivo.Root {...controle}>
      <Primitivo.Trigger asChild>{children}</Primitivo.Trigger>
      <Primitivo.Content
        side={lado}
        align="center"
        alignOffset={(lado === "top" || lado === "bottom" ? medida.largura : medida.altura) / 2}
        onLayout={(e) => setMedida({ largura: e.width ?? 0, altura: e.height ?? 0 })}
        sideOffset={6}
        style={estilo(
          {
            paddingTop: espaco[1] + 2,
            paddingBottom: espaco[1] + 2,
            paddingLeft: espaco[2],
            paddingRight: espaco[2],
            backgroundColor: cor.fill2,
            borderWidth: 1,
            borderColor: cor.border,
            borderRadius: raio.md,
            boxShadow: sombra.shadow,
          },
          "Tooltip",
        )}
      >
        <ConteudoDaDica texto={texto} atalho={atalho} />
      </Primitivo.Content>
    </Primitivo.Root>
    </div>
  );
}
