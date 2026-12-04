// Interruptor (liga e desliga). O botão do GPUIX dá o teclado (Enter e Espaço) e o tab stop. A bolinha desliza com
// `motion` (posição, 120 ms, curva ease-out); com movimento reduzido ela salta. Salvar sozinho, sem botão "Salvar".
import { Button } from "@gpuix/react/button";
import { motion } from "@gpuix/react";
import { cor, movimento } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo, type Estilo } from "../../tema/estilo";
import { useConfiguracao } from "../../gpuix/configuracao";

export interface InterruptorProps {
  ligado: boolean;
  onMudar?: (ligado: boolean) => void;
  desabilitado?: boolean;
  /** Obrigatório: o interruptor não tem texto. */
  rotuloAcessivel: string;
  forcar?: "hover" | "foco";
  testId?: string;
}

const LARGURA = 36;
const ALTURA = 20;
const BOLINHA = 14;
const MARGEM = 2;

export function Interruptor({ ligado, onMudar, desabilitado, rotuloAcessivel, forcar, testId }: InterruptorProps) {
  const { movimentoReduzido } = useConfiguracao();
  const hover = forcar === "hover";
  const fundo = ligado ? (hover ? cor.primaryHover : cor.primary) : cor.fill2;
  const borda = ligado ? fundo : hover ? cor.borderHover : cor.border;
  const anel: Estilo = { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento };
  const esquerda = ligado ? LARGURA - BOLINHA - MARGEM - 2 : MARGEM;
  const bolinha: Estilo = {
    position: "absolute",
    top: MARGEM,
    width: BOLINHA,
    height: BOLINHA,
    borderRadius: BOLINHA / 2,
    backgroundColor: ligado ? cor.onPrimary : cor.textMuted,
    // A bolinha é pintada e ficaria com o clique do pai.
    pointerEvents: "none",
  };
  return (
    <Button
      role="switch"
      aria-label={rotuloAcessivel}
      aria-selected={ligado}
      testId={testId}
      disabled={desabilitado}
      onClick={() => onMudar?.(!ligado)}
      style={estilo(
        {
          position: "relative",
          width: LARGURA,
          height: ALTURA,
          flexShrink: 0,
          borderRadius: ALTURA / 2,
          backgroundColor: fundo,
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: borda,
          opacity: desabilitado ? 0.4 : 1,
          cursor: desabilitado ? "not-allowed" : "pointer",
          ...(forcar === "foco" && anel),
          ...(!desabilitado && !forcar && { hover: ligado ? { backgroundColor: cor.primaryHover, borderColor: cor.primaryHover } : { borderColor: cor.borderHover }, focusVisible: anel }),
        },
        "Interruptor",
      )}
    >
      {movimentoReduzido ? (
        <div style={estilo({ ...bolinha, left: esquerda }, "Interruptor.bolinha")} />
      ) : (
        <motion.div
          initial={false}
          animate={{ left: esquerda }}
          transition={{ duration: movimento.quick / 1000, ease: movimento.curva }}
          style={estilo(bolinha, "Interruptor.bolinha")}
        />
      )}
    </Button>
  );
}
