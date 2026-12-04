import type { ReactNode } from "react";
import type { EventPayload } from "@gpuix/native";
import { estilo, type Estilo } from "../../tema/estilo";

export interface CaixaProps {
  e?: Estilo;
  /** Nome para a mensagem de erro de estilo. */
  nome?: string;
  testId?: string;
  onClick?: (e: EventPayload) => void;
  children?: ReactNode;
}

/** Um `<div>` cujo estilo passa pela camada segura. É o tijolo dos componentes compostos. */
export function Caixa({ e = {}, nome = "Caixa", children, ...resto }: CaixaProps) {
  return (
    <div {...resto} style={estilo(e, nome)}>
      {children}
    </div>
  );
}

/** Caixa em linha (`flexDirection: row`). */
export function Linha({ e = {}, nome = "Linha", children, ...resto }: CaixaProps) {
  return (
    <div {...resto} style={estilo({ display: "flex", flexDirection: "row", ...e }, nome)}>
      {children}
    </div>
  );
}

/** Caixa em coluna (`flexDirection: column`). */
export function Coluna({ e = {}, nome = "Coluna", children, ...resto }: CaixaProps) {
  return (
    <div {...resto} style={estilo({ display: "flex", flexDirection: "column", ...e }, nome)}>
      {children}
    </div>
  );
}
