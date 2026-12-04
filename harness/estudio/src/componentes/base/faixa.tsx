// Faixa no topo da janela: problema do app inteiro (sem rede, chave inválida, aprovação vencida). Problema de um item
// fica no próprio item, não aqui. Quatro tons; cada um tem fundo, texto e ícone próprios.
import type { ReactNode } from "react";
import { cor, espaco, type NomeCor } from "../../tema/tokens";
import { alturaDeControle } from "../../tema/derivados";
import { estilo, type Cor } from "../../tema/estilo";
import { Linha } from "./caixa";
import { Botao } from "./botao";
import { Icone, type NomeIcone } from "./icone";
import { Texto } from "./texto";

export type TomDaFaixa = "info" | "sucesso" | "aviso" | "perigo";

const TONS: Record<TomDaFaixa, { fundo: Cor; texto: NomeCor; forte: NomeCor; icone: NomeIcone }> = {
  info: { fundo: cor.infoBg, texto: "infoText", forte: "infoStrong", icone: "info" },
  sucesso: { fundo: cor.successBg, texto: "successText", forte: "successStrong", icone: "circle-check" },
  aviso: { fundo: cor.warnBg, texto: "warnText", forte: "warnStrong", icone: "triangle-alert" },
  perigo: { fundo: cor.dangerBg, texto: "dangerText", forte: "dangerStrong", icone: "circle-alert" },
};

export interface FaixaProps {
  tom?: TomDaFaixa;
  /** Em negrito, antes da mensagem. */
  titulo?: string;
  children?: ReactNode;
  /** Uma ação, com verbo ("Tentar de novo", "Ver o antes e o depois"). */
  acao?: { rotulo: string; onClick: () => void };
  /** Mostra o X para dispensar. */
  onFechar?: () => void;
}

export function Faixa({ tom = "info", titulo, children, acao, onFechar }: FaixaProps) {
  const t = TONS[tom];
  return (
    <Linha
      testId={`faixa-${tom}`}
      e={{
        alignItems: "center",
        gap: espaco[3],
        minHeight: alturaDeControle.md + espaco[2],
        paddingTop: espaco[2],
        paddingBottom: espaco[2],
        paddingLeft: espaco[4],
        paddingRight: espaco[3],
        backgroundColor: t.fundo,
        borderBottomWidth: 1,
        borderColor: cor.divider,
      }}
      nome={`Faixa(${tom})`}
    >
      <Icone nome={t.icone} tamanho={16} cor={t.forte} />
      <div style={estilo({ flexGrow: 1, minWidth: 0, display: "flex", flexDirection: "row", gap: espaco[2], alignItems: "center" }, "Faixa.texto")}>
        {titulo && <Texto tipo="heading" cor={t.texto} e={{ flexShrink: 0 }}>{titulo}</Texto>}
        {typeof children === "string" ? <Texto tipo="body" cor={t.texto}>{children}</Texto> : children}
      </div>
      {acao && <Botao familia="comBorda" tamanho="sm" onClick={acao.onClick}>{acao.rotulo}</Botao>}
      {onFechar && <Botao familia="semBorda" tamanho="sm" somenteIcone icone="x" rotuloAcessivel="Dispensar" onClick={onFechar} testId="faixa-fechar" />}
    </Linha>
  );
}
