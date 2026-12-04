import { describe, expect, it } from "vitest";
import { anguloDoQuadro, caminhoDoArco, svgDoArco } from "./indicador";

describe("arco do indicador", () => {
  it("0 grau é o topo do círculo e o arco vai no sentido horário", () => {
    // Raio 9 em torno de (12, 12): o topo é (12, 3); 90 graus é a direita (21, 12).
    expect(caminhoDoArco(0, 90)).toBe("M 12 3 A 9 9 0 0 1 21 12");
  });
  it("passou de meia volta, liga a flag de arco grande", () => {
    expect(caminhoDoArco(0, 270)).toContain("A 9 9 0 1 1");
    expect(caminhoDoArco(0, 180)).toContain("A 9 9 0 0 1");
  });
  it("a volta inteira não degenera (início e fim iguais somem no SVG)", () => {
    expect(caminhoDoArco(0, 360)).not.toBe(caminhoDoArco(0, 0));
    expect(caminhoDoArco(0, 360)).toContain("A 9 9 0 1 1");
  });
  it("o SVG usa o traço em #000 (o GPUIX tinge por color) e o caminho do quadro", () => {
    const svg = svgDoArco(30, 270, 2);
    expect(svg).toContain('stroke="#000"');
    expect(svg).toContain(caminhoDoArco(30, 270));
  });
  it("o ângulo anda em passos de 15 graus e dá a volta", () => {
    const passos = new Set(Array.from({ length: 200 }, (_, q) => anguloDoQuadro(q)));
    expect(passos.size).toBe(24);
    for (const a of passos) expect(a % 15).toBe(0);
    expect(anguloDoQuadro(0)).toBe(0);
  });
});
