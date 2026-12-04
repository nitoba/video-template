// O desenho das páginas da galeria de chat: o mesmo dos quadros de docs/harness/referencias/ (título e texto à
// esquerda, a coluna de 640 px com os estados à direita, cada um com a legenda em mono).
import type { ReactNode } from "react";
import { espaco } from "../../tema/tokens";
import { Coluna, Linha, Texto } from "../base";

export const LARGURA_DA_COLUNA = 640;

/** Uma legenda em mono acima do estado, como "sua mensagem · hover". */
export function Estado({ legenda, children }: { legenda: string; children: ReactNode }) {
  return (
    <Coluna e={{ gap: espaco[2], width: LARGURA_DA_COLUNA }} nome="Estado">
      <Texto tipo="mono" cor="textPlaceholder">{legenda}</Texto>
      {children}
    </Coluna>
  );
}

export function QuadroDeChat({ titulo, descricao, children }: { titulo: string; descricao: string; children: ReactNode }) {
  return (
    <Linha e={{ gap: 16, paddingLeft: 64, paddingTop: 64, paddingBottom: 64, alignItems: "start" }} nome="QuadroDeChat">
      <Coluna e={{ gap: espaco[4], width: 340, flexShrink: 0, marginTop: 6 }}>
        <Texto tipo="display">{titulo}</Texto>
        <Texto tipo="body" cor="textMuted" e={{ fontSize: 13, lineHeight: 22, maxWidth: 300 }}>{descricao}</Texto>
      </Coluna>
      <Coluna e={{ gap: 28, width: LARGURA_DA_COLUNA, flexShrink: 0 }}>{children}</Coluna>
    </Linha>
  );
}
