import type { ReactNode } from "react";
import { cor as cores, tipo, type NomeCor, type NomeTipo } from "../../tema/tokens";
import { estilo, type Estilo } from "../../tema/estilo";

/** Os estilos de tokens.json; `rotulo` (13/500) é o texto de botões, chips e abas. */
export type TipoDeTexto = NomeTipo;

const ESTILOS = tipo;

/** O estilo de um tipo de texto, pronto para o `style` de um `<text>` (ou de um `<input>`). */
export function estiloDeTexto(nome: TipoDeTexto, cor: NomeCor | "herdar" = "text"): Estilo {
  const t = ESTILOS[nome];
  return { fontFamily: t.familia, fontSize: t.tamanho, lineHeight: t.linha, fontWeight: t.peso, ...(cor !== "herdar" && { color: cores[cor] }) };
}

export interface TextoProps {
  tipo?: TipoDeTexto;
  /**
   * Nome do papel de cor (`text`, `textMuted`, `dangerText`...). `herdar` não define cor: o texto usa a do pai, o que
   * deixa o `hover` nativo do pai mudar a cor do texto (o GPUIX herda `color` no texto, mas não no ícone).
   */
  cor?: NomeCor | "herdar";
  /** Uma linha só, com reticências no fim. Precisa de largura definida pelo pai ou por `e`. */
  truncar?: boolean;
  alinhar?: "left" | "center" | "right";
  sublinhado?: boolean;
  /** Texto que o usuário não deve selecionar (rótulos de botão, abas). */
  fixo?: boolean;
  /** Ajustes de layout (largura, margem). Não mude fonte nem cor por aqui: use `tipo` e `cor`. */
  e?: Estilo;
  children?: ReactNode;
}

/** O texto do Estúdio. Um `<text>` com fonte, tamanho, linha e peso de um estilo de tokens. */
export function Texto({ tipo: nome = "body", cor = "text", truncar, alinhar, sublinhado, fixo, e, children }: TextoProps) {
  return (
    <text
      style={estilo(
        {
          ...estiloDeTexto(nome, cor),
          ...(truncar && { whiteSpace: "nowrap" as const, textOverflow: "ellipsis" as const, overflow: "hidden" as const }),
          ...(alinhar && { textAlign: alinhar }),
          ...(sublinhado && { textDecoration: "underline" as const }),
          ...(fixo && { userSelect: "none" as const }),
          ...e,
        },
        `Texto(${nome})`,
      )}
    >
      {children}
    </text>
  );
}
