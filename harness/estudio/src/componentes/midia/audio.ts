// Áudio do player: o ffplay toca o som e o relógio dele manda no vídeo. Medido no spike (teste 2): com o áudio mandando
// e o vídeo agendado 300 ms à frente do primeiro relógio, o deslocamento fica em +3,2, -0,1 e +0,4 ms e a deriva em
// ~0,02 ms por segundo.
//
// O ffplay recebe um WAV extraído do vídeo, não o MP4: com `-ss` no MP4 ele cai no keyframe de vídeo anterior e toca
// a partir dali (pedi 15 s, tocou de 12,55 s, medido); no WAV o `-ss` é exato e o relógio impresso é o tempo do arquivo.
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rastrear } from "./registro-de-processos";

/** Uma linha de estado do ffplay: "  2.47 M-A:  0.000 fd=..." (o primeiro número é o relógio, em s). */
export function lerRelogioDoFfplay(linha: string): number | null {
  const m = linha.match(/^\s*(\d+(?:\.\d+)?)\s+M-A:/);
  if (!m) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) ? v : null;
}

export interface InicioDoAudio {
  /** Posição do áudio, em s, no instante `instanteMs`. */
  posicao: number;
  /** `performance.now()` em que o primeiro relógio chegou. */
  instanteMs: number;
}

export class AudioDoPlayer {
  private wav: string | null = null;
  private ffplay: ChildProcess | null = null;
  private geracao = 0;

  constructor(private readonly caminhoDoVideo: string) {}

  /** Extrai o áudio para um WAV temporário (uma vez). `false` se o vídeo não tem áudio ou o ffmpeg falhou. */
  async preparar(): Promise<boolean> {
    if (this.wav && existsSync(this.wav)) return true;
    const st = statSync(this.caminhoDoVideo);
    const chave = createHash("sha1").update(`${this.caminhoDoVideo}:${st.size}:${st.mtimeMs}:${process.pid}`).digest("hex").slice(0, 12);
    const destino = join(tmpdir(), `estudio-audio-${chave}.wav`);
    const ok = await new Promise<boolean>((resolve) => {
      const p = spawn("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", this.caminhoDoVideo, "-vn", "-c:a", "pcm_s16le", destino], { stdio: "ignore" });
      p.on("error", () => resolve(false));
      p.on("close", (c) => resolve(c === 0));
    });
    if (!ok || !existsSync(destino)) return false;
    this.wav = destino;
    process.once("exit", () => rmSync(destino, { force: true }));
    return true;
  }

  /**
   * Toca a partir de `posicao` (s) e resolve no primeiro relógio válido. Resolve `null` se o ffplay não subiu em
   * `esperaMs` (sem placa de som, por exemplo): o player segue só com a imagem.
   * `aoRelogio` recebe cada linha de estado, para corrigir a deriva.
   */
  async iniciar(posicao: number, volume: number, aoRelogio?: (posicao: number, instanteMs: number) => void, esperaMs = 2500): Promise<InicioDoAudio | null> {
    this.parar();
    if (!this.wav) return null;
    const minha = this.geracao;
    const proc = rastrear(spawn("ffplay", ["-nodisp", "-vn", "-autoexit", "-volume", String(Math.round(volume)), "-ss", posicao.toFixed(3), "-loglevel", "info", this.wav], { stdio: ["ignore", "ignore", "pipe"] }));
    this.ffplay = proc;
    const primeiro = Promise.withResolvers<InicioDoAudio | null>();
    let resto = "";
    let tocou = false;
    proc.stderr!.on("data", (c: Buffer) => {
      const agora = performance.now();
      resto += c.toString();
      const linhas = resto.split(/[\r\n]/);
      resto = linhas.pop() ?? "";
      for (const l of linhas) {
        const a = lerRelogioDoFfplay(l);
        if (a === null || a < posicao - 0.001) continue;
        if (!tocou) {
          tocou = true;
          primeiro.resolve({ posicao: a, instanteMs: agora });
        }
        if (minha === this.geracao) aoRelogio?.(a, agora);
      }
    });
    proc.on("error", () => primeiro.resolve(null));
    proc.on("close", () => primeiro.resolve(null));
    const limite = setTimeout(() => primeiro.resolve(null), esperaMs);
    const r = await primeiro.promise;
    clearTimeout(limite);
    if (!r || minha !== this.geracao) {
      if (!r) this.parar();
      return minha === this.geracao ? r : null;
    }
    return r;
  }

  parar(): void {
    this.geracao++;
    try {
      this.ffplay?.kill("SIGKILL");
    } catch {}
    this.ffplay = null;
  }

  /** Para o ffplay e apaga o WAV temporário. */
  fechar(): void {
    this.parar();
    if (this.wav) rmSync(this.wav, { force: true });
    this.wav = null;
  }
}
