import { describe, expect, it } from "vitest";
import { cor } from "../../tema/tokens";
import { visualDoBotaoComentar } from "./player";

describe("botão Comentar do player", () => {
  it("sem item para comentar (ou sem arquivo) ele fica apagado, com o cursor de proibido", () => {
    const normal = visualDoBotaoComentar(false, false);
    const apagado = visualDoBotaoComentar(false, true);
    expect(apagado.texto).toBe("textDisabled");
    expect(apagado.atalho).toBe("textDisabled");
    expect(apagado.cursor).toBe("not-allowed");
    expect(apagado.texto).not.toBe(normal.texto);
    expect(apagado.atalho).not.toBe(normal.atalho);
  });

  it("apagado vence o modo comentar: não acende o âmbar", () => {
    expect(visualDoBotaoComentar(true, true)).toEqual({ texto: "textDisabled", atalho: "textDisabled", fundo: "transparent", cursor: "not-allowed" });
  });

  it("habilitado: cinza em repouso e âmbar no modo comentar", () => {
    expect(visualDoBotaoComentar(false, false).texto).toBe("textMuted");
    const ativo = visualDoBotaoComentar(true, false);
    expect(ativo.texto).toBe("warnText");
    expect(ativo.fundo).toBe(cor.warnBg);
  });
});
