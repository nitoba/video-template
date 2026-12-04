// O botão dos cartões de ação (parada): as mesmas famílias, estados e medidas do Botao da base, com o rótulo em 14
// (o quadro parada.png usa 14/500; o rótulo de controle da base é 13/500). Local do chat porque a base não tem essa
// variante. Estados nativos: hover, pressionado e foco por teclado; carregando mantém a largura.
import { Button } from "@gpuix/react/button";
import type { EventPayload } from "@gpuix/native";
import { espaco } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { cor } from "../../tema/tokens";
import { estilo, type Estilo } from "../../tema/estilo";
import { Icone, Indicador, Texto, VISUAIS, estiloDoBotao, type FamiliaDeBotao } from "../base";

export interface BotaoDeAcaoProps {
  familia?: FamiliaDeBotao;
  children: string;
  icone?: string;
  desabilitado?: boolean;
  carregando?: boolean;
  onClick?: (e: EventPayload) => void;
  testId?: string;
}

const anel = { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento } as const;

export function BotaoDeAcao({ familia = "comBorda", children, icone, desabilitado = false, carregando = false, onClick, testId }: BotaoDeAcaoProps) {
  const estado = desabilitado ? "desabilitado" : carregando ? "carregando" : "normal";
  const inerte = estado !== "normal";
  const v = VISUAIS[familia][estado];
  const nativos: Estilo = inerte
    ? {}
    : {
        hover: { backgroundColor: VISUAIS[familia].hover.fundo, borderColor: VISUAIS[familia].hover.borda, color: cor[VISUAIS[familia].hover.texto] },
        active: { backgroundColor: VISUAIS[familia].pressionado.fundo, borderColor: VISUAIS[familia].pressionado.borda, color: cor[VISUAIS[familia].pressionado.texto] },
        focusVisible: anel,
      };
  return (
    <div style={estilo({ display: "flex", flexDirection: "row" }, "BotaoDeAcao.casca")}>
      <Button
        onClick={inerte ? undefined : onClick}
        disabled={desabilitado}
        focusableWhenDisabled={carregando}
        testId={testId}
        style={estilo({ ...estiloDoBotao(familia, estado), ...nativos }, `BotaoDeAcao(${familia})`)}
      >
        <div style={estilo({ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: espaco[2], ...(carregando && { opacity: 0 }) }, "BotaoDeAcao.conteudo")}>
          {icone && <Icone nome={icone} tamanho={16} cor={v.texto} />}
          <Texto tipo="body" cor="herdar" fixo e={{ fontWeight: 500 }}>{children}</Texto>
        </div>
        {carregando && (
          <div style={estilo({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }, "BotaoDeAcao.carregando")}>
            <Indicador tamanho={16} cor={v.texto} />
          </div>
        )}
      </Button>
    </div>
  );
}
