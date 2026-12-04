import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { pngEstatico, POSES_DO_BROTO, quadrosDaPose } from "./broto";

const comPasta = () => {
  const dir = mkdtempSync(join(tmpdir(), "broto-"));
  return { dir, url: pathToFileURL(dir + "/") };
};

describe("Broto: de onde vem a arte", () => {
  it("são sete poses, os estados reais do pi", () => {
    expect(POSES_DO_BROTO).toEqual(["ocioso", "pensando", "trabalhando", "espera", "comemorando", "falhou", "dormindo"]);
  });

  it("toca a sequência de quadros da pose, em ordem, quando a pasta existe", () => {
    const { dir, url } = comPasta();
    mkdirSync(join(dir, "frames", "ocioso"), { recursive: true });
    for (const n of ["0002", "0000", "0001"]) writeFileSync(join(dir, "frames", "ocioso", `${n}.png`), "");
    expect(quadrosDaPose("ocioso", url).map((p) => p.slice(-8))).toEqual(["0000.png", "0001.png", "0002.png"]);
  });

  it("sem a pasta de quadros, ou com um quadro só, não há sequência (cai no PNG estático)", () => {
    const { dir, url } = comPasta();
    expect(quadrosDaPose("pensando", url)).toEqual([]);
    mkdirSync(join(dir, "frames", "pensando"), { recursive: true });
    writeFileSync(join(dir, "frames", "pensando", "0000.png"), "");
    expect(quadrosDaPose("pensando", url)).toEqual([]);
  });

  it("o PNG estático é broto-<pose>.png", () => {
    expect(pngEstatico("espera", pathToFileURL("/x/mascote/"))).toBe("/x/mascote/broto-espera.png");
  });

  it("o repositório traz o PNG estático das sete poses", async () => {
    const { existsSync } = await import("node:fs");
    for (const pose of POSES_DO_BROTO) expect(existsSync(pngEstatico(pose)), pose).toBe(true);
  });
});
