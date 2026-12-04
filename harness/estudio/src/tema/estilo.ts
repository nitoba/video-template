// Camada de estilo segura para o GPUIX 0.11.
//
// O GPUIX parece CSS, mas não é. Medido em harness/experimentos/gpuix/README.md: um valor com a forma errada
// (gradiente de 3 paradas, boxShadow em string, padding "4px 8px") derruba o commit inteiro e a janela fica em
// branco; propriedades que ele não tem (transform, zIndex, letterSpacing...) são aceitas e ignoradas sem aviso.
//
// `estilo()` fecha as duas portas. O tipo `Estilo` só tem o que o GPUIX desenha, e a validação em tempo de execução
// (ligada fora de produção) lança um erro que diz qual propriedade está errada e por quê, em vez da janela em branco.
import type { StyleDesc } from "@gpuix/native/host";

/** Cor: hex de 3, 4, 6 ou 8 dígitos, ou `transparent`. Os valores vêm de `cor` em tokens.ts. */
export type Cor = `#${string}` | "transparent";
/** Pixels, ou porcentagem em texto ("100%"). */
export type Dimensao = number | `${number}%`;

export interface Sombra {
  offsetX: number;
  offsetY: number;
  blurRadius: number;
  spreadRadius: number;
  color: Cor;
  inset?: boolean;
}
export interface ParadaDeDegrade {
  color: Cor;
  /** De 0 a 1. */
  position: number;
}
/** O GPUIX só tem degradê linear de duas paradas. Três paradas se montam com dois blocos lado a lado. */
export interface Degrade {
  type: "linear-gradient";
  /** Graus como no CSS: 0 aponta para cima e cresce no sentido horário. */
  angle: number;
  stops: [ParadaDeDegrade, ParadaDeDegrade];
  colorSpace?: "srgb" | "oklab";
}

export type Cursor =
  | "default" | "auto" | "pointer" | "text" | "vertical-text" | "crosshair" | "grab" | "grabbing" | "move"
  | "all-scroll" | "col-resize" | "row-resize" | "ew-resize" | "ns-resize" | "nwse-resize" | "nesw-resize"
  | "n-resize" | "e-resize" | "s-resize" | "w-resize" | "ne-resize" | "nw-resize" | "se-resize" | "sw-resize"
  | "not-allowed" | "no-drop" | "alias" | "copy" | "context-menu";

type Alinhamento = "start" | "center" | "end" | "stretch" | "baseline";

export interface EstiloBase {
  // layout
  display?: "flex" | "grid";
  visibility?: "visible" | "hidden";
  flexDirection?: "row" | "column" | "row-reverse" | "column-reverse";
  flexWrap?: "nowrap" | "wrap" | "wrap-reverse";
  flexGrow?: number;
  flexShrink?: number;
  flexBasis?: number;
  alignItems?: Alinhamento;
  alignSelf?: Alinhamento;
  alignContent?: Alinhamento | "space-between" | "space-around" | "space-evenly";
  justifyContent?: "start" | "center" | "end" | "space-between" | "space-around" | "space-evenly";
  gap?: number;
  rowGap?: number;
  columnGap?: number;
  // tamanho
  width?: Dimensao;
  height?: Dimensao;
  minWidth?: Dimensao;
  minHeight?: Dimensao;
  maxWidth?: Dimensao;
  maxHeight?: Dimensao;
  aspectRatio?: number;
  // espaçamento
  padding?: number;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  margin?: number;
  marginTop?: number;
  marginRight?: number;
  marginBottom?: number;
  marginLeft?: number;
  // posição
  position?: "relative" | "absolute" | "fixed";
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
  // visual
  /** Só degradê de duas paradas. Não pode vir junto de `backgroundColor`: ele vence o degradê. */
  background?: Degrade;
  backgroundColor?: Cor;
  color?: Cor;
  opacity?: number;
  borderWidth?: number;
  borderTopWidth?: number;
  borderRightWidth?: number;
  borderBottomWidth?: number;
  borderLeftWidth?: number;
  /** Uma cor por elemento: o GPUIX não tem cor de borda por lado. */
  borderColor?: Cor;
  borderStyle?: "solid" | "dashed";
  borderRadius?: number;
  borderTopLeftRadius?: number;
  borderTopRightRadius?: number;
  borderBottomLeftRadius?: number;
  borderBottomRightRadius?: number;
  boxShadow?: Sombra | Sombra[];
  outlineWidth?: number;
  outlineColor?: Cor;
  outlineOffset?: number;
  // texto
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number;
  textAlign?: "left" | "center" | "right";
  lineHeight?: number;
  whiteSpace?: "normal" | "nowrap";
  textOverflow?: "ellipsis" | "ellipsis-start";
  /** Corta sem reticências. Para reticências use uma linha: `whiteSpace: "nowrap"` e `textOverflow: "ellipsis"`. */
  lineClamp?: number;
  textDecoration?: "underline" | "line-through" | "none";
  userSelect?: "text" | "none" | "auto";
  selectionColor?: Cor;
  // rolagem e ponteiro
  overflow?: "visible" | "hidden" | "scroll";
  overflowX?: "visible" | "hidden" | "scroll";
  overflowY?: "visible" | "hidden" | "scroll";
  scrollbarColor?: Cor;
  scrollbarWidth?: number;
  cursor?: Cursor;
  pointerEvents?: "auto" | "none";
}

/** Estado nativo: o GPUIX aplica na hora, sem ida ao JavaScript e sem transição. Um nível só. */
export type EstiloEstado = EstiloBase;

export interface Estilo extends EstiloBase {
  hover?: EstiloEstado;
  active?: EstiloEstado;
  /** Só aparece quando o último input foi o teclado. Precisa de elemento focável. */
  focusVisible?: EstiloEstado;
  /** `false` mantém este elemento focável com opacidade total enquanto outro tem foco de teclado. */
  keyboardFocusDim?: boolean;
}

// ---------------------------------------------------------------------------------------------------------------

type Regra =
  | { t: "numero"; min?: number; max?: number }
  | { t: "dimensao" }
  | { t: "cor" }
  | { t: "texto" }
  | { t: "enum"; v: readonly string[] }
  | { t: "sombra" }
  | { t: "degrade" };

const num = (min?: number, max?: number): Regra => ({ t: "numero", ...(min !== undefined && { min }), ...(max !== undefined && { max }) });
const nao_negativo = num(0);
const livre = num();
const enumera = (...v: string[]): Regra => ({ t: "enum", v });
const ALINHA = ["start", "center", "end", "stretch", "baseline"] as const;
const SCROLL = ["visible", "hidden", "scroll"] as const;
const CURSORES: readonly Cursor[] = [
  "default", "auto", "pointer", "text", "vertical-text", "crosshair", "grab", "grabbing", "move", "all-scroll",
  "col-resize", "row-resize", "ew-resize", "ns-resize", "nwse-resize", "nesw-resize", "n-resize", "e-resize",
  "s-resize", "w-resize", "ne-resize", "nw-resize", "se-resize", "sw-resize", "not-allowed", "no-drop", "alias",
  "copy", "context-menu",
];

/** Uma regra por propriedade. `satisfies` obriga a lista a ficar igual ao tipo `EstiloBase`. */
const REGRAS = {
  display: enumera("flex", "grid"),
  visibility: enumera("visible", "hidden"),
  flexDirection: enumera("row", "column", "row-reverse", "column-reverse"),
  flexWrap: enumera("nowrap", "wrap", "wrap-reverse"),
  flexGrow: nao_negativo,
  flexShrink: nao_negativo,
  flexBasis: nao_negativo,
  alignItems: enumera(...ALINHA),
  alignSelf: enumera(...ALINHA),
  alignContent: enumera(...ALINHA, "space-between", "space-around", "space-evenly"),
  justifyContent: enumera("start", "center", "end", "space-between", "space-around", "space-evenly"),
  gap: nao_negativo,
  rowGap: nao_negativo,
  columnGap: nao_negativo,
  width: { t: "dimensao" },
  height: { t: "dimensao" },
  minWidth: { t: "dimensao" },
  minHeight: { t: "dimensao" },
  maxWidth: { t: "dimensao" },
  maxHeight: { t: "dimensao" },
  aspectRatio: num(0),
  padding: nao_negativo,
  paddingTop: nao_negativo,
  paddingRight: nao_negativo,
  paddingBottom: nao_negativo,
  paddingLeft: nao_negativo,
  margin: livre,
  marginTop: livre,
  marginRight: livre,
  marginBottom: livre,
  marginLeft: livre,
  position: enumera("relative", "absolute", "fixed"),
  top: livre,
  right: livre,
  bottom: livre,
  left: livre,
  background: { t: "degrade" },
  backgroundColor: { t: "cor" },
  color: { t: "cor" },
  opacity: num(0, 1),
  borderWidth: nao_negativo,
  borderTopWidth: nao_negativo,
  borderRightWidth: nao_negativo,
  borderBottomWidth: nao_negativo,
  borderLeftWidth: nao_negativo,
  borderColor: { t: "cor" },
  borderStyle: enumera("solid", "dashed"),
  borderRadius: nao_negativo,
  borderTopLeftRadius: nao_negativo,
  borderTopRightRadius: nao_negativo,
  borderBottomLeftRadius: nao_negativo,
  borderBottomRightRadius: nao_negativo,
  boxShadow: { t: "sombra" },
  outlineWidth: nao_negativo,
  outlineColor: { t: "cor" },
  outlineOffset: livre,
  fontSize: num(1),
  fontFamily: { t: "texto" },
  fontWeight: num(100, 900),
  textAlign: enumera("left", "center", "right"),
  lineHeight: num(1),
  whiteSpace: enumera("normal", "nowrap"),
  textOverflow: enumera("ellipsis", "ellipsis-start"),
  lineClamp: num(1),
  textDecoration: enumera("underline", "line-through", "none"),
  userSelect: enumera("text", "none", "auto"),
  selectionColor: { t: "cor" },
  overflow: enumera(...SCROLL),
  overflowX: enumera(...SCROLL),
  overflowY: enumera(...SCROLL),
  scrollbarColor: { t: "cor" },
  scrollbarWidth: nao_negativo,
  cursor: { t: "enum", v: CURSORES },
  pointerEvents: enumera("auto", "none"),
} as const satisfies Record<keyof EstiloBase, Regra>;

/** O que o GPUIX 0.11 aceita sem erro e ignora (ou rejeita), com o que fazer no lugar. Medido no spike. */
export const NAO_SUPORTADO: Readonly<Record<string, string>> = {
  transform: "o GPUIX não tem rotação, escala nem translação; anime tamanho, posição, opacidade ou raio com `motion`",
  rotate: "o GPUIX não tem rotação; para o indicador de progresso regenere o caminho do SVG a cada quadro (Indicador)",
  scale: "o GPUIX não tem escala",
  translate: "o GPUIX não tem translação; use position/top/left",
  zIndex: "o GPUIX não tem camadas por z-index: vale a ordem da árvore; sobreposição só por Select, Tooltip, Dialogo e <anchored>",
  mixBlendMode: "o GPUIX não tem modos de mistura",
  clipPath: "o GPUIX não tem clip-path",
  backdropFilter: "o GPUIX não tem vidro nem desfoque; use uma superfície sólida ou com alfa fixo",
  filter: "o GPUIX não tem filtros nem desfoque",
  letterSpacing: "o GPUIX ignora espaçamento entre letras",
  fontStyle: "o GPUIX não tem itálico (um TTF estático por peso)",
  textTransform: "o GPUIX ignora caixa alta por estilo; escreva o texto já em maiúsculas (ou, melhor, não use caixa alta: o peso e a cor fazem esse papel)",
  textShadow: "o GPUIX não tem sombra de texto",
  transition: "o GPUIX não tem transição no hover: o hover muda na hora; para o que anima use `motion`",
  animation: "o GPUIX não tem keyframes; use `motion` (largura, altura, posição, opacidade, raio)",
  borderTopColor: "o GPUIX só tem uma cor de borda por elemento; para um destaque de uma cor num lado use um div fino à parte",
  borderRightColor: "o GPUIX só tem uma cor de borda por elemento; use um div fino à parte",
  borderBottomColor: "o GPUIX só tem uma cor de borda por elemento; use um div fino à parte",
  borderLeftColor: "o GPUIX só tem uma cor de borda por elemento; use um div fino à parte",
  border: "o GPUIX não tem o atalho `border`; use borderWidth, borderColor e borderStyle",
  borderTop: "o GPUIX não tem atalhos de borda; use borderTopWidth e borderColor",
  boxSizing: "o GPUIX não tem box-sizing",
  float: "o GPUIX não tem float; use flex",
  lineBreak: "o GPUIX não tem line-break",
  wordBreak: "o GPUIX não tem word-break",
  fontVariant: "o GPUIX não tem font-variant",
  textIndent: "o GPUIX não tem text-indent",
  overflowWrap: "o GPUIX não tem overflow-wrap",
};

export interface Problema {
  propriedade: string;
  motivo: string;
}

/** Erro lançado por `estilo()` fora de produção. A mensagem nomeia cada propriedade ruim. */
export class ErroDeEstilo extends Error {
  readonly problemas: readonly Problema[];
  constructor(problemas: readonly Problema[], onde?: string) {
    const lista = problemas.map((p) => `"${p.propriedade}": ${p.motivo}`).join("; ");
    super(`Estilo inválido para o GPUIX 0.11${onde ? ` (${onde})` : ""}: ${lista}. Uma janela com estilo assim ficaria em branco.`);
    this.name = "ErroDeEstilo";
    this.problemas = problemas;
  }
}

const COR = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const PORCENTAGEM = /^\d+(?:\.\d+)?%$/;
const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const mostra = (v: unknown) => (typeof v === "string" ? JSON.stringify(v) : Array.isArray(v) ? "uma lista" : typeof v === "object" && v !== null ? "um objeto" : String(v));

function validaCor(v: unknown, nome: string, p: Problema[]) {
  if (v === "transparent") return;
  if (typeof v !== "string" || !COR.test(v)) p.push({ propriedade: nome, motivo: `${mostra(v)} não é uma cor hex (#rgb, #rrggbb, #rrggbbaa) nem "transparent"; use um valor de \`cor\` em tokens.ts` });
}

function validaSombra(v: unknown, nome: string, p: Problema[]) {
  if (!ehObjeto(v)) {
    p.push({ propriedade: nome, motivo: `${mostra(v)}: boxShadow é um objeto { offsetX, offsetY, blurRadius, spreadRadius, color } ou uma lista deles; string CSS derruba a janela` });
    return;
  }
  for (const k of ["offsetX", "offsetY", "blurRadius", "spreadRadius"]) {
    if (typeof v[k] !== "number" || !Number.isFinite(v[k])) p.push({ propriedade: `${nome}.${k}`, motivo: "precisa ser um número" });
  }
  validaCor(v.color, `${nome}.color`, p);
  if (v.inset !== undefined && typeof v.inset !== "boolean") p.push({ propriedade: `${nome}.inset`, motivo: "precisa ser booleano" });
  for (const k of Object.keys(v)) if (!["offsetX", "offsetY", "blurRadius", "spreadRadius", "color", "inset"].includes(k)) p.push({ propriedade: `${nome}.${k}`, motivo: "campo desconhecido de boxShadow" });
}

function validaDegrade(v: unknown, nome: string, p: Problema[]) {
  if (!ehObjeto(v) || v.type !== "linear-gradient") {
    p.push({ propriedade: nome, motivo: `${mostra(v)}: background só aceita { type: "linear-gradient", angle, stops: [a, b] }; string CSS, radial e cônico não existem (ou derrubam a janela)` });
    return;
  }
  if (typeof v.angle !== "number" || !Number.isFinite(v.angle)) p.push({ propriedade: `${nome}.angle`, motivo: "precisa ser um número em graus" });
  if (!Array.isArray(v.stops) || v.stops.length !== 2) {
    p.push({ propriedade: `${nome}.stops`, motivo: `o GPUIX só tem degradê de 2 paradas (veio ${Array.isArray(v.stops) ? v.stops.length : "nenhuma lista"}); 3 paradas derrubam a janela: monte com dois blocos lado a lado` });
  } else {
    v.stops.forEach((s: unknown, i: number) => {
      if (!ehObjeto(s)) return p.push({ propriedade: `${nome}.stops[${i}]`, motivo: "precisa ser { color, position }" });
      validaCor(s.color, `${nome}.stops[${i}].color`, p);
      if (typeof s.position !== "number" || s.position < 0 || s.position > 1) p.push({ propriedade: `${nome}.stops[${i}].position`, motivo: "precisa ser um número de 0 a 1" });
    });
  }
  if (v.colorSpace !== undefined && v.colorSpace !== "srgb" && v.colorSpace !== "oklab") p.push({ propriedade: `${nome}.colorSpace`, motivo: 'só "srgb" ou "oklab"' });
}

function validaValor(chave: string, valor: unknown, regra: Regra, p: Problema[]) {
  switch (regra.t) {
    case "numero":
      if (typeof valor !== "number" || !Number.isFinite(valor)) {
        p.push({ propriedade: chave, motivo: `${mostra(valor)} não é um número; o GPUIX só aceita pixels em número (sem atalhos como "4px 8px", que derrubam a janela)` });
      } else if (regra.min !== undefined && valor < regra.min) p.push({ propriedade: chave, motivo: `${valor} é menor que o mínimo ${regra.min}` });
      else if (regra.max !== undefined && valor > regra.max) p.push({ propriedade: chave, motivo: `${valor} é maior que o máximo ${regra.max}` });
      return;
    case "dimensao":
      if (typeof valor === "number" ? !Number.isFinite(valor) || valor < 0 : typeof valor !== "string" || !PORCENTAGEM.test(valor)) {
        p.push({ propriedade: chave, motivo: `${mostra(valor)} não é pixels em número nem uma porcentagem como "100%"` });
      }
      return;
    case "cor":
      return validaCor(valor, chave, p);
    case "texto":
      if (typeof valor !== "string" || valor === "") p.push({ propriedade: chave, motivo: `${mostra(valor)} precisa ser um texto não vazio` });
      return;
    case "enum":
      if (typeof valor !== "string" || !regra.v.includes(valor)) p.push({ propriedade: chave, motivo: `${mostra(valor)} não vale; use ${regra.v.map((x) => `"${x}"`).join(", ")}` });
      return;
    case "sombra":
      if (Array.isArray(valor)) valor.forEach((s, i) => validaSombra(s, `${chave}[${i}]`, p));
      else validaSombra(valor, chave, p);
      return;
    case "degrade":
      return validaDegrade(valor, chave, p);
  }
}

const ESTADOS = ["hover", "active", "focusVisible"] as const;

function coleta(e: unknown, p: Problema[], prefixo: string, dentroDeEstado: boolean, lista: boolean) {
  if (!ehObjeto(e)) {
    p.push({ propriedade: prefixo || "estilo", motivo: `${mostra(e)} precisa ser um objeto de estilo` });
    return;
  }
  for (const [chave, valor] of Object.entries(e)) {
    if (valor === undefined) continue;
    const nome = prefixo + chave;
    if ((ESTADOS as readonly string[]).includes(chave)) {
      if (dentroDeEstado) p.push({ propriedade: nome, motivo: "o GPUIX só aceita um nível de hover/active/focusVisible; não aninhe estados" });
      else if (lista && chave !== "focusVisible") p.push({ propriedade: nome, motivo: "o <virtual-list> rejeita hover e active; ponha o estado num div que embrulha a linha" });
      else coleta(valor, p, `${nome}.`, true, lista);
      continue;
    }
    if (chave === "keyboardFocusDim") {
      if (dentroDeEstado) p.push({ propriedade: nome, motivo: "só vale no nível do elemento, não dentro de um estado" });
      else if (typeof valor !== "boolean") p.push({ propriedade: nome, motivo: "precisa ser booleano" });
      continue;
    }
    const regra = (REGRAS as Record<string, Regra>)[chave];
    if (regra === undefined) {
      p.push({ propriedade: nome, motivo: NAO_SUPORTADO[chave] ?? "o GPUIX 0.11 não conhece essa propriedade (aceitaria e ignoraria sem avisar)" });
      continue;
    }
    validaValor(nome, valor, regra, p);
  }
  if (e.background !== undefined && e.backgroundColor !== undefined) {
    p.push({ propriedade: `${prefixo}background`, motivo: "o degradê só aparece se o elemento não tiver backgroundColor: o backgroundColor vence" });
  }
}

/** Lista os problemas de um estilo, sem lançar. É o que os testes e `estilo()` usam. */
export function problemasDeEstilo(e: unknown, opcoes: { lista?: boolean } = {}): Problema[] {
  const p: Problema[] = [];
  coleta(e, p, "", false, opcoes.lista === true);
  return p;
}

const emProducao = () => typeof process !== "undefined" && process.env.NODE_ENV === "production";
const jaValidados = new WeakSet<object>();

function confere(e: object, onde: string | undefined, lista: boolean) {
  if (emProducao() || jaValidados.has(e)) return;
  const p = problemasDeEstilo(e, { lista });
  if (p.length > 0) throw new ErroDeEstilo(p, onde);
  jaValidados.add(e);
}

/**
 * Valida um estilo e o devolve no formato do GPUIX. Fora de produção lança `ErroDeEstilo` nomeando cada propriedade
 * ruim. `onde` entra na mensagem (o nome do componente). Todo `style` do Estúdio passa por aqui.
 */
export function estilo(e: Estilo, onde?: string): StyleDesc {
  confere(e, onde, false);
  return e as StyleDesc;
}

/** Como `estilo()`, para o `style` de um `<virtual-list>`, que rejeita hover e active. */
export function estiloLista(e: Omit<Estilo, "hover" | "active">, onde?: string): Omit<StyleDesc, "hover" | "active"> {
  confere(e, onde, true);
  return e as Omit<StyleDesc, "hover" | "active">;
}
