import { describe, expect, it } from "vitest";
import { cor, sombra } from "./tokens";
import { ErroDeEstilo, estilo, estiloLista, NAO_SUPORTADO, problemasDeEstilo } from "./estilo";

// Os casos "rejeitado" vêm do spike (harness/experimentos/gpuix/README.md): cada um derrubava a janela ou era ignorado.
const ruim = (e: Record<string, unknown>) => problemasDeEstilo(e).map((p) => p.propriedade);

describe("estilo: o que o GPUIX aceita", () => {
  it("aceita um estilo completo feito só de tokens", () => {
    const e = estilo({
      display: "flex",
      flexDirection: "column",
      gap: 8,
      padding: 16,
      width: "100%",
      backgroundColor: cor.surface,
      borderWidth: 1,
      borderColor: cor.border,
      borderRadius: 6,
      boxShadow: sombra.shadow,
      color: cor.text,
      fontSize: 14,
      fontWeight: 500,
      cursor: "pointer",
      hover: { backgroundColor: cor.tintHover },
      active: { backgroundColor: cor.tintPressed },
      focusVisible: { outlineWidth: 2, outlineColor: cor.focus, outlineOffset: 2 },
      keyboardFocusDim: false,
    });
    expect(e.gap).toBe(8);
  });

  it("aceita degradê de 2 paradas e lista de sombras", () => {
    expect(
      problemasDeEstilo({
        background: { type: "linear-gradient", angle: 90, stops: [{ color: cor.primary, position: 0 }, { color: cor.ground, position: 1 }] },
        boxShadow: [sombra.shadow, { offsetX: 0, offsetY: 0, blurRadius: 0, spreadRadius: 1, color: cor.border, inset: true }],
      }),
    ).toEqual([]);
  });

  it("devolve o mesmo objeto, sem copiar", () => {
    const e = { padding: 4 } as const;
    expect(estilo(e)).toBe(e);
  });
});

describe("estilo: o que derrubava a janela em branco", () => {
  it("rejeita padding em texto CSS", () => {
    expect(ruim({ padding: "4px 8px" })).toEqual(["padding"]);
  });
  it("rejeita degradê de 3 paradas", () => {
    const stops = [{ color: "#f00", position: 0 }, { color: "#0f0", position: 0.5 }, { color: "#00f", position: 1 }];
    expect(ruim({ background: { type: "linear-gradient", angle: 90, stops } })).toEqual(["background.stops"]);
  });
  it("rejeita degradê radial e degradê em string CSS", () => {
    expect(ruim({ background: { type: "radial-gradient", stops: [] } })).toEqual(["background"]);
    expect(ruim({ background: "linear-gradient(90deg,#f00,#00f)" })).toEqual(["background"]);
  });
  it("rejeita boxShadow em string CSS", () => {
    expect(ruim({ boxShadow: "0 4px 12px #000" })).toEqual(["boxShadow"]);
  });
  it("rejeita cor que não é hex (o GPUIX ignoraria e a cor sumiria)", () => {
    expect(ruim({ backgroundColor: "nao-e-cor" })).toEqual(["backgroundColor"]);
    expect(ruim({ color: "red" })).toEqual(["color"]);
  });
  it("rejeita degradê junto de backgroundColor (o backgroundColor vence)", () => {
    const stops = [{ color: "#f00", position: 0 }, { color: "#00f", position: 1 }];
    expect(ruim({ backgroundColor: "#111", background: { type: "linear-gradient", angle: 0, stops } })).toEqual(["background"]);
  });
  it("rejeita estado dentro de estado", () => {
    expect(ruim({ hover: { active: { opacity: 0.5 } } })).toEqual(["hover.active"]);
  });
  it("rejeita hover e active no estilo do virtual-list, mas deixa o resto", () => {
    expect(problemasDeEstilo({ hover: { opacity: 1 }, padding: 4 }, { lista: true }).map((p) => p.propriedade)).toEqual(["hover"]);
    expect(() => estiloLista({ hover: { opacity: 1 } } as never, "Lista")).toThrow(/hover/);
  });
});

describe("estilo: o que o GPUIX ignora sem avisar", () => {
  const ignoradas = ["transform", "zIndex", "letterSpacing", "fontStyle", "textTransform", "textShadow", "backdropFilter", "filter", "mixBlendMode", "clipPath", "transition", "borderTopColor"];
  it.each(ignoradas)("rejeita %s e diz o que fazer no lugar", (nome) => {
    const [p] = problemasDeEstilo({ [nome]: "x" });
    expect(p?.propriedade).toBe(nome);
    expect(p?.motivo).toBe(NAO_SUPORTADO[nome]);
  });
  it("rejeita propriedade desconhecida", () => {
    expect(problemasDeEstilo({ colour: "#fff" })[0]?.motivo).toMatch(/não conhece/);
  });
});

describe("estilo: valores", () => {
  it("confere enums, números e dimensões", () => {
    expect(ruim({ display: "block" })).toEqual(["display"]);
    expect(ruim({ gap: -1 })).toEqual(["gap"]);
    expect(ruim({ opacity: 2 })).toEqual(["opacity"]);
    expect(ruim({ width: "calc(100% - 8px)" })).toEqual(["width"]);
    expect(ruim({ width: "50%", height: 10 })).toEqual([]);
    expect(ruim({ cursor: "hand" })).toEqual(["cursor"]);
    expect(ruim({ fontSize: Number.NaN })).toEqual(["fontSize"]);
  });
  it("lista todas as propriedades ruins de uma vez", () => {
    expect(ruim({ padding: "1px", zIndex: 1, color: "azul" }).sort()).toEqual(["color", "padding", "zIndex"]);
  });
});

describe("estilo: o erro", () => {
  it("nomeia a propriedade e o componente", () => {
    const e = { letterSpacing: 2 } as never;
    expect(() => estilo(e, "Botao")).toThrow(ErroDeEstilo);
    expect(() => estilo(e, "Botao")).toThrow(/Botao.*"letterSpacing".*espaçamento entre letras/);
  });
  it("não valida em produção", () => {
    const antes = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      expect(() => estilo({ letterSpacing: 2 } as never)).not.toThrow();
    } finally {
      process.env.NODE_ENV = antes;
    }
  });
});
