import { describe, expect, it } from "vitest";
import { andarNosQuadros, formatarQuadro, formatarTempo, fracaoDoQuadro, pontoNaImagem, quadroDoPonto, quadroDoTempo, tempoDoQuadro } from "./tempo";

describe("tempo do player", () => {
  it("formata como o desenho: 00:04,20 / 00:18,67 e q126", () => {
    expect(formatarTempo(4.2)).toBe("00:04,20");
    expect(formatarTempo(560 / 30)).toBe("00:18,67");
    expect(formatarTempo(0)).toBe("00:00,00");
    expect(formatarTempo(75.5)).toBe("01:15,50");
    expect(formatarQuadro(126)).toBe("q126");
  });

  it("sem render mostra o molde --:--,--", () => {
    expect(formatarTempo(null)).toBe("--:--,--");
    expect(formatarTempo(Number.NaN)).toBe("--:--,--");
  });

  it("quadro e tempo se desfazem em 30 fps: o quadro 126 começa em 4,2 s", () => {
    expect(tempoDoQuadro(126, 30)).toBe(4.2);
    expect(quadroDoTempo(4.2, 30, 560)).toBe(126);
    expect(quadroDoTempo(4.19, 30, 560)).toBe(125);
    expect(quadroDoTempo(99, 30, 560)).toBe(559);
    expect(quadroDoTempo(-1, 30, 560)).toBe(0);
  });

  it("a posição na linha vai de 0 a 1 e o clique cai no quadro certo", () => {
    expect(fracaoDoQuadro(0, 560)).toBe(0);
    expect(fracaoDoQuadro(280, 560)).toBe(0.5);
    expect(fracaoDoQuadro(900, 560)).toBe(1);
    expect(quadroDoPonto(112, 12, 200, 560)).toBe(280);
    expect(quadroDoPonto(5, 12, 200, 560)).toBe(0);
    expect(quadroDoPonto(999, 12, 200, 560)).toBe(559);
    expect(quadroDoPonto(10, 0, 0, 560)).toBe(0);
  });

  it("andar não passa dos extremos", () => {
    expect(andarNosQuadros(0, -1, 560)).toBe(0);
    expect(andarNosQuadros(559, 1, 560)).toBe(559);
    expect(andarNosQuadros(100, 30, 560)).toBe(130);
  });

  it("o ponto do comentário é relativo à imagem e fora dela não vale", () => {
    const caixa = { x: 100, y: 50, w: 400, h: 200 };
    expect(pontoNaImagem(300, 150, caixa)).toEqual({ x: 0.5, y: 0.5 });
    expect(pontoNaImagem(99, 150, caixa)).toBeNull();
    expect(pontoNaImagem(300, 251, caixa)).toBeNull();
    expect(pontoNaImagem(1, 1, { x: 0, y: 0, w: 0, h: 0 })).toBeNull();
  });
});
