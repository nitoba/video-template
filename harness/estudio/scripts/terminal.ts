// Fotografa a galeria sem janela. Adaptado de harness/experimentos/gpuix/captura.ts.
//
// `app.screenshot()` do GPUIX só existe no macOS e no Windows. O modo terminal (`GPUIX_TERMINAL=1`) desenha o app
// fora da tela (wgpu) e manda cada quadro RGBA ao terminal pelo protocolo gráfico do kitty. Este módulo faz o papel do
// terminal: abre um pty com Bun.spawn({terminal}), lê os quadros, grava PNG e injeta mouse (SGR em pixel) e teclado
// (protocolo do kitty). Limite: é o renderizador fora da tela, não a janela, e ~1 quadro/s, então não serve para
// medir fps nem para pegar o meio de uma animação.
import { deflateSync, inflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

export type Quadro = { w: number; h: number; rgba: Buffer; seq: number };

const crcTabela = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (b: Buffer) => {
  let c = 0xffffffff;
  for (const x of b) c = crcTabela[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const bloco = (tipo: string, dados: Buffer) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "latin1"), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([len, corpo, crc]);
};
export function codificaPng(w: number, h: number, rgba: Buffer): Buffer {
  const linhas = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    linhas[y * (w * 4 + 1)] = 0;
    rgba.copy(linhas, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco("IHDR", ihdr),
    bloco("IDAT", deflateSync(linhas)),
    bloco("IEND", Buffer.alloc(0)),
  ]);
}

export type OpcoesTerminal = {
  entry: string;
  cwd: string;
  /** Tamanho em pixels. O Bun deixa o pty sem tamanho em pixel e o GPUIX assume 8x16 por celula. */
  largura: number;
  altura: number;
  env?: Record<string, string>;
};

export class AppNoTerminal {
  quadros = 0;
  ultimo: Quadro | null = null;
  private proc: any;
  private term: any;
  private pend = "";
  private img: { ctrl: string; partes: string[] } | null = null;
  /** Tudo que o app escreveu no terminal fora dos quadros (o GPUIX segura stdout/stderr e imprime ao sair). */
  texto = "";
  /** Todos os quadros com o instante de chegada, se `guardarTodos`. */
  todos: { t: number; q: Quadro }[] = [];
  guardarTodos = false;

  constructor(public o: OpcoesTerminal) {
    const cols = Math.round(o.largura / 8);
    const rows = Math.round(o.altura / 16);
    this.proc = Bun.spawn(["bun", o.entry], {
      cwd: o.cwd,
      env: { ...process.env, GPUIX_TERMINAL: "1", TERM: "xterm-kitty", ...o.env },
      terminal: { cols, rows, data: (_t: any, d: Uint8Array) => this.dados(Buffer.from(d).toString("latin1")) },
    } as any);
    this.term = this.proc.terminal;
  }

  /** Separa as sequencias APC do kitty (`ESC _ G ... ESC \`) do resto e remonta as imagens em pedacos. */
  private dados(s: string) {
    this.pend += s;
    this.texto += s.replace(/\x1b_G[^\x1b]*\x1b\\/g, "");
    for (;;) {
      const ini = this.pend.indexOf("\x1b_G");
      if (ini < 0) {
        if (this.pend.length > 4096) this.pend = this.pend.slice(-4);
        return;
      }
      const fim = this.pend.indexOf("\x1b\\", ini);
      if (fim < 0) return;
      const corpo = this.pend.slice(ini + 3, fim);
      this.pend = this.pend.slice(fim + 2);
      const sep = corpo.indexOf(";");
      const ctrl = sep < 0 ? corpo : corpo.slice(0, sep);
      const carga = sep < 0 ? "" : corpo.slice(sep + 1);
      if (/(^|,)a=q(,|$)/.test(ctrl)) continue;
      if (!this.img) this.img = { ctrl, partes: [] };
      this.img.partes.push(carga);
      const mais = /(^|,)m=1(,|$)/.test(ctrl);
      if (!mais) {
        const { ctrl: c0, partes } = this.img;
        this.img = null;
        this.fimDaImagem(c0, partes.join(""));
      }
    }
  }

  private fimDaImagem(ctrl: string, b64: string) {
    const k = Object.fromEntries(ctrl.split(",").map((p) => p.split("=") as [string, string]));
    const w = Number(k.s);
    const h = Number(k.v);
    if (!w || !h || Number(k.f) !== 32) return;
    let bytes = Buffer.from(b64, "base64");
    if (k.o === "z") bytes = inflateSync(bytes);
    if (bytes.length !== w * h * 4) return;
    this.quadros++;
    this.ultimo = { w, h, rgba: bytes, seq: this.quadros };
    if (this.guardarTodos) this.todos.push({ t: performance.now(), q: this.ultimo });
  }

  /** Espera o app produzir pelo menos um quadro novo e ficar `quietoMs` sem outro. */
  async assentar(quietoMs = 400, limite = 8000) {
    const t0 = performance.now();
    let visto = -1;
    let desde = performance.now();
    while (performance.now() - t0 < limite) {
      if (this.quadros !== visto) {
        visto = this.quadros;
        desde = performance.now();
      } else if (this.quadros > 0 && performance.now() - desde > quietoMs) return;
      await Bun.sleep(20);
    }
    if (this.quadros === 0) throw new Error("nenhum quadro em " + limite + " ms");
  }

  png(caminho: string, corte?: { x: number; y: number; w: number; h: number }) {
    if (!this.ultimo) throw new Error("sem quadro");
    const { w, h, rgba } = this.ultimo;
    if (!corte) {
      writeFileSync(caminho, codificaPng(w, h, rgba));
      return { w, h };
    }
    const c = Buffer.alloc(corte.w * corte.h * 4);
    for (let y = 0; y < corte.h; y++) rgba.copy(c, y * corte.w * 4, ((corte.y + y) * w + corte.x) * 4, ((corte.y + y) * w + corte.x + corte.w) * 4);
    writeFileSync(caminho, codificaPng(corte.w, corte.h, c));
    return { w: corte.w, h: corte.h };
  }
  /** Aperta o botao (sem soltar) e solta depois: para fotografar o estado pressionado. */
  apertar(x: number, y: number) {
    this.mover(x, y);
    this.sgr(0, x, y, "M");
  }
  soltar(x: number, y: number) {
    this.sgr(0, x, y, "m");
  }

  /** Mouse em pixels da janela (modo 1016, SGR). b: 0 esquerdo, 35 so mover, 64/65 roda. */
  private sgr(b: number, x: number, y: number, final: "M" | "m") {
    this.term.write(`\x1b[<${b};${Math.round(x) + 1};${Math.round(y) + 1}${final}`);
  }
  mover(x: number, y: number) {
    this.sgr(35, x, y, "M");
  }
  async clicar(x: number, y: number) {
    this.mover(x, y);
    await Bun.sleep(120);
    this.sgr(0, x, y, "M");
    await Bun.sleep(120);
    this.sgr(0, x, y, "m");
    await Bun.sleep(120);
  }
  roda(x: number, y: number, dy: number) {
    this.mover(x, y);
    this.sgr(dy > 0 ? 65 : 64, x, y, "M"); // SGR: 64 = roda para cima, 65 = para baixo (dy > 0 desce o conteudo)
  }
  /** Teclado no protocolo do kitty com texto associado: CSI codigo ; modificadores ; texto u. */
  tecla(texto: string) {
    for (const ch of texto) {
      const cp = ch.codePointAt(0)!;
      this.term.write(`\x1b[${cp};1;${cp}u`);
    }
  }
  especial(codigo: number, mods = 1) {
    this.term.write(`\x1b[${codigo};${mods}u`);
  }

  async fechar() {
    try {
      this.term.write("\x03");
    } catch {}
    await Promise.race([this.proc.exited, Bun.sleep(1500)]);
    if (this.proc.exitCode === null) {
      this.proc.kill();
      await this.proc.exited;
    }
    try {
      this.term.close();
    } catch {}
  }
}
