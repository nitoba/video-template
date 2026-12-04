import { describe, expect, it } from "vitest";
import { svgDoIcone } from "./icone";

describe("Icone", () => {
  it("o SVG sai com o traço em #000 (o GPUIX tinge por color) e a espessura pedida", () => {
    const svg = svgDoIcone("check", 1.5);
    expect(svg).not.toContain("currentColor");
    expect(svg).toContain('stroke="#000"');
    expect(svg).toContain('stroke-width="1.5"');
    expect(svg).toContain("<path");
  });
  it("o erro de um ícone que não existe diz o nome", () => {
    expect(() => svgDoIcone("nao-existe-mesmo")).toThrow(/"nao-existe-mesmo"/);
  });
});
