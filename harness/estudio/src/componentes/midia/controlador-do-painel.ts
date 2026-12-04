// O estado do painel do produto: abre o navegador, liga a transmissão ao painel, guarda os bloqueios e as capturas e
// converte cada falha num estado que o painel sabe mostrar. Sem React nem GPUIX (quem pinta é o `pintar`), mas só roda
// no Bun, porque o navegador é o Bun.WebView.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { baixarNavegador, localizarChrome, progressoDaLinha } from "../../../../navegador/chrome";
import { ErroDoNavegador, NavegadorDoProduto } from "../../../../navegador/bun/navegador";
import { normalizarUrl, urlParaMostrar, type Bloqueio } from "../../../../navegador/bloqueio";
import type { CapturaDeTela, FaseDoPainel } from "./tipos";

export type { FaseDoPainel };

export interface InstantaneoDoPainel {
  fase: FaseDoPainel;
  /** O endereço como o painel mostra (sem o esquema). */
  url: string;
  modoCaptura: boolean;
  /** Quadros por segundo que chegaram no último segundo. */
  qps: number;
  /** A última escrita bloqueada. */
  ultimoBloqueio: Bloqueio | null;
  totalDeBloqueios: number;
  /** A página pede o código de verificação (2FA). */
  pedeCodigo: boolean;
  /** "pi capturando 3 de 6": a captura em curso, ou `null`. */
  capturando: { atual: number; total: number; nome: string } | null;
  capturas: CapturaDeTela[];
  progressoDoDownload: number | null;
  /** O texto de um erro que o estado não explica sozinho. */
  mensagem: string | null;
}

export interface OpcoesDoPainel {
  url: string;
  /** Recebe cada quadro JPEG da página. */
  pintar: (jpeg: Buffer) => void;
  perfil?: string;
  chrome?: string;
  /** Pasta onde as capturas (PNG 2x) são gravadas. Padrão: uma pasta temporária. */
  pastaDeCapturas?: string;
  /** Quanto esperar a página assentar entre uma captura e outra, em ms. Padrão 400. */
  respiroDaCapturaMs?: number;
}

export class ControladorDoPainel {
  private atual: InstantaneoDoPainel;
  private ouvintes = new Set<() => void>();
  private nav: NavegadorDoProduto | null = null;
  private geracao = 0;
  private quadrosNoSegundo = 0;
  private relogioDeQps: ReturnType<typeof setInterval> | null = null;
  private pararAsCapturas = false;
  private vigiaDoCodigo: ReturnType<typeof setInterval> | null = null;
  private readonly pasta: string;

  constructor(private readonly o: OpcoesDoPainel) {
    this.atual = { fase: "nunca-aberto", url: urlParaMostrar(o.url), modoCaptura: true, qps: 0, ultimoBloqueio: null, totalDeBloqueios: 0, pedeCodigo: false, capturando: null, capturas: [], progressoDoDownload: null, mensagem: null };
    this.pasta = o.pastaDeCapturas ?? join(tmpdir(), `estudio-capturas-${process.pid}`);
  }

  ler = (): InstantaneoDoPainel => this.atual;
  assinar = (aoMudar: () => void): (() => void) => {
    this.ouvintes.add(aoMudar);
    return () => this.ouvintes.delete(aoMudar);
  };
  private mudar(p: Partial<InstantaneoDoPainel>): void {
    this.atual = { ...this.atual, ...p };
    for (const o of this.ouvintes) o();
  }

  get navegador(): NavegadorDoProduto | null {
    return this.nav;
  }

  /** Abre o navegador no endereço. Sem o navegador, é `navegador-ausente`; com o servidor fora, `servidor-fora`. */
  async abrir(url: string = this.o.url): Promise<void> {
    const minha = ++this.geracao;
    await this.desligar();
    this.mudar({ fase: "abrindo", url: urlParaMostrar(url), mensagem: null, pedeCodigo: false });
    if (!(this.o.chrome ?? localizarChrome())) return this.mudar({ fase: "navegador-ausente" });
    try {
      const n = await NavegadorDoProduto.abrir({
        url: normalizarUrl(url),
        perfil: this.o.perfil,
        chrome: this.o.chrome,
        modoCaptura: this.atual.modoCaptura,
        aoQuadro: (jpeg) => {
          this.quadrosNoSegundo++;
          this.o.pintar(jpeg);
        },
        aoBloquear: (b) => this.mudar({ ultimoBloqueio: b, totalDeBloqueios: this.atual.totalDeBloqueios + 1 }),
        aoNavegar: (u) => minha === this.geracao && this.mudar({ url: urlParaMostrar(u) }),
        aoTravar: (motivo) => {
          if (minha !== this.geracao) return;
          this.desligarTimers();
          this.mudar({ fase: "travou", mensagem: motivo, qps: 0, capturando: null });
        },
      });
      if (minha !== this.geracao) {
        await n.fechar();
        return;
      }
      this.nav = n;
      this.mudar({ fase: "ao-vivo" });
      this.relogioDeQps = setInterval(() => {
        this.mudar({ qps: this.quadrosNoSegundo });
        this.quadrosNoSegundo = 0;
      }, 1000);
      this.vigiaDoCodigo = setInterval(() => {
        void n.pedeCodigo().then((p) => minha === this.geracao && p !== this.atual.pedeCodigo && this.mudar({ pedeCodigo: p }), () => {});
      }, 1500);
    } catch (e) {
      if (minha !== this.geracao) return;
      if (e instanceof ErroDoNavegador) this.mudar({ fase: e.tipo === "servidor-fora" ? "servidor-fora" : e.tipo === "navegador-ausente" ? "navegador-ausente" : e.tipo === "travou" ? "travou" : "erro", mensagem: e.message });
      else this.mudar({ fase: "erro", mensagem: e instanceof Error ? e.message : String(e) });
    }
  }

  /** Baixa o navegador do Remotion e abre o produto. Só roda quando o usuário clica em "Baixar navegador". */
  async baixar(): Promise<void> {
    this.mudar({ fase: "baixando", progressoDoDownload: 0, mensagem: null });
    try {
      await baixarNavegador((linha) => {
        const p = progressoDaLinha(linha);
        if (p !== null) this.mudar({ progressoDoDownload: p });
      });
    } catch (e) {
      return this.mudar({ fase: "navegador-ausente", progressoDoDownload: null, mensagem: e instanceof Error ? e.message : String(e) });
    }
    this.mudar({ progressoDoDownload: null });
    await this.abrir();
  }

  async navegar(url: string): Promise<void> {
    if (!this.nav) return;
    this.mudar({ url: urlParaMostrar(url), pedeCodigo: false });
    const erro = await this.nav.navegar(url);
    if (erro && /ERR_CONNECTION|ERR_NAME|ERR_ADDRESS/.test(erro)) this.mudar({ fase: "servidor-fora", mensagem: erro });
  }
  voltar = () => void this.nav?.voltar();
  recarregar = () => void this.nav?.recarregar();
  clicar = (x: number, y: number) => void this.nav?.clicar(x, y).catch(() => {});
  tecla = (nome: string, caractere?: string) => void this.nav?.tecla(nome, caractere).catch(() => {});
  digitar = (texto: string) => void this.nav?.digitar(texto).catch(() => {});

  async definirModoCaptura(ligado: boolean): Promise<void> {
    this.mudar({ modoCaptura: ligado });
    await this.nav?.definirModoCaptura(ligado);
  }

  /**
   * Captura as telas, uma a uma, em PNG 2x, com o véu "pi capturando n de N". `nomes` são os nomes dos arquivos
   * (sem extensão); para entre duas se `pararCaptura()` for chamado. Devolve os caminhos gravados.
   */
  async capturarTelas(nomes: string[]): Promise<string[]> {
    const gravados: string[] = [];
    if (!this.nav) return gravados;
    this.pararAsCapturas = false;
    mkdirSync(this.pasta, { recursive: true });
    for (const [i, nome] of nomes.entries()) {
      if (this.pararAsCapturas) break;
      this.mudar({ capturando: { atual: i + 1, total: nomes.length, nome } });
      await new Promise((r) => setTimeout(r, this.o.respiroDaCapturaMs ?? 400));
      const png = await this.nav.capturar();
      const caminho = join(this.pasta, `${nome}.png`);
      writeFileSync(caminho, png);
      gravados.push(caminho);
      this.mudar({ capturas: [...this.atual.capturas.filter((c) => c.id !== nome), { id: nome, legenda: nome, imagem: caminho }] });
    }
    this.mudar({ capturando: null });
    return gravados;
  }

  pararCaptura(): void {
    this.pararAsCapturas = true;
  }

  /** O véu "pi capturando 3 de 6" enquanto a ferramenta `tela_capturar` do pi usa este navegador; `null` o tira. */
  marcarCaptura = (c: { atual: number; total: number; nome: string } | null): void => this.mudar({ capturando: c });

  private desligarTimers(): void {
    if (this.relogioDeQps) clearInterval(this.relogioDeQps);
    if (this.vigiaDoCodigo) clearInterval(this.vigiaDoCodigo);
    this.relogioDeQps = this.vigiaDoCodigo = null;
  }

  private async desligar(): Promise<void> {
    this.desligarTimers();
    const n = this.nav;
    this.nav = null;
    await n?.fechar();
  }

  /** Fecha o navegador do jeito que guarda o perfil. */
  async fechar(): Promise<void> {
    this.geracao++;
    this.ouvintes.clear();
    await this.desligar();
  }
}
