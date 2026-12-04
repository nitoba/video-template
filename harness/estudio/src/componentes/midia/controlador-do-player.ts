// O estado do player de arquivo: abre o vídeo, decodifica, toca, pausa, busca e, se pedido, toca o áudio e o corrige.
// Sem React nem GPUIX (quem pinta é o `pintar` que o componente passa), então o vitest o exercita com o arquivo real.
//
// Estados: pausado, tocando, buscando (abrindo, ou o seek demorou: véu na imagem), sem-render (arquivo ausente), erro.
import { createHash } from "node:crypto";
import { AudioDoPlayer } from "./audio";
import { Decodificador, ErroDeVideo, sondar, type InfoDoVideo } from "./decodificador";
import { RelogioDeQuadro } from "./fonte-de-quadro";
import type { EstadoDoPlayer, ErroDoPlayer } from "./tipos";

export interface OpcoesDoControlador {
  caminho: string;
  /** Recebe cada quadro. Só use durante a chamada: o buffer é reaproveitado. */
  pintar: (pixels: Buffer, largura: number, altura: number) => void;
  /** Toca o som pelo ffplay. Padrão: sim. */
  audio?: boolean;
  /** De 0 a 100, o `-volume` do ffplay. Padrão 100. */
  volume?: number;
  /** Largura dos quadros que chegam ao `<img>`. Padrão 960. */
  larguraDoQuadro?: number;
  /** O seek que passa deste tempo (ms) mostra o véu de carregando. Padrão 150: antes disso o quadro troca limpo. */
  veuAposMs?: number;
  /** Guarda o MD5 do quadro entregue por cada `buscar` (a verificação compara com o ffmpeg). Custa ~4 ms por seek. */
  medirBusca?: boolean;
}

export interface Instantaneo {
  estado: EstadoDoPlayer;
  erro: ErroDoPlayer | null;
  info: InfoDoVideo | null;
  mudo: boolean;
  /** O áudio está tocando junto (o ffplay subiu e o vídeo segue o relógio dele). */
  comAudio: boolean;
}

/** Quanto o vídeo é agendado à frente do primeiro relógio do áudio (o ffmpeg leva ~100 ms para o primeiro quadro). */
const FOLGA_DO_AUDIO_S = 0.3;
/** Deslocamento áudio menos vídeo, em ms, acima do qual o relógio do vídeo é empurrado. */
const TOLERANCIA_DA_DERIVA_MS = 20;

export class ControladorDoPlayer {
  readonly quadro = new RelogioDeQuadro();
  private atual: Instantaneo = { estado: "buscando", erro: null, info: null, mudo: false, comAudio: false };
  private ouvintes = new Set<() => void>();
  private dec: Decodificador | null = null;
  private audio: AudioDoPlayer | null = null;
  private volume: number;
  private geracao = 0;
  private ultimaCorrecao = 0;
  /** Medidas da última exibição: o que o verificador de janela lê. */
  readonly medidas = { quadrosPintados: 0, ultimoSeekMs: NaN, ultimoOffsetDoAudioMs: NaN, md5DoUltimoSeek: "" as string, quadroDoUltimoSeek: -1 };
  private querHash = false;

  constructor(private readonly o: OpcoesDoControlador) {
    this.volume = o.volume ?? 100;
    this.atual = { ...this.atual, mudo: o.audio === false };
  }

  ler = (): Instantaneo => this.atual;
  assinar = (aoMudar: () => void): (() => void) => {
    this.ouvintes.add(aoMudar);
    return () => this.ouvintes.delete(aoMudar);
  };

  private mudar(parcial: Partial<Instantaneo>): void {
    this.atual = { ...this.atual, ...parcial };
    for (const o of this.ouvintes) o();
  }

  get estatistica() {
    return this.dec?.estatistica;
  }

  /** Abre o arquivo e pinta o primeiro quadro. */
  async abrir(): Promise<void> {
    try {
      const info = await sondar(this.o.caminho);
      this.dec = new Decodificador(this.o.caminho, info, {
        largura: this.o.larguraDoQuadro,
        formato: "bgra",
        aoQuadro: (pixels, q) => {
          this.medidas.quadrosPintados++;
          if (this.querHash) {
            this.querHash = false;
            this.medidas.md5DoUltimoSeek = createHash("md5").update(pixels).digest("hex");
            this.medidas.quadroDoUltimoSeek = q;
          }
          this.o.pintar(pixels, this.dec!.largura, this.dec!.altura);
          this.quadro.definir(q);
        },
        aoErro: (e) => this.falhar(e),
        aoFim: () => {
          this.audio?.parar();
          this.mudar({ estado: "pausado", comAudio: false });
        },
      });
      if (this.o.audio !== false && info.temAudio) this.audio = new AudioDoPlayer(this.o.caminho);
      this.mudar({ info, erro: null });
      await this.dec.buscar(0);
      if (this.atual.estado === "buscando") this.mudar({ estado: "pausado" });
    } catch (e) {
      this.falhar(e instanceof ErroDeVideo ? e : new ErroDeVideo("ilegivel", `Não deu para ler ${this.o.caminho}`, e instanceof Error ? e.message : String(e)));
    }
  }

  private falhar(e: ErroDeVideo): void {
    this.dec?.pausar();
    this.audio?.parar();
    if (e.tipo === "arquivo-ausente") this.mudar({ estado: "sem-render", erro: { titulo: e.message, detalhe: e.detalhe }, comAudio: false });
    else this.mudar({ estado: "erro", erro: { titulo: e.tipo === "decodificacao" ? `Não deu para ler ${this.o.caminho}` : e.message, detalhe: e.tipo === "decodificacao" ? `${e.message}. ${e.detalhe}` : e.detalhe }, comAudio: false });
  }

  private pronto(): boolean {
    return this.dec !== null && (this.atual.estado === "pausado" || this.atual.estado === "tocando" || this.atual.estado === "buscando");
  }

  /** Toca a partir do quadro atual (do começo, se já estava no fim). */
  async tocar(): Promise<void> {
    if (!this.pronto() || !this.dec) return;
    const { quadros } = this.dec.info;
    const q = this.quadro.ler();
    await this.iniciar(q >= quadros - 1 ? 0 : q);
  }

  private async iniciar(quadro: number): Promise<void> {
    const dec = this.dec!;
    const minha = ++this.geracao;
    this.mudar({ estado: "tocando" });
    const { fps } = dec.info;
    if (!this.atual.mudo && this.audio && (await this.audio.preparar())) {
      if (minha !== this.geracao) return;
      const a = await this.audio.iniciar(quadro / fps, this.volume, (pos, agora) => this.corrigir(dec, pos, agora));
      if (minha !== this.geracao) return;
      if (a) {
        // O áudio manda: o vídeo entra FOLGA à frente do relógio dele e o relógio do vídeo nasce na hora certa.
        const alvo = Math.min(Math.ceil((a.posicao + FOLGA_DO_AUDIO_S) * fps), dec.info.quadros - 1);
        this.mudar({ comAudio: true });
        await dec.tocar(alvo, { inicioFixoMs: a.instanteMs + (alvo / fps - a.posicao) * 1000 });
        return;
      }
    }
    this.mudar({ comAudio: false });
    await dec.tocar(quadro);
  }

  private corrigir(dec: Decodificador, posicaoDoAudio: number, agora: number): void {
    if (agora - this.ultimaCorrecao < 500 || this.atual.estado !== "tocando") return;
    this.ultimaCorrecao = agora;
    const posDoVideo = dec.posicaoDoRelogio();
    const offset = (posicaoDoAudio - posDoVideo) * 1000;
    this.medidas.ultimoOffsetDoAudioMs = offset;
    if (Math.abs(offset) > TOLERANCIA_DA_DERIVA_MS) dec.ajustarRelogio(offset);
  }

  pausar(): void {
    if (!this.dec) return;
    this.geracao++;
    this.dec.pausar();
    this.audio?.parar();
    if (this.atual.estado === "tocando" || this.atual.estado === "buscando") this.mudar({ estado: "pausado", comAudio: false });
  }

  async alternar(): Promise<void> {
    if (this.atual.estado === "tocando") this.pausar();
    else await this.tocar();
  }

  /** Vai ao quadro `quadro`. O cursor da linha do tempo pula na hora; a imagem chega quando o quadro estiver pronto. */
  async buscar(quadro: number): Promise<void> {
    if (!this.dec || !this.pronto()) return;
    const alvo = Math.min(Math.max(0, Math.round(quadro)), this.dec.info.quadros - 1);
    this.quadro.definir(alvo);
    if (this.atual.estado === "tocando") {
      await this.iniciar(alvo);
      return;
    }
    const minha = ++this.geracao;
    this.querHash = this.o.medirBusca === true;
    const veu = setTimeout(() => minha === this.geracao && this.mudar({ estado: "buscando" }), this.o.veuAposMs ?? 150);
    const ms = await this.dec.buscar(alvo);
    clearTimeout(veu);
    if (minha !== this.geracao) return;
    if (ms !== null) this.medidas.ultimoSeekMs = ms;
    if (this.atual.estado === "buscando") this.mudar({ estado: "pausado" });
  }

  async andar(passo: number): Promise<void> {
    await this.buscar(this.quadro.ler() + passo);
  }

  /** Muda o som. Tocando, recomeça do quadro atual (o ffplay não tem controle de volume por fora). */
  async mudarSom(opcoes: { mudo?: boolean; volume?: number }): Promise<void> {
    if (opcoes.volume !== undefined) this.volume = opcoes.volume;
    if (opcoes.mudo !== undefined) this.mudar({ mudo: opcoes.mudo });
    if (this.atual.estado === "tocando") await this.iniciar(this.dec?.quadroAtual ?? this.quadro.ler());
  }

  fechar(): void {
    this.geracao++;
    this.dec?.fechar();
    this.audio?.fechar();
    this.dec = null;
    this.audio = null;
    this.ouvintes.clear();
  }
}
