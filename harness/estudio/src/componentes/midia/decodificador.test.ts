// Prova com o arquivo de verdade (out/prova-direcao.mp4, só leitura): sondar, seek exato, ritmo de 30 fps e erro de
// arquivo cortado. Pula sozinho onde não há ffmpeg ou o arquivo (um clone sem renders).
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { Decodificador, ErroDeVideo, dimensoesDeSaida, inicioDoQuadro, sondar, type InfoDoVideo } from "./decodificador";

const VIDEO = fileURLToPath(new URL("../../../../../out/prova-direcao.mp4", import.meta.url));
const temFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0 && spawnSync("ffprobe", ["-version"]).status === 0;
const pode = temFfmpeg && existsSync(VIDEO);
const dir = mkdtempSync(join(tmpdir(), "estudio-decodificador-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("contas do decodificador", () => {
  it("o tamanho de saída respeita a proporção e tem lados pares", () => {
    expect(dimensoesDeSaida({ largura: 1920, altura: 1080 }, 960)).toEqual({ largura: 960, altura: 540 });
    expect(dimensoesDeSaida({ largura: 1080, altura: 1920 }, 960)).toEqual({ largura: 960, altura: 1706 });
    expect(dimensoesDeSaida({ largura: 640, altura: 360 }, 960)).toEqual({ largura: 640, altura: 360 });
  });

  it("o seek começa meio quadro antes do quadro pedido, para o arredondamento nunca pular", () => {
    expect(inicioDoQuadro(0, 30)).toBe(0);
    expect(inicioDoQuadro(126, 30)).toBeCloseTo(4.1833, 4);
    expect(inicioDoQuadro(126, 30)).toBeLessThan(126 / 30);
    expect(inicioDoQuadro(126, 30)).toBeGreaterThan(125 / 30);
  });
});

describe.skipIf(process.platform === "win32")("decodificador com um ffmpeg que atrasa", () => {
  it("com a fila vazia, o laço cede ao event loop: o quadro atrasado chega e os timers do app continuam rodando", async () => {
    // Um ffmpeg de mentira: 2 quadros 16x16 BGRA, 300 ms parado (a fila esvazia), mais 2 quadros. Antes, a fila vazia girava só em
    // microtarefas: o pipe nunca era lido de novo e o app congelava com 100% de CPU.
    const bin = join(dir, "bin-lento");
    mkdirSync(bin, { recursive: true });
    const falso = join(bin, "ffmpeg");
    writeFileSync(falso, "#!/bin/sh\nhead -c 2048 /dev/zero\nsleep 0.3\nhead -c 2048 /dev/zero\n");
    chmodSync(falso, 0o755);
    const info: InfoDoVideo = { largura: 16, altura: 16, fps: 30, fpsExato: "30/1", quadros: 4, duracao: 4 / 30, temAudio: false };
    const pathAntes = process.env.PATH;
    process.env.PATH = `${bin}:${pathAntes ?? ""}`;
    const quadros: number[] = [];
    let tiques = 0;
    const relogio = setInterval(() => tiques++, 20);
    try {
      const fim = new Promise<number>((ok, falha) => {
        const d = new Decodificador(falso, info, { aoQuadro: (_b, q) => quadros.push(q), aoErro: falha, aoFim: ok });
        void d.tocar(0);
      });
      await Promise.race([fim, new Promise((_, falha) => setTimeout(() => falha(new Error("o laço não cedeu: os quadros depois da pausa nunca chegaram")), 3000))]);
    } finally {
      clearInterval(relogio);
      process.env.PATH = pathAntes;
    }
    // o relógio segue: o quadro que chegou atrasado pode ser descartado, mas o vídeo vai até o fim
    expect(quadros.slice(0, 2)).toEqual([0, 1]);
    expect(quadros.at(-1)).toBe(3);
    expect(tiques).toBeGreaterThanOrEqual(5);
  });
});

describe.skipIf(!pode)("decodificador com out/prova-direcao.mp4", () => {
  const sem = () => {};
  let info: InfoDoVideo;

  it("sonda o arquivo: 1920x1080, 30 fps, 560 quadros, com áudio", async () => {
    info = await sondar(VIDEO);
    expect(info).toMatchObject({ largura: 1920, altura: 1080, fps: 30, quadros: 560, temAudio: true });
    expect(info.duracao).toBeCloseTo(18.667, 2);
  });

  it("arquivo ausente e arquivo que não é vídeo falham com ErroDeVideo, não com erro solto", async () => {
    await expect(sondar(join(dir, "nao-existe.mp4"))).rejects.toMatchObject({ tipo: "arquivo-ausente" });
    const lixo = join(dir, "lixo.mp4");
    writeFileSync(lixo, "isto não é um mp4");
    await expect(sondar(lixo)).rejects.toBeInstanceOf(ErroDeVideo);
    await expect(sondar(lixo)).rejects.toMatchObject({ tipo: "ilegivel" });
  });

  it("o seek devolve o quadro exato: idêntico byte a byte ao select=eq(n,N)", async () => {
    const info = await sondar(VIDEO);
    for (const n of [0, 1, 126, 336, 559]) {
      let recebido: Buffer | null = null;
      let numero = -1;
      const d = new Decodificador(VIDEO, info, { aoQuadro: (b, q) => ((recebido = Buffer.from(b)), (numero = q)), aoErro: (e) => { throw e; } });
      const ms = await d.buscar(n);
      d.fechar();
      const ref = spawnSync("ffmpeg", ["-v", "error", "-nostdin", "-i", VIDEO, "-an", "-vf", `select=eq(n\\,${n}),scale=${d.largura}:${d.altura}:flags=bilinear`, "-fps_mode", "passthrough", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "bgra", "-"], { maxBuffer: 1 << 28 }).stdout;
      expect(numero).toBe(n);
      expect(ms).toBeGreaterThan(0);
      expect(recebido).not.toBeNull();
      expect(Buffer.compare(recebido!, ref)).toBe(0);
    }
  }, 30000);

  it("um seek que passa na frente do outro devolve null e só o último vira quadro", async () => {
    const info = await sondar(VIDEO);
    const vistos: number[] = [];
    const d = new Decodificador(VIDEO, info, { aoQuadro: (_b, q) => vistos.push(q), aoErro: (e) => { throw e; } });
    const primeiro = d.buscar(300);
    const segundo = d.buscar(400);
    expect(await primeiro).toBeNull();
    expect(await segundo).not.toBeNull();
    d.fechar();
    expect(vistos).toEqual([400]);
  });

  it("toca a 30 fps: nenhum quadro descartado, na ordem, com a hora do relógio", async () => {
    const info = await sondar(VIDEO);
    const vistos: number[] = [];
    const d = new Decodificador(VIDEO, info, { aoQuadro: (_b, q) => vistos.push(q), aoErro: (e) => { throw e; } });
    await d.tocar(100);
    const t0 = performance.now();
    const n0 = vistos.length;
    await new Promise((r) => setTimeout(r, 2000));
    const fps = ((vistos.length - n0) / (performance.now() - t0)) * 1000;
    d.pausar();
    expect(vistos[0]).toBe(100);
    expect(vistos.every((q, i) => q === 100 + i)).toBe(true);
    expect(fps).toBeGreaterThan(29);
    expect(fps).toBeLessThan(31);
    expect(d.estatistica.descartados).toBe(0);
    expect(d.estatistica.atrasados).toBe(0);
  }, 15000);

  it("pausar para na hora e o decodificador deixa o ffmpeg para trás", async () => {
    const info = await sondar(VIDEO);
    const d = new Decodificador(VIDEO, info, { aoQuadro: sem, aoErro: (e) => { throw e; } });
    await d.tocar(0);
    const parou = d.pausar();
    const depois = d.quadroAtual;
    await new Promise((r) => setTimeout(r, 200));
    expect(d.quadroAtual).toBe(depois);
    expect(parou).toBe(depois);
  });

  it("toca até o fim e avisa o fim no último quadro", async () => {
    const info = await sondar(VIDEO);
    let fim = -1;
    const d = new Decodificador(VIDEO, info, { aoQuadro: sem, aoErro: (e) => { throw e; }, aoFim: (q) => (fim = q) });
    await d.tocar(info.quadros - 8);
    await new Promise((r) => setTimeout(r, 600));
    expect(fim).toBe(info.quadros - 1);
  });

  it("arquivo cortado vira erro com o quadro em que parou", async () => {
    const inteiro = join(dir, "inteiro.mp4");
    const cortado = join(dir, "cortado.mp4");
    expect(spawnSync("ffmpeg", ["-v", "error", "-y", "-i", VIDEO, "-t", "6", "-c", "copy", "-movflags", "+faststart", inteiro]).status).toBe(0);
    spawnSync("cp", [inteiro, cortado]);
    truncateSync(cortado, Math.floor(statSync(inteiro).size * 0.6));
    const info = await sondar(cortado);
    const erros: ErroDeVideo[] = [];
    const d = new Decodificador(cortado, info, { aoQuadro: sem, aoErro: (e) => erros.push(e) });
    await d.tocar(0);
    await new Promise((r) => setTimeout(r, 6500));
    d.fechar();
    expect(erros).toHaveLength(1);
    expect(erros[0]!.tipo).toBe("decodificacao");
    expect(erros[0]!.quadro).toBeGreaterThan(20);
    expect(erros[0]!.quadro).toBeLessThan(info.quadros);
    expect(erros[0]!.message).toContain(`quadro ${erros[0]!.quadro}`);
  }, 20000);
});
