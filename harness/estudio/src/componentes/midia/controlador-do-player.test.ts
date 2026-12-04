// O controlador do player com o arquivo de verdade (out/prova-direcao.mp4), sem áudio e sem GPUIX: os estados do
// desenho (pausado, tocando, buscando, sem render, erro) e que fechar não deixa ffmpeg para trás.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { ControladorDoPlayer } from "./controlador-do-player";
import { filhosVivos } from "./registro-de-processos";

const VIDEO = fileURLToPath(new URL("../../../../../out/prova-direcao.mp4", import.meta.url));
const pode = spawnSync("ffmpeg", ["-version"]).status === 0 && existsSync(VIDEO);
const dir = mkdtempSync(join(tmpdir(), "estudio-controlador-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

function novo(caminho: string, extra: { veuAposMs?: number } = {}) {
  const quadros: { largura: number; altura: number; bytes: number }[] = [];
  const c = new ControladorDoPlayer({ caminho, audio: false, ...extra, pintar: (p, largura, altura) => quadros.push({ largura, altura, bytes: p.length }) });
  const estados: string[] = [];
  c.assinar(() => {
    const e = c.ler().estado;
    if (estados.at(-1) !== e) estados.push(e);
  });
  return { c, quadros, estados };
}

describe.skipIf(!pode)("controlador do player", () => {
  it("abre o render, pinta o primeiro quadro em 960x540 BGRA e fica pausado", async () => {
    const { c, quadros } = novo(VIDEO);
    await c.abrir();
    expect(c.ler().estado).toBe("pausado");
    expect(c.ler().info).toMatchObject({ quadros: 560, fps: 30 });
    expect(quadros).toEqual([{ largura: 960, altura: 540, bytes: 960 * 540 * 4 }]);
    expect(c.quadro.ler()).toBe(0);
    c.fechar();
  });

  it("buscar leva o cursor na hora e pinta o quadro pedido, sem véu quando é rápido", async () => {
    const { c, quadros, estados } = novo(VIDEO, { veuAposMs: 5000 });
    await c.abrir();
    estados.length = 0;
    const promessa = c.buscar(126);
    expect(c.quadro.ler()).toBe(126);
    await promessa;
    expect(quadros).toHaveLength(2);
    expect(c.ler().estado).toBe("pausado");
    expect(estados).not.toContain("buscando");
    c.fechar();
  });

  it("um seek lento mostra o véu (buscando) e volta a pausado", async () => {
    const { c, estados } = novo(VIDEO, { veuAposMs: 0 });
    await c.abrir();
    estados.length = 0;
    await c.buscar(400);
    expect(estados).toEqual(["buscando", "pausado"]);
    c.fechar();
  });

  it("andar um quadro soma 1, e nos extremos fica", async () => {
    const { c } = novo(VIDEO);
    await c.abrir();
    await c.andar(-1);
    expect(c.quadro.ler()).toBe(0);
    await c.andar(1);
    expect(c.quadro.ler()).toBe(1);
    await c.buscar(9999);
    expect(c.quadro.ler()).toBe(559);
    c.fechar();
  });

  it("toca a 30 quadros por segundo, pausa e para na hora", async () => {
    const { c } = novo(VIDEO);
    await c.abrir();
    await c.buscar(100);
    await c.tocar();
    expect(c.ler().estado).toBe("tocando");
    const q0 = c.quadro.ler();
    await espera(1000);
    const q1 = c.quadro.ler();
    expect(q1 - q0).toBeGreaterThan(26);
    expect(q1 - q0).toBeLessThan(34);
    c.pausar();
    const parou = c.quadro.ler();
    expect(c.ler().estado).toBe("pausado");
    await espera(200);
    expect(c.quadro.ler()).toBe(parou);
    c.fechar();
  });

  it("no fim do arquivo pausa no último quadro, e tocar de novo recomeça do zero", async () => {
    const { c } = novo(VIDEO);
    await c.abrir();
    await c.buscar(552);
    await c.tocar();
    await espera(500);
    expect(c.ler().estado).toBe("pausado");
    expect(c.quadro.ler()).toBe(559);
    await c.tocar();
    await espera(300);
    expect(c.quadro.ler()).toBeLessThan(30);
    expect(c.ler().estado).toBe("tocando");
    c.fechar();
  });

  it("arquivo que não existe é 'sem render', com a frase do desenho", async () => {
    const { c } = novo(join(dir, "nao-existe.mp4"));
    await c.abrir();
    expect(c.ler().estado).toBe("sem-render");
    expect(c.ler().erro?.titulo).toContain("nao-existe.mp4");
  });

  it("arquivo que não é vídeo é 'erro', com título e explicação", async () => {
    const lixo = join(dir, "lixo.mp4");
    writeFileSync(lixo, "não é um mp4");
    const { c } = novo(lixo);
    await c.abrir();
    expect(c.ler().estado).toBe("erro");
    expect(c.ler().erro?.titulo).toContain("Não deu para ler");
    expect(c.ler().erro?.detalhe).toContain("Renderize de novo");
  });

  it("arquivo cortado no meio da reprodução vira 'erro' que diz o quadro", async () => {
    const inteiro = join(dir, "inteiro.mp4");
    const cortado = join(dir, "cortado.mp4");
    expect(spawnSync("ffmpeg", ["-v", "error", "-y", "-i", VIDEO, "-t", "6", "-c", "copy", "-movflags", "+faststart", inteiro]).status).toBe(0);
    spawnSync("cp", [inteiro, cortado]);
    truncateSync(cortado, Math.floor(statSync(inteiro).size * 0.6));
    const { c } = novo(cortado);
    await c.abrir();
    await c.tocar();
    await espera(6500);
    expect(c.ler().estado).toBe("erro");
    expect(c.ler().erro?.detalhe).toMatch(/quadro \d+/);
    c.fechar();
  }, 20000);

  it("fechar não deixa ffmpeg para trás", async () => {
    const { c } = novo(VIDEO);
    await c.abrir();
    await c.tocar();
    await espera(200);
    c.fechar();
    await espera(300);
    expect(filhosVivos()).toBe(0);
  });
});
