// A raiz de toda janela do Estúdio: fundo, fonte padrão, fontes registradas, tooltip e configuração.
import type { ReactNode } from "react";
import { render, type RenderOptions } from "@gpuix/react";
import { TooltipProvider } from "@gpuix/react";
import { cor, fonte, layout, tipo } from "../tema/tokens";
import { estilo } from "../tema/estilo";
import { Fontes } from "./fontes";
import { detectaMovimentoReduzido, ProvedorDeConfiguracao, type Configuracao } from "./configuracao";

export function Raiz({ children, configuracao }: { children: ReactNode; configuracao?: Partial<Configuracao> }) {
  const valor: Configuracao = { movimentoReduzido: detectaMovimentoReduzido(), mostrarBroto: true, ...configuracao };
  return (
    <ProvedorDeConfiguracao valor={valor}>
      <TooltipProvider delayDuration={350}>
        <Fontes />
        <div
          style={estilo(
            {
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              backgroundColor: cor.ground,
              color: cor.text,
              fontFamily: fonte.ui,
              fontSize: tipo.body.tamanho,
              lineHeight: tipo.body.linha,
            },
            "Raiz",
          )}
        >
          {children}
        </div>
      </TooltipProvider>
    </ProvedorDeConfiguracao>
  );
}

/** Abre a janela do Estúdio (1440x900, mínimo 1280x800). Em modo terminal (captura) o tamanho vem do terminal. */
export function iniciar(app: ReactNode, opcoes: RenderOptions & { configuracao?: Partial<Configuracao> } = {}) {
  const { configuracao, ...janela } = opcoes;
  return render(<Raiz configuracao={configuracao}>{app}</Raiz>, {
    title: "Estúdio",
    appId: "br.agrotrace.estudio",
    width: layout.janela[0],
    height: layout.janela[1],
    minWidth: layout.janelaMinima[0],
    minHeight: layout.janelaMinima[1],
    // O foco é desenhado à mão (focusVisible). O padrão do GPUIX apaga os outros controles a 40% enquanto um tem foco.
    keyboardFocusDim: false,
    ...janela,
  });
}
