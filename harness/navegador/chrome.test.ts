import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { comandoParaBaixar, localizarChrome, perfilPadrao, progressoDaLinha } from "./chrome";

const dir = mkdtempSync(join(tmpdir(), "estudio-chrome-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("navegador do painel", () => {
  it("acha o chrome-headless-shell do Remotion pela estrutura de pastas dele", () => {
    const exe = join(dir, "node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64");
    mkdirSync(exe, { recursive: true });
    writeFileSync(join(exe, "chrome-headless-shell"), "#!/bin/sh\n");
    writeFileSync(join(exe, "libEGL.so"), "");
    expect(localizarChrome(dir, {})).toBe(join(exe, "chrome-headless-shell"));
  });

  it("sem o navegador devolve null (o estado 'navegador ausente')", () => {
    const vazio = mkdtempSync(join(tmpdir(), "estudio-chrome-vazio-"));
    expect(localizarChrome(vazio, {})).toBeNull();
    rmSync(vazio, { recursive: true, force: true });
  });

  it("ESTUDIO_CHROME manda, e um caminho que não existe vale como ausente", () => {
    const meu = join(dir, "meu-chrome");
    writeFileSync(meu, "");
    expect(localizarChrome(dir, { ESTUDIO_CHROME: meu })).toBe(meu);
    expect(localizarChrome(dir, { ESTUDIO_CHROME: join(dir, "nao-existe") })).toBeNull();
  });

  it("o perfil mora na pasta de dados do usuário, ou onde ESTUDIO_PERFIL mandar", () => {
    expect(perfilPadrao({}, "/home/x")).toBe("/home/x/.local/share/estudio/navegador");
    expect(perfilPadrao({ XDG_DATA_HOME: "/dados" }, "/home/x")).toBe("/dados/estudio/navegador");
    expect(perfilPadrao({ ESTUDIO_PERFIL: "/p" }, "/home/x")).toBe("/p");
  });

  it("baixa com o próprio Remotion, a partir da raiz do repositório", () => {
    expect(comandoParaBaixar("/repo")).toEqual({ comando: "bunx", args: ["remotion", "browser", "ensure"], cwd: "/repo" });
  });

  it("lê a porcentagem do progresso", () => {
    expect(progressoDaLinha("Downloading Chrome Headless Shell - 37.2%")).toBeCloseTo(0.372);
    expect(progressoDaLinha("sem número")).toBeNull();
    expect(progressoDaLinha("100%")).toBe(1);
  });
});
