import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { camel, DESTINO, gerarTokens, ORIGEM } from "../../scripts/tokens";
import { cor, espaco, raio, tipo } from "./tokens";
import { GRUPOS_DE_COR } from "../galeria/grupos-de-cor";

describe("tokens gerados", () => {
  it("o arquivo em disco é exatamente o que `bun run tokens` gera (ninguém editou à mão)", () => {
    expect(readFileSync(DESTINO, "utf8")).toBe(gerarTokens());
  });

  it("todo papel de cor de tokens.json existe em tokens.ts", () => {
    const json = JSON.parse(readFileSync(ORIGEM, "utf8")) as { cor: Record<string, string> };
    for (const [nome, valor] of Object.entries(json.cor)) expect((cor as Record<string, string>)[camel(nome)]).toBe(valor);
    expect(Object.keys(cor)).toHaveLength(Object.keys(json.cor).length);
  });

  it("camelCase dos nomes do Pencil", () => {
    expect(camel("text-muted")).toBe("textMuted");
    expect(camel("fill-1")).toBe("fill1");
    expect(camel("shadow-strong")).toBe("shadowStrong");
  });

  it("espaço: a chave é o número do token e o valor são os pixels", () => {
    expect(espaco[4]).toBe(16);
    expect(espaco[12]).toBe(48);
    expect(raio.md).toBe(6);
  });

  it("os nove estilos de texto trazem a família já resolvida", () => {
    expect(Object.keys(tipo)).toEqual(["display", "title", "heading", "chat", "body", "small", "mono", "timecode", "rotulo"]);
    expect(tipo.rotulo).toEqual({ tamanho: 13, linha: 16, peso: 500, familia: "Rubik" });
    expect(tipo.display.familia).toBe("Saira");
    expect(tipo.timecode).toEqual({ tamanho: 13, linha: 16, peso: 500, familia: "JetBrains Mono" });
  });

  it("a galeria de cor mostra todos os papéis, cada um uma vez", () => {
    const mostrados = GRUPOS_DE_COR.flatMap((g) => g.papeis);
    expect([...mostrados].sort()).toEqual(Object.keys(cor).sort());
  });
});
