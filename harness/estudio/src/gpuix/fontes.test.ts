import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tipo } from "../tema/tokens";
import { ARQUIVOS_DE_FONTE, caminhoDaFonte } from "./fontes";

describe("fontes", () => {
  it("todo TTF registrado existe em src/fontes", () => {
    for (const f of ARQUIVOS_DE_FONTE) expect(existsSync(caminhoDaFonte(f.arquivo)), f.arquivo).toBe(true);
  });

  it("cada família tem a licença OFL ao lado", () => {
    for (const licenca of ["LICENSE-saira.txt", "LICENSE-rubik.txt", "LICENSE-jetbrainsmono.txt"]) expect(existsSync(caminhoDaFonte(licenca)), licenca).toBe(true);
  });

  it("todo estilo de texto pede uma família e um peso que têm arquivo (peso sem arquivo cairia no vizinho)", () => {
    for (const [nome, t] of Object.entries(tipo)) {
      expect(ARQUIVOS_DE_FONTE.some((f) => f.familia === t.familia && f.peso === t.peso), `${nome}: ${t.familia} ${t.peso}`).toBe(true);
    }
  });

  it("os pesos pedidos são os do combinado: Saira 400-700, Rubik 400-600, JetBrains Mono 400-500", () => {
    const pesos = (familia: string) => ARQUIVOS_DE_FONTE.filter((f) => f.familia === familia).map((f) => f.peso);
    expect(pesos("Saira")).toEqual([400, 500, 600, 700]);
    expect(pesos("Rubik")).toEqual([400, 500, 600]);
    expect(pesos("JetBrains Mono")).toEqual([400, 500]);
  });
});
