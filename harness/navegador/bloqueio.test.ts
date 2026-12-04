import { describe, expect, it } from "vitest";
import { CAMINHOS_DE_AUTENTICACAO, caminhoDaUrl, criarBloqueio, decidir, ehEscrita, escritaLiberada, horaDoRelogio, normalizarUrl, registrar, textoDoBloqueio, urlParaMostrar } from "./bloqueio";
import { criarFilaCdp } from "./fila-cdp";

describe("modo captura", () => {
  it("bloqueia toda escrita e deixa a leitura passar", () => {
    for (const m of ["POST", "PUT", "PATCH", "DELETE", "post", "PURGE"]) expect(decidir(m, true)).toBe("bloquear");
    for (const m of ["GET", "HEAD", "OPTIONS", "get"]) expect(decidir(m, true)).toBe("continuar");
  });

  it("com o modo captura desligado nada é bloqueado", () => {
    expect(decidir("POST", false)).toBe("continuar");
    expect(decidir("DELETE", false)).toBe("continuar");
  });

  it("ehEscrita não tem exceção por caixa", () => {
    expect(ehEscrita("Get")).toBe(false);
    expect(ehEscrita("Post")).toBe(true);
  });

  it("a liberação do login só deixa passar POST de autenticação no servidor do produto", () => {
    const l = { host: "localhost", caminhos: CAMINHOS_DE_AUTENTICACAO };
    expect(decidir("POST", true, "http://localhost:3000/auth/login", l)).toBe("continuar");
    expect(decidir("POST", true, "http://localhost:3000/auth/device/bootstrap", l)).toBe("continuar");
    expect(decidir("POST", true, "http://localhost:3000/api/auth/login", l)).toBe("continuar");
    // fora de /auth/, outro método, outro servidor, caminho disfarçado e URL ilegível continuam bloqueados
    expect(decidir("POST", true, "http://localhost:3000/atendimentos/1/dispensar", l)).toBe("bloquear");
    expect(decidir("POST", true, "http://localhost:3000/authx/login", l)).toBe("bloquear");
    expect(decidir("POST", true, "http://localhost:3000/auth/../atendimentos", l)).toBe("bloquear");
    expect(decidir("DELETE", true, "http://localhost:3000/auth/session", l)).toBe("bloquear");
    expect(decidir("POST", true, "http://outro.com/auth/login", l)).toBe("bloquear");
    expect(decidir("POST", true, "não é url", l)).toBe("bloquear");
    // sem liberação (ou depois de restaurada) nada passa
    expect(decidir("POST", true, "http://localhost:3000/auth/login", null)).toBe("bloquear");
    expect(decidir("POST", true, "http://localhost:3000/auth/login")).toBe("bloquear");
    expect(escritaLiberada("GET", "http://localhost:3000/auth/login", l)).toBe(false);
  });

  it("a linha do painel mostra método e caminho, sem o servidor", () => {
    const b = criarBloqueio("post", "http://localhost:4200/api/atendimentos/63157/dispensar?x=1", new Date(2026, 10, 26, 14, 43));
    expect(b).toEqual({ metodo: "POST", caminho: "/api/atendimentos/63157/dispensar?x=1", hora: "14h43" });
    expect(textoDoBloqueio(b)).toBe("Bloqueado: POST /api/atendimentos/63157/dispensar?x=1");
    expect(horaDoRelogio(new Date(2026, 0, 1, 9, 5))).toBe("09h05");
    expect(caminhoDaUrl("não é url")).toBe("não é url");
  });

  it("o registro guarda só os últimos", () => {
    let lista = [] as ReturnType<typeof registrar>;
    for (let i = 0; i < 5; i++) lista = registrar(lista, { metodo: "POST", caminho: `/${i}`, hora: "14h43" }, 3);
    expect(lista.map((b) => b.caminho)).toEqual(["/2", "/3", "/4"]);
  });

  it("o endereço aceita sem esquema", () => {
    expect(normalizarUrl("localhost:4200/#/x")).toBe("http://localhost:4200/#/x");
    expect(normalizarUrl(" https://a.com ")).toBe("https://a.com");
    expect(urlParaMostrar("http://localhost:4200/#/x")).toBe("localhost:4200/#/x");
  });
});

describe("fila serial de CDP", () => {
  it("nunca deixa duas chamadas em voo e mantém a ordem", async () => {
    let emVoo = 0;
    let maior = 0;
    const ordem: string[] = [];
    const fila = criarFilaCdp(async (m) => {
      emVoo++;
      maior = Math.max(maior, emVoo);
      await new Promise((r) => setTimeout(r, 2));
      ordem.push(m);
      emVoo--;
      return m;
    });
    const todas = await Promise.all(Array.from({ length: 50 }, (_, i) => fila(`m${i}`)));
    expect(maior).toBe(1);
    expect(ordem).toEqual(todas);
    expect(fila.pendentes()).toBe(0);
  });

  it("uma chamada que falha não trava as seguintes", async () => {
    const fila = criarFilaCdp(async (m) => {
      if (m === "ruim") throw new Error("falhou");
      return m;
    });
    const a = fila("ruim");
    const b = fila("boa");
    await expect(a).rejects.toThrow("falhou");
    await expect(b).resolves.toBe("boa");
  });
});
