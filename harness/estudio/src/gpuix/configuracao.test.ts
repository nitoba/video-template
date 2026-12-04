import { describe, expect, it } from "vitest";
import { detectaMovimentoReduzido } from "./configuracao";

describe("detectaMovimentoReduzido", () => {
  it("a variável de ambiente manda, nos dois sentidos", () => {
    expect(detectaMovimentoReduzido({ ESTUDIO_MOVIMENTO_REDUZIDO: "1" }, () => "true")).toBe(true);
    expect(detectaMovimentoReduzido({ ESTUDIO_MOVIMENTO_REDUZIDO: "0" }, () => "false")).toBe(false);
  });
  it("sem a variável, vale o gsettings do GNOME (enable-animations falso = reduzir)", () => {
    expect(detectaMovimentoReduzido({}, () => "false")).toBe(true);
    expect(detectaMovimentoReduzido({}, () => "true")).toBe(false);
  });
  it("sem variável e sem gsettings, anima", () => {
    expect(detectaMovimentoReduzido({}, () => null)).toBe(false);
  });
});
