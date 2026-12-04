import { describe, expect, it } from "vitest";
import { cor } from "../../tema/tokens";
import { problemasDeEstilo } from "../../tema/estilo";
import { estiloDoBotao, VISUAIS, type EstadoVisual, type FamiliaDeBotao } from "./botao";

const FAMILIAS: FamiliaDeBotao[] = ["principal", "comBorda", "semBorda", "perigo"];
const ESTADOS: EstadoVisual[] = ["normal", "hover", "pressionado", "selecionado", "desabilitado", "carregando"];

describe("botão: regras de interação", () => {
  it("toda família × estado produz um estilo que o GPUIX aceita", () => {
    for (const f of FAMILIAS) {
      for (const e of ESTADOS) {
        for (const opcoes of [{}, { somenteIcone: true }, { tamanho: "sm" as const }, { foco: true }]) {
          expect(problemasDeEstilo(estiloDoBotao(f, e, opcoes)), `${f} ${e} ${JSON.stringify(opcoes)}`).toEqual([]);
        }
      }
    }
  });

  it("todo tamanho é igual em todos os estados: carregando e desabilitado não mexem na caixa", () => {
    for (const f of FAMILIAS) {
      const base = estiloDoBotao(f, "normal");
      for (const e of ESTADOS) {
        const s = estiloDoBotao(f, e);
        expect([s.height, s.paddingLeft, s.paddingRight, s.borderWidth]).toEqual([base.height, base.paddingLeft, base.paddingRight, base.borderWidth]);
      }
    }
  });

  it("peça com borda clareia só a borda no hover", () => {
    expect(VISUAIS.comBorda.hover).toEqual({ ...VISUAIS.comBorda.normal, borda: cor.borderHover });
  });

  it("peça sem borda ganha um véu translúcido no hover, e o selecionado é mais forte que o hover", () => {
    expect(VISUAIS.semBorda.hover.fundo).toBe(cor.tintHover);
    expect(VISUAIS.semBorda.selecionado.fundo).toBe(cor.tintSelected);
    // O véu cresce: hover < selecionado < pressionado.
    const alfa = (c: string) => parseInt(c.slice(7, 9), 16);
    expect(alfa(VISUAIS.semBorda.hover.fundo)).toBeLessThan(alfa(VISUAIS.semBorda.selecionado.fundo));
    expect(alfa(VISUAIS.semBorda.selecionado.fundo)).toBeLessThan(alfa(VISUAIS.semBorda.pressionado.fundo));
  });

  it("a ação principal é verde e a de perigo nunca é preenchida em repouso", () => {
    expect(VISUAIS.principal.normal.fundo).toBe(cor.primary);
    expect(VISUAIS.perigo.normal.fundo).toBe("transparent");
  });

  it("o anel de foco é de 2 px na cor focus e não ocupa espaço", () => {
    const s = estiloDoBotao("comBorda", "normal", { foco: true });
    expect([s.outlineWidth, s.outlineColor]).toEqual([2, cor.focus]);
    expect(estiloDoBotao("comBorda", "normal").outlineWidth).toBeUndefined();
  });

  it("desabilitado não parece habilitado: em toda família o texto vai para textDisabled e a cor muda em relação ao normal", () => {
    for (const f of FAMILIAS) {
      const normal = VISUAIS[f].normal;
      const apagado = VISUAIS[f].desabilitado;
      expect(apagado.texto, f).toBe("textDisabled");
      expect(apagado.texto, f).not.toBe(normal.texto);
      expect(estiloDoBotao(f, "desabilitado").color, f).toBe(cor.textDisabled);
      expect(estiloDoBotao(f, "desabilitado").cursor, f).toBe("not-allowed");
    }
  });

  it("a peça preenchida e a com borda também trocam o fundo (a família sem borda só apaga o texto, que é o que ela tem)", () => {
    expect(VISUAIS.principal.desabilitado.fundo).not.toBe(VISUAIS.principal.normal.fundo);
    expect(VISUAIS.comBorda.desabilitado.fundo).not.toBe(VISUAIS.comBorda.normal.fundo);
    expect(VISUAIS.perigo.desabilitado.fundo).not.toBe(VISUAIS.perigo.normal.fundo);
  });
});
