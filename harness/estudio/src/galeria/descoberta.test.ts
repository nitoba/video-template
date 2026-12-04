import { describe, expect, it } from "vitest";
import { descobrirSecoes, ordenaSecoes, validaSecao, type SecaoDescoberta } from "./descoberta";

const s = (id: string, extra: Partial<SecaoDescoberta> = {}): SecaoDescoberta => ({ id, titulo: id, arquivo: `${id}.tsx`, Conteudo: () => null, ...extra });

describe("galeria: descoberta de seções", () => {
  it("ordena por `ordem` e desempata pelo nome do arquivo", () => {
    const lista = ordenaSecoes([s("c", { arquivo: "30-c.tsx" }), s("a", { ordem: 5 }), s("b", { arquivo: "20-b.tsx" })]);
    expect(lista.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });

  it("o erro de uma seção malfeita nomeia o arquivo", () => {
    expect(() => validaSecao(undefined, "99-x.tsx")).toThrow(/99-x\.tsx/);
    expect(() => validaSecao({ id: "Botao Novo", titulo: "x", Conteudo: () => null }, "99-x.tsx")).toThrow(/kebab-case/);
    expect(() => validaSecao({ id: "ok", titulo: "", Conteudo: () => null }, "99-x.tsx")).toThrow(/titulo/);
    expect(() => validaSecao({ id: "ok", titulo: "Ok" }, "99-x.tsx")).toThrow(/Conteudo/);
  });

  it("acha as seções de src/galeria/secoes/*.tsx, com ids únicos, e cobre as fundações e as primitivas", async () => {
    const secoes = await descobrirSecoes();
    const ids = secoes.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ["cor", "tipografia", "espaco-raio-sombra", "texto", "icone", "botao", "campos", "select", "interruptor", "segmentado", "dialogo", "menu", "tooltip", "faixa", "tag-chip", "indicador", "estado-vazio", "broto"]) {
      expect(ids, id).toContain(id);
    }
    // Fundações primeiro, depois as primitivas.
    expect(ids.indexOf("cor")).toBeLessThan(ids.indexOf("botao"));
  });
});
