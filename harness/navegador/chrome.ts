// O navegador do painel do produto: o chrome-headless-shell que o Remotion já baixa em node_modules/.remotion. Achar
// onde ele está, dizer onde guardar o perfil (cookies e login do produto) e, se não existe, baixar com o próprio
// Remotion (`remotion browser ensure`), sem o usuário instalar navegador.
import { spawn } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** A raiz do repositório do vídeo (onde está o node_modules do Remotion). */
export const RAIZ_DO_REPOSITORIO = fileURLToPath(new URL("../../", import.meta.url));

const EXECUTAVEIS = ["chrome-headless-shell", "chrome-headless-shell.exe"];

/** Procura `chrome-headless-shell` até 3 níveis dentro de `base` (plataforma/pasta-da-versão/executável). */
function procurar(base: string, nivel = 0): string | null {
  if (!existsSync(base)) return null;
  for (const nome of readdirSync(base)) {
    const caminho = join(base, nome);
    if (EXECUTAVEIS.includes(nome) && statSync(caminho).isFile()) return caminho;
  }
  if (nivel >= 3) return null;
  for (const nome of readdirSync(base)) {
    const caminho = join(base, nome);
    if (statSync(caminho).isDirectory()) {
      const achado = procurar(caminho, nivel + 1);
      if (achado) return achado;
    }
  }
  return null;
}

/** O executável do navegador, ou `null` (estado "navegador ausente"). `ESTUDIO_CHROME` manda sobre o resto. */
export function localizarChrome(raiz = RAIZ_DO_REPOSITORIO, env: Record<string, string | undefined> = process.env): string | null {
  if (env.ESTUDIO_CHROME) return existsSync(env.ESTUDIO_CHROME) ? env.ESTUDIO_CHROME : null;
  return procurar(join(raiz, "node_modules", ".remotion", "chrome-headless-shell"));
}

/** Onde o perfil persistente mora: `ESTUDIO_PERFIL`, ou a pasta de dados do usuário. */
export function perfilPadrao(env: Record<string, string | undefined> = process.env, casa = homedir()): string {
  return env.ESTUDIO_PERFIL ?? join(env.XDG_DATA_HOME ?? join(casa, ".local", "share"), "estudio", "navegador");
}

/** O comando que baixa o navegador. Nunca roda sozinho: o usuário clica em "Baixar navegador". */
export function comandoParaBaixar(raiz = RAIZ_DO_REPOSITORIO): { comando: string; args: string[]; cwd: string } {
  return { comando: "bunx", args: ["remotion", "browser", "ensure"], cwd: raiz };
}

/** Baixa o navegador. `aoLinha` recebe cada linha de saída (o progresso aparece nela). Rejeita se o comando falha. */
export function baixarNavegador(aoLinha: (linha: string) => void, raiz = RAIZ_DO_REPOSITORIO): Promise<void> {
  const { comando, args, cwd } = comandoParaBaixar(raiz);
  return new Promise((resolve, reject) => {
    const p = spawn(comando, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    const ler = (c: Buffer) => c.toString().split(/[\r\n]+/).filter(Boolean).forEach(aoLinha);
    p.stdout.on("data", ler);
    p.stderr.on("data", ler);
    p.on("error", reject);
    p.on("close", (codigo) => (codigo === 0 ? resolve() : reject(new Error(`O download do navegador falhou (código ${codigo}).`))));
  });
}

/** Porcentagem numa linha do Remotion ("Downloading Chrome Headless Shell - 37.2%"), ou `null`. */
export function progressoDaLinha(linha: string): number | null {
  const m = linha.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
  if (!m) return null;
  return Math.min(1, Number(m[1]) / 100);
}
