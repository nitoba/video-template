// Moldura das fotos da galeria: um quadro de tamanho fixo (a lateral e o feed ocupam a altura do pai) ou o cartão de
// 420 px do painel do vídeo. Só a galeria usa.
import type { ReactNode } from "react";
import { cor, espaco, raio } from "../../tema/tokens";
import { Coluna } from "../base/caixa";

/** O pai de altura definida que a lateral e a lista virtual pedem. */
export function QuadroDeExemplo({ largura, altura, children }: { largura: number; altura: number; children: ReactNode }) {
  return (
    <Coluna e={{ width: largura, height: altura, flexShrink: 0, backgroundColor: cor.ground, borderWidth: 1, borderColor: cor.divider }} nome="QuadroDeExemplo">
      {children}
    </Coluna>
  );
}

/** O painel de 420 px do vídeo, com o detalhe de um item dentro (12 px de margem, como no quadro 6.2). */
export function PainelDeExemplo({ children }: { children: ReactNode }) {
  return (
    <Coluna e={{ width: 420, flexShrink: 0, padding: espaco[3], backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg }} nome="PainelDeExemplo">
      {children}
    </Coluna>
  );
}
