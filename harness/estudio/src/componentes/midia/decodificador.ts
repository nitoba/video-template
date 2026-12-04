// Decodificador do player: ffmpeg -> quadros brutos em pipe -> um callback por quadro, no ritmo do arquivo.
// Medido em harness/experimentos/gpuix/README.md (teste 2): 30 fps sustentados, 0 quadro perdido, `setImagePixels`
// em 0,4 ms por quadro 960x540 em BGRA, e o quadro do seek idêntico byte a byte ao `select=eq(n,N)`.
// Só node:child_process, então roda no Bun (o app) e no Node (o vitest). Nada aqui conhece o GPUIX: quem recebe os
// pixels é o componente.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { rastrear } from "./registro-de-processos";

export type FormatoDePixel = "bgra" | "rgba";

export type TipoDeErroDeVideo = "arquivo-ausente" | "ilegivel" | "decodificacao";

/** O que o player mostra no estado "erro ao ler o vídeo": `message` é o título, `detalhe` a explicação curta. */
export class ErroDeVideo extends Error {
  constructor(
    readonly tipo: TipoDeErroDeVideo,
    mensagem: string,
    readonly detalhe: string,
    readonly quadro?: number,
  ) {
    super(mensagem);
    this.name = "ErroDeVideo";
  }
}

export interface InfoDoVideo {
  largura: number;
  altura: number;
  fps: number;
  /** Texto do ffprobe ("30/1"): o ffmpeg recebe o fps exato, sem arredondar 29,97. */
  fpsExato: string;
  quadros: number;
  duracao: number;
  temAudio: boolean;
}

function executar(comando: string, args: string[]): Promise<{ codigo: number | null; saida: Buffer; erro: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn(comando, args, { stdio: ["ignore", "pipe", "pipe"] });
    const saida: Buffer[] = [];
    let erro = "";
    p.stdout.on("data", (c: Buffer) => saida.push(c));
    p.stderr.on("data", (c: Buffer) => (erro += c.toString()));
    p.on("error", reject);
    p.on("close", (codigo) => resolve({ codigo, saida: Buffer.concat(saida), erro }));
  });
}

/** Lê o arquivo com o ffprobe. Falha com `ErroDeVideo` (`arquivo-ausente` ou `ilegivel`), nunca com erro solto. */
export async function sondar(caminho: string): Promise<InfoDoVideo> {
  if (!existsSync(caminho)) throw new ErroDeVideo("arquivo-ausente", `Não achei ${caminho}`, "O arquivo não existe. Renderize de novo.");
  let r;
  try {
    r = await executar("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate,nb_frames,duration", "-show_entries", "format=duration", "-of", "json", caminho]);
  } catch {
    throw new ErroDeVideo("ilegivel", "O ffprobe não abriu", "O ffmpeg não está instalado ou não está no PATH.");
  }
  const ultima = r.erro.trim().split("\n").at(-1) ?? "";
  if (r.codigo !== 0) throw new ErroDeVideo("ilegivel", `Não deu para ler ${caminho}`, `${ultima || "O arquivo não é um vídeo."} Renderize de novo.`);
  const j = JSON.parse(r.saida.toString()) as { streams?: { codec_type: string; width?: number; height?: number; r_frame_rate?: string; nb_frames?: string; duration?: string }[]; format?: { duration?: string } };
  const video = j.streams?.find((s) => s.codec_type === "video");
  if (!video?.width || !video.height) throw new ErroDeVideo("ilegivel", `Não deu para ler ${caminho}`, "O arquivo não tem imagem. Renderize de novo.");
  const fpsExato = video.r_frame_rate && video.r_frame_rate !== "0/0" ? video.r_frame_rate : "30/1";
  const [num, den] = fpsExato.split("/").map(Number) as [number, number];
  const fps = num / (den || 1);
  const duracao = Number(video.duration ?? j.format?.duration ?? 0);
  const quadros = Number(video.nb_frames) > 0 ? Number(video.nb_frames) : Math.round(duracao * fps);
  return { largura: video.width, altura: video.height, fps, fpsExato, quadros, duracao: quadros / fps, temAudio: j.streams?.some((s) => s.codec_type === "audio") ?? false };
}

/** Tamanho dos quadros que chegam ao `<img>`: no máximo `larguraMax`, proporção do vídeo, lados pares. */
export function dimensoesDeSaida(info: Pick<InfoDoVideo, "largura" | "altura">, larguraMax: number): { largura: number; altura: number } {
  const par = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const largura = par(Math.min(larguraMax, info.largura));
  return { largura, altura: par((largura * info.altura) / info.largura) };
}

/** Segundo em que o ffmpeg deve começar para o primeiro quadro ser o `quadro`: meio quadro antes, para o arredondamento nunca pular. */
export const inicioDoQuadro = (quadro: number, fps: number): number => Math.max(0, (quadro - 0.5) / fps);

export interface OpcoesDoDecodificador {
  /** Largura máxima do quadro entregue (960 no spike). */
  largura?: number;
  /** `bgra` é a ordem nativa do GPUI e dispensa a troca de bytes no `setImagePixels`. */
  formato?: FormatoDePixel;
  /** Recebe os pixels do quadro `quadro` (número no arquivo). O buffer é reaproveitado: use e não guarde. */
  aoQuadro: (pixels: Buffer, quadro: number) => void;
  aoErro: (erro: ErroDeVideo) => void;
  /** O último quadro do arquivo foi exibido. */
  aoFim?: (quadro: number) => void;
}

export interface EstatisticaDeExibicao {
  exibidos: number;
  /** Quadros que o relógio já tinha passado quando chegaram a ser exibidos. */
  descartados: number;
  /** Exibidos com atraso maior que um período. */
  atrasados: number;
  /** Instantes em que o relógio pediu um quadro e o ffmpeg ainda não tinha entregue. */
  vazios: number;
  /** Instante real da exibição menos o instante ideal, em ms. */
  atrasoMs: number[];
}

const novaEstatistica = (): EstatisticaDeExibicao => ({ exibidos: 0, descartados: 0, atrasados: 0, vazios: 0, atrasoMs: [] });

export class Decodificador {
  readonly largura: number;
  readonly altura: number;
  readonly bytesPorQuadro: number;
  estatistica = novaEstatistica();
  /** Quanto o último seek levou até o primeiro quadro pronto, em ms. */
  ultimaBuscaMs = NaN;

  private geracao = 0;
  private proc: ChildProcess | null = null;
  private ultimo = 0;
  private inicioMs = 0;
  private quadroInicial = 0;
  private readonly formato: FormatoDePixel;
  private readonly periodo: number;

  constructor(
    private readonly caminho: string,
    readonly info: InfoDoVideo,
    private readonly o: OpcoesDoDecodificador,
  ) {
    const d = dimensoesDeSaida(info, o.largura ?? 960);
    this.largura = d.largura;
    this.altura = d.altura;
    this.bytesPorQuadro = d.largura * d.altura * 4;
    this.formato = o.formato ?? "bgra";
    this.periodo = 1000 / info.fps;
  }

  /** O quadro exibido por último. */
  get quadroAtual(): number {
    return this.ultimo;
  }

  /** Quadro que o relógio de exibição pede agora (só vale tocando). */
  quadroDoRelogio(): number {
    return this.quadroInicial + Math.max(0, Math.floor((performance.now() - this.inicioMs) / this.periodo));
  }

  /** O relógio de exibição em segundos (contínuo, sem arredondar para o quadro): é com ele que se compara o áudio. */
  posicaoDoRelogio(): number {
    return this.quadroInicial / this.info.fps + Math.max(0, performance.now() - this.inicioMs) / 1000;
  }

  /** Empurra o relógio de exibição (a correção da deriva do áudio): `ms` positivo adianta o vídeo. */
  ajustarRelogio(ms: number): void {
    this.inicioMs -= ms;
  }

  private argumentos(quadro: number, extra: string[]): string[] {
    return [
      "-v", "error", "-nostdin",
      ...(quadro > 0 ? ["-ss", inicioDoQuadro(quadro, this.info.fps).toFixed(4)] : []),
      "-i", this.caminho, "-an",
      "-vf", `scale=${this.largura}:${this.altura}:flags=bilinear`,
      ...extra,
      "-f", "rawvideo", "-pix_fmt", this.formato, "-",
    ];
  }

  /** Mata o ffmpeg do momento e invalida o laço de exibição. Devolve o quadro em que parou. */
  pausar(): number {
    this.geracao++;
    try {
      this.proc?.kill("SIGKILL");
    } catch {}
    this.proc = null;
    return this.ultimo;
  }

  /** Para tudo. O decodificador não serve mais depois. */
  fechar(): void {
    this.pausar();
  }

  /**
   * Entrega o quadro exato `quadro` (um ffmpeg de um quadro só). Devolve a latência em ms até o quadro estar pronto,
   * ou `null` se outro pedido passou na frente (arrastar a linha do tempo manda muitos pedidos: só o último vale).
   */
  async buscar(quadro: number): Promise<number | null> {
    this.pausar();
    const minha = this.geracao;
    const alvo = Math.min(Math.max(0, quadro), Math.max(0, this.info.quadros - 1));
    const t0 = performance.now();
    const proc = rastrear(spawn("ffmpeg", this.argumentos(alvo, ["-frames:v", "1"]), { stdio: ["ignore", "pipe", "pipe"] }));
    this.proc = proc;
    const pedacos: Buffer[] = [];
    let tamanho = 0;
    let erro = "";
    proc.stdout!.on("data", (c: Buffer) => {
      pedacos.push(c);
      tamanho += c.length;
    });
    proc.stderr!.on("data", (c: Buffer) => (erro += c.toString()));
    await new Promise<void>((resolve) => proc.on("close", () => resolve()));
    if (minha !== this.geracao) return null;
    this.proc = null;
    if (tamanho < this.bytesPorQuadro) {
      this.o.aoErro(new ErroDeVideo("decodificacao", `O ffmpeg parou no quadro ${alvo}`, `${erro.trim().split("\n").at(-1) || "O arquivo parece cortado."} Renderize de novo.`, alvo));
      return null;
    }
    this.ultimaBuscaMs = performance.now() - t0;
    this.ultimo = alvo;
    this.o.aoQuadro(Buffer.concat(pedacos, this.bytesPorQuadro), alvo);
    return this.ultimaBuscaMs;
  }

  /**
   * Toca a partir de `quadro`, no ritmo do arquivo. O relógio nasce no primeiro quadro pronto, ou em `inicioFixoMs`
   * (instante `performance.now()` em que `quadro` deve aparecer: é o que o áudio manda).
   * Resolve quando o primeiro quadro foi exibido.
   */
  async tocar(quadro: number, opcoes: { inicioFixoMs?: number } = {}): Promise<void> {
    this.pausar();
    const minha = this.geracao;
    const alvo = Math.min(Math.max(0, quadro), Math.max(0, this.info.quadros - 1));
    this.estatistica = novaEstatistica();
    const proc = rastrear(spawn("ffmpeg", this.argumentos(alvo, ["-r", this.info.fpsExato]), { stdio: ["ignore", "pipe", "pipe"] }));
    this.proc = proc;
    const { bytesPorQuadro: BYTES } = this;
    const livres: Buffer[] = []; // 2 MB novos por quadro (62 MB/s) fazem o GC parar o laço: reaproveita
    const novo = () => livres.pop() ?? Buffer.allocUnsafe(BYTES);
    let atual = novo();
    let preenchido = 0;
    let indice = 0;
    const fila: { buf: Buffer; idx: number }[] = [];
    let fim = false;
    let erro = "";
    proc.stderr!.on("data", (c: Buffer) => (erro += c.toString()));
    proc.stdout!.on("data", (valor: Buffer) => {
      let off = 0;
      while (off < valor.length) {
        const n = Math.min(BYTES - preenchido, valor.length - off);
        valor.copy(atual, preenchido, off, off + n);
        preenchido += n;
        off += n;
        if (preenchido === BYTES) {
          // O `-r` repete o último quadro até a duração do contêiner: o que passa de `quadros` não é do arquivo.
          if (alvo + indice < this.info.quadros) fila.push({ buf: atual, idx: indice++ });
          atual = novo();
          preenchido = 0;
        }
      }
      // contrapressão: o pipe do ffmpeg segura o resto enquanto a fila está cheia
      if (fila.length > 6) proc.stdout!.pause();
    });
    proc.on("close", () => (fim = true));

    let exibiuOPrimeiro = false;
    const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    while (!fila.length && !fim && minha === this.geracao) await esperar(1);
    if (minha !== this.geracao) return;
    if (!fila.length) {
      this.proc = null;
      this.o.aoErro(new ErroDeVideo("decodificacao", `O ffmpeg parou no quadro ${alvo}`, `${erro.trim().split("\n").at(-1) || "O arquivo parece cortado."} Renderize de novo.`, alvo));
      return;
    }
    this.quadroInicial = alvo;
    this.inicioMs = opcoes.inicioFixoMs ?? performance.now();
    void (async () => {
      while (minha === this.geracao) {
        const agora = performance.now();
        const alvoIdx = Math.floor((agora - this.inicioMs) / this.periodo);
        while (fila.length > 1 && fila[0]!.idx < alvoIdx) {
          livres.push(fila.shift()!.buf);
          this.estatistica.descartados++;
        }
        const f = fila[0];
        let proximo = agora + 1;
        if (f && f.idx <= alvoIdx) {
          fila.shift();
          const ideal = this.inicioMs + f.idx * this.periodo;
          const t = performance.now();
          this.ultimo = alvo + f.idx;
          this.o.aoQuadro(f.buf, alvo + f.idx);
          exibiuOPrimeiro = true;
          this.estatistica.exibidos++;
          const atraso = t - ideal;
          this.estatistica.atrasoMs.push(atraso);
          if (atraso > this.periodo) this.estatistica.atrasados++;
          livres.push(f.buf);
          if (fila.length <= 3) proc.stdout!.resume();
          proximo = this.inicioMs + (f.idx + 1) * this.periodo;
        } else if (f) {
          proximo = this.inicioMs + f.idx * this.periodo; // acordou cedo: espera a hora do quadro
        } else if (fim) {
          const entregues = alvo + indice;
          if (entregues < this.info.quadros - 2) {
            this.o.aoErro(new ErroDeVideo("decodificacao", `O ffmpeg parou no quadro ${entregues}`, "O arquivo está cortado. Renderize de novo.", entregues));
          } else {
            this.o.aoFim?.(this.ultimo);
          }
          this.pausar();
          break;
        } else {
          // Fila vazia: o próximo quadro só chega num evento do pipe, que roda fora das microtarefas. Ceder só por
          // `await Promise.resolve()` (o fim do laço) nunca o deixa chegar e o laço gira para sempre com o app congelado.
          this.estatistica.vazios++;
          proc.stdout!.resume();
          await esperar(1);
          continue;
        }
        // O setTimeout acorda até 0,4 ms antes: dorme até 1 ms antes e cede o laço até a hora, senão perde ~4% dos quadros.
        const falta = proximo - performance.now() - 1;
        if (falta > 0) await esperar(falta);
        while (performance.now() < proximo && minha === this.geracao) await Promise.resolve();
      }
    })();
    while (!exibiuOPrimeiro && minha === this.geracao) await esperar(1);
  }
}
