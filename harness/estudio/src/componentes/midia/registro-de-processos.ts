// Os processos filhos do player (ffmpeg e ffplay). Se a janela fecha com o vídeo tocando, o React não desmonta nada e
// o ffplay (-autoexit) seguiria tocando até o fim do arquivo. O registro mata os que restam quando o processo sai.
import type { ChildProcess } from "node:child_process";

const vivos = new Set<ChildProcess>();
let instalado = false;

function matarTodos(): void {
  for (const p of vivos) {
    try {
      p.kill("SIGKILL");
    } catch {}
  }
  vivos.clear();
}

/** Guarda o filho até ele sair. Devolve o mesmo processo, para usar em linha: `rastrear(spawn(...))`. */
export function rastrear<T extends ChildProcess>(p: T): T {
  if (!instalado) {
    instalado = true;
    process.on("exit", matarTodos);
    for (const sinal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
      process.on(sinal, () => {
        matarTodos();
        process.exit(0);
      });
    }
  }
  vivos.add(p);
  p.once("close", () => vivos.delete(p));
  return p;
}

/** Quantos filhos estão vivos (o teste confere que zera). */
export const filhosVivos = (): number => vivos.size;
