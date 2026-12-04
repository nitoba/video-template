// Botão, seguindo o quadro de regras de interação (docs/harness/referencias/fundacoes_interacao.png).
// Quatro famílias × estados. O hover muda na hora (o GPUIX não tem transição) e é sempre mais sutil que o
// selecionado. O anel de foco (2 px, cor `focus`) só aparece pelo teclado. Carregando mantém a largura exata:
// o rótulo some (fica transparente, ocupando o mesmo espaço) e o indicador vai ao centro.
import { useState } from "react";
import { Button } from "@gpuix/react/button";
import type { EventPayload } from "@gpuix/native";
import { cor, raio, espaco, type NomeCor } from "../../tema/tokens";
import { alturaDeControle, anelDeFoco } from "../../tema/derivados";
import { estilo, type Cor, type Estilo } from "../../tema/estilo";
import { Icone, type NomeIcone } from "./icone";
import { Indicador } from "./indicador";
import { Texto } from "./texto";
import { Tooltip } from "./tooltip";

export type FamiliaDeBotao = "principal" | "comBorda" | "semBorda" | "perigo";
export type EstadoVisual = "normal" | "hover" | "pressionado" | "selecionado" | "desabilitado" | "carregando";
/** Estado que a galeria e os testes podem forçar, sem depender do mouse. `foco` é o foco por teclado. */
export type EstadoForcado = "hover" | "pressionado" | "foco";

export interface VisualDoBotao {
  fundo: Cor;
  borda: Cor;
  /** Papel de cor do rótulo, do ícone e do indicador. */
  texto: NomeCor;
}

const desabilitadoComBorda: VisualDoBotao = { fundo: cor.fill1, borda: cor.border, texto: "textDisabled" };
const carregandoComBorda = (texto: NomeCor): VisualDoBotao => ({ fundo: cor.surface, borda: cor.border, texto });

/** As cores de cada família em cada estado. Tabela única: o botão, a galeria e os testes leem daqui. */
export const VISUAIS: Record<FamiliaDeBotao, Record<EstadoVisual, VisualDoBotao>> = {
  principal: {
    normal: { fundo: cor.primary, borda: cor.primary, texto: "onPrimary" },
    hover: { fundo: cor.primaryHover, borda: cor.primaryHover, texto: "onPrimary" },
    pressionado: { fundo: cor.primaryPressed, borda: cor.primaryPressed, texto: "onPrimary" },
    // Ação, não estado: selecionado não existe na família principal e cai no normal.
    selecionado: { fundo: cor.primary, borda: cor.primary, texto: "onPrimary" },
    desabilitado: { fundo: cor.fill2, borda: cor.fill2, texto: "textDisabled" },
    carregando: { fundo: cor.primary, borda: cor.primary, texto: "onPrimary" },
  },
  comBorda: {
    normal: { fundo: "transparent", borda: cor.border, texto: "text" },
    // Peça com borda clareia só a borda no hover.
    hover: { fundo: "transparent", borda: cor.borderHover, texto: "text" },
    pressionado: { fundo: cor.tintPressed, borda: cor.borderHover, texto: "text" },
    selecionado: { fundo: cor.accentSubtle, borda: cor.accentBorder, texto: "text" },
    desabilitado: desabilitadoComBorda,
    carregando: carregandoComBorda("text"),
  },
  semBorda: {
    normal: { fundo: "transparent", borda: "transparent", texto: "textMuted" },
    // Peça sem borda ganha um véu translúcido.
    hover: { fundo: cor.tintHover, borda: "transparent", texto: "text" },
    pressionado: { fundo: cor.tintPressed, borda: "transparent", texto: "text" },
    selecionado: { fundo: cor.tintSelected, borda: "transparent", texto: "text" },
    desabilitado: { fundo: "transparent", borda: "transparent", texto: "textDisabled" },
    carregando: { fundo: "transparent", borda: "transparent", texto: "textMuted" },
  },
  perigo: {
    normal: { fundo: "transparent", borda: cor.border, texto: "dangerText" },
    hover: { fundo: "transparent", borda: cor.dangerStrong, texto: "dangerText" },
    pressionado: { fundo: cor.dangerBg, borda: cor.dangerStrong, texto: "dangerText" },
    // Ação que apaga ou descarta nunca é estado: sem selecionado.
    selecionado: { fundo: "transparent", borda: cor.border, texto: "dangerText" },
    desabilitado: desabilitadoComBorda,
    carregando: carregandoComBorda("dangerText"),
  },
};

export interface BotaoProps {
  familia?: FamiliaDeBotao;
  /** O rótulo diz o que o botão faz, com verbo: "Aprovar tratamento", nunca "OK". */
  children?: string;
  icone?: NomeIcone;
  /** Só o ícone, quadrado. Precisa de `rotuloAcessivel`. */
  somenteIcone?: boolean;
  rotuloAcessivel?: string;
  tamanho?: "md" | "sm";
  desabilitado?: boolean;
  /** Mantém o tamanho exato: o rótulo some e o indicador fica no centro. Não responde a clique. */
  carregando?: boolean;
  /** Estado ligado (comBorda e semBorda). Selecionar nunca muda o peso da fonte. */
  selecionado?: boolean;
  onClick?: (e: EventPayload) => void;
  /** Para a galeria e os testes: desenha um estado sem precisar do mouse nem do teclado. */
  forcar?: EstadoForcado;
  /** Ocupa a largura toda do pai (botão de formulário, de cartão). Padrão: o tamanho do conteúdo. */
  bloco?: boolean;
  /** Tooltip com o nome da ação (botão só de ícone sempre leva um). */
  dica?: string;
  /** Atalho mostrado na dica, em mono ("Ctrl K"). */
  atalho?: string;
  testId?: string;
}

const anel = { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento } as const;

/** O estilo do botão num estado. Exportado para a galeria e para os testes. */
export function estiloDoBotao(
  familia: FamiliaDeBotao,
  estado: EstadoVisual,
  opcoes: { tamanho?: "md" | "sm"; somenteIcone?: boolean; foco?: boolean } = {},
): Estilo {
  const v = VISUAIS[familia][estado];
  const altura = alturaDeControle[opcoes.tamanho ?? "md"];
  const inerte = estado === "desabilitado" || estado === "carregando";
  return {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
    height: altura,
    ...(opcoes.somenteIcone ? { width: altura } : { paddingLeft: espaco[3], paddingRight: espaco[3] }),
    backgroundColor: v.fundo,
    // Os rótulos herdam esta cor (Texto cor="herdar"), então o hover nativo troca fundo, borda e texto de uma vez.
    color: cor[v.texto],
    borderWidth: 1,
    borderColor: v.borda,
    borderStyle: "solid",
    borderRadius: raio.md,
    cursor: inerte ? (estado === "carregando" ? "default" : "not-allowed") : "pointer",
    ...(opcoes.foco && anel),
  };
}

export function Botao({
  familia = "comBorda",
  children,
  icone,
  somenteIcone = false,
  rotuloAcessivel,
  tamanho = "md",
  desabilitado = false,
  carregando = false,
  selecionado = false,
  onClick,
  forcar,
  bloco = false,
  dica,
  atalho,
  testId,
}: BotaoProps) {
  const base: EstadoVisual = desabilitado ? "desabilitado" : carregando ? "carregando" : selecionado ? "selecionado" : "normal";
  const inerte = base === "desabilitado" || base === "carregando";
  const forcado: EstadoVisual = !inerte && (forcar === "hover" || forcar === "pressionado") ? forcar : base;
  const visual = VISUAIS[familia][forcado];
  const opcoes = { tamanho, somenteIcone };

  const estaticos = estiloDoBotao(familia, forcado, { ...opcoes, foco: forcar === "foco" });
  // Estados nativos: só nos botões que respondem. O hover não vale quando o botão está selecionado (o selecionado
  // é mais forte que o hover) e o pressionado vale sempre.
  const nativos: Estilo = inerte || forcar
    ? {}
    : {
        hover: selecionado ? {} : { backgroundColor: VISUAIS[familia].hover.fundo, borderColor: VISUAIS[familia].hover.borda, color: cor[VISUAIS[familia].hover.texto] },
        active: { backgroundColor: VISUAIS[familia].pressionado.fundo, borderColor: VISUAIS[familia].pressionado.borda, color: cor[VISUAIS[familia].pressionado.texto] },
        focusVisible: anel,
      };
  // O rótulo herda a cor do pai e muda com o hover nativo. O ícone não herda (o GPUIX só tinge o SVG pelo próprio
  // `color`), então a cor dele segue o hover por estado de React.
  const [emHover, setEmHover] = useState(false);
  const corDoIcone = !inerte && !forcar && !selecionado && emHover ? VISUAIS[familia].hover.texto : visual.texto;
  const corDoTexto = visual.texto;
  const oculto: Estilo = carregando ? { opacity: 0 } : {};

  const botao = (
    <Button
      onClick={inerte ? undefined : onClick}
      onMouseEnter={() => setEmHover(true)}
      onMouseLeave={() => setEmHover(false)}
      disabled={desabilitado}
      focusableWhenDisabled={carregando}
      aria-label={somenteIcone ? rotuloAcessivel : undefined}
      testId={testId}
      style={estilo({ ...estaticos, ...(bloco && { flexGrow: 1 }), ...nativos }, `Botao(${familia})`)}
    >
      <div style={estilo({ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: espaco[2], ...oculto }, "Botao.conteudo")}>
        {icone && <Icone nome={icone} tamanho={tamanho === "sm" ? 14 : 16} cor={corDoIcone} />}
        {!somenteIcone && children !== undefined && (
          <Texto tipo="rotulo" cor="herdar" fixo>
            {children}
          </Texto>
        )}
      </div>
      {carregando && (
        <div style={estilo({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }, "Botao.carregando")}>
          <Indicador tamanho={16} cor={corDoTexto} />
        </div>
      )}
    </Button>
  );
  // O botão fica dentro de uma linha: num pai em coluna ele não estica (o `align-items: stretch` do flex esticaria),
  // e num pai em linha continua centrado pelo `alignItems` do pai. `bloco` é a exceção pedida.
  return (
    <div style={estilo({ display: "flex", flexDirection: "row", ...(bloco && { width: "100%" }) }, "Botao.casca")}>
      {dica ? (
        <Tooltip texto={dica} atalho={atalho}>
          {botao}
        </Tooltip>
      ) : (
        botao
      )}
    </div>
  );
}
