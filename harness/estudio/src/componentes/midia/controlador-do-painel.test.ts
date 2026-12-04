// Os estados de falha do painel do produto, sem abrir navegador: o controlador decide pelo que acha no disco e pela
// sondagem do servidor, antes de o Bun.WebView entrar. (O que depende do Chrome está em verificar-navegador.ts.)
import { createServer } from "node:net";
import { describe, expect, it } from "vitest";
import { ControladorDoPainel } from "./controlador-do-painel";

const livre = () =>
  new Promise<number>((resolve) => {
    const s = createServer().listen(0, () => {
      const porta = (s.address() as { port: number }).port;
      s.close(() => resolve(porta));
    });
  });

describe("controlador do painel do produto", () => {
  it("nasce em 'nunca aberto' com o modo captura ligado (o padrão seguro)", () => {
    const c = new ControladorDoPainel({ url: "http://localhost:4200/#/x", pintar: () => {} });
    expect(c.ler()).toMatchObject({ fase: "nunca-aberto", modoCaptura: true, url: "localhost:4200/#/x", totalDeBloqueios: 0, capturando: null });
  });

  it("sem o navegador do Remotion o estado é 'navegador ausente', e nada é baixado sozinho", async () => {
    const antes = process.env.ESTUDIO_CHROME;
    process.env.ESTUDIO_CHROME = "/nao/existe/chrome";
    try {
      const c = new ControladorDoPainel({ url: "localhost:4200", pintar: () => {} });
      const fases: string[] = [];
      c.assinar(() => fases.push(c.ler().fase));
      await c.abrir();
      expect(c.ler().fase).toBe("navegador-ausente");
      expect(fases).toEqual(["abrindo", "navegador-ausente"]);
    } finally {
      if (antes === undefined) delete process.env.ESTUDIO_CHROME;
      else process.env.ESTUDIO_CHROME = antes;
    }
  });

  it("servidor fora é 'servidor fora', e o Chrome nem sobe (a sondagem vem antes)", async () => {
    const porta = await livre();
    const c = new ControladorDoPainel({ url: `localhost:${porta}`, chrome: process.execPath, pintar: () => {} });
    await c.abrir();
    expect(c.ler().fase).toBe("servidor-fora");
    expect(c.ler().mensagem).toContain(String(porta));
    await c.fechar();
  });

  it("o modo captura se liga e desliga no estado, mesmo sem página aberta", async () => {
    const c = new ControladorDoPainel({ url: "localhost:4200", pintar: () => {} });
    await c.definirModoCaptura(false);
    expect(c.ler().modoCaptura).toBe(false);
    await c.definirModoCaptura(true);
    expect(c.ler().modoCaptura).toBe(true);
  });

  it("capturar sem página aberta não grava nada e não trava", async () => {
    const c = new ControladorDoPainel({ url: "localhost:4200", pintar: () => {} });
    expect(await c.capturarTelas(["a", "b"])).toEqual([]);
    expect(c.ler().capturando).toBeNull();
  });
});
