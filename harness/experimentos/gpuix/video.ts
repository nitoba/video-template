// Tocador de video: ffmpeg -> rawvideo (rgba|bgra) 960x540 em pipe -> callback por quadro, no ritmo de 30 fps.
// O relogio e o do processo (Bun.sleep ate o instante de cada quadro). Quadro atrasado mais de um periodo e descartado.
import { readFileSync } from "node:fs";

export const VIDEO = "/var/home/nitoba/Documents/repos/ibs/repos/video-template/out/prova-direcao.mp4";
export const W = 960;
export const H = 540;
export const FPS = 30;
export const BYTES = W * H * 4;
const PERIODO = 1000 / FPS;

export type Formato = "rgba" | "bgra";

export type Estatistica = {
  exibidos: number;
  descartados: number; // quadros que o relogio ja tinha passado quando chegaram a ser exibidos
  atrasados: number; // exibidos com atraso > 1 periodo (33 ms)
  vazio: number; // instantes em que o relogio pediu um quadro e o ffmpeg ainda nao tinha entregue
  aplicarMs: number[];
  atrasoMs: number[]; // instante real de exibicao menos instante ideal
  ultimoIdx: number;
};

export class Tocador {
  private proc: any = null;
  private geracao = 0;
  est: Estatistica = novaEst();
  /** Instante real (performance.now) em que o relogio de video ficou em `posicao0` (s) */
  inicioMs = 0;
  posicao0 = 0;
  /** (instante real, posicao em s) de cada quadro exibido, para comparar com o relogio do audio */
  linha: [number, number][] = [];
  ffmpegPid = 0;
  pedidoMs = 0;
  primeiroExibidoMs = NaN;

  constructor(
    private aoQuadro: (rgba: Buffer, idx: number, pos: number) => void,
    private formato: Formato = "rgba",
  ) {}

  /** Comeca (ou recomeca) em `pos` segundos. Devolve o instante (performance.now) em que o pedido saiu. */
  async tocar(pos: number, opts: { aoPrimeiro?: (ms: number) => void; inicioFixoMs?: number } = {}) {
    this.parar();
    const minha = this.geracao;
    this.est = novaEst();
    this.linha = [];
    const pedido = performance.now();
    this.pedidoMs = pedido;
    this.primeiroExibidoMs = NaN;
    const proc = Bun.spawn(
      [
        "ffmpeg", "-v", "error", "-nostdin", "-ss", pos.toFixed(3), "-i", VIDEO, "-an",
        "-vf", `scale=${W}:${H}:flags=bilinear`, "-r", String(FPS), "-f", "rawvideo", "-pix_fmt", this.formato, "-",
      ],
      { stdout: "pipe", stderr: "ignore" },
    );
    this.proc = proc;
    this.ffmpegPid = proc.pid;
    const reader = (proc.stdout as ReadableStream<Uint8Array>).getReader();
    const livres: Buffer[] = []; // reaproveita buffers: 2 MB novos por quadro (62 MB/s) fazem o GC do Bun parar o laco
    const novo = () => livres.pop() ?? Buffer.allocUnsafe(BYTES);
    let frame = novo();
    let preenchido = 0;
    let idx = 0;
    const fila: { buf: Buffer; idx: number }[] = [];
    let fim = false;
    const leitor = (async () => {
      for (;;) {
        // contrapressao: nao deixa a fila crescer sem limite (o pipe do ffmpeg segura o resto)
        while (fila.length > 6 && minha === this.geracao) await Bun.sleep(4);
        const { value, done } = await reader.read();
        if (done || minha !== this.geracao) break;
        let off = 0;
        while (off < value.length) {
          const n = Math.min(BYTES - preenchido, value.length - off);
          frame.set(value.subarray(off, off + n), preenchido);
          preenchido += n;
          off += n;
          if (preenchido === BYTES) {
            fila.push({ buf: frame, idx: idx++ });
            frame = novo();
            preenchido = 0;
          }
        }
      }
      fim = true;
    })();

    // espera o primeiro quadro; o relogio de video comeca nele (ou em `inicioFixoMs`)
    while (!fila.length && !fim && minha === this.geracao) await Bun.sleep(1);
    if (!fila.length || minha !== this.geracao) return pedido;
    const primeiro = performance.now() - pedido;
    opts.aoPrimeiro?.(primeiro);
    this.inicioMs = opts.inicioFixoMs ?? performance.now();
    this.posicao0 = pos;
    // laco de exibicao
    (async () => {
      while (minha === this.geracao) {
        const agora = performance.now();
        const alvoIdx = Math.floor((agora - this.inicioMs) / PERIODO); // quadro que o relogio pede agora
        // descarta o que ficou para tras
        while (fila.length > 1 && fila[0]!.idx < alvoIdx) {
          livres.push(fila.shift()!.buf);
          this.est.descartados++;
        }
        const f = fila[0];
        let proximo = agora + 1;
        if (f && f.idx <= alvoIdx) {
          fila.shift();
          const ideal = this.inicioMs + f.idx * PERIODO;
          const t = performance.now();
          this.aoQuadro(f.buf, f.idx, pos + f.idx / FPS);
          if (Number.isNaN(this.primeiroExibidoMs)) this.primeiroExibidoMs = performance.now() - pedido;
          const dt = performance.now() - t;
          this.est.exibidos++;
          this.est.aplicarMs.push(dt);
          const atraso = t - ideal;
          this.est.atrasoMs.push(atraso);
          if (atraso > PERIODO) this.est.atrasados++;
          this.est.ultimoIdx = f.idx;
          this.linha.push([t, pos + f.idx / FPS]);
          livres.push(f.buf);
          proximo = this.inicioMs + (f.idx + 1) * PERIODO;
        } else if (f) {
          proximo = this.inicioMs + f.idx * PERIODO; // acordou cedo: espera a hora do quadro
        } else if (fim) {
          break;
        } else {
          this.est.vazio++;
        }
        // sleep ate 1 ms antes, depois cede o laco ate a hora (o sleep do Bun acorda ate 0,4 ms antes)
        const falta = proximo - performance.now() - 1;
        if (falta > 0) await Bun.sleep(falta);
        while (performance.now() < proximo) await Promise.resolve();
      }
    })();
    void leitor;
    return pedido;
  }

  parar() {
    this.geracao++;
    try {
      this.proc?.kill();
    } catch {}
    this.proc = null;
  }
  get terminou() {
    return !this.proc || this.proc.exitCode !== null;
  }
}

const novaEst = (): Estatistica => ({ exibidos: 0, descartados: 0, atrasados: 0, vazio: 0, aplicarMs: [], atrasoMs: [], ultimoIdx: -1 });

/** CPU acumulada (s) de um pid, de /proc/<pid>/stat. */
export function cpuDoPid(pid: number): number {
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
    const c = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    return (Number(c[11]) + Number(c[12])) / 100;
  } catch {
    return NaN;
  }
}
