// O navegador do painel do produto: Bun.WebView com o chrome-headless-shell do Remotion, transmitindo a página como
// quadros JPEG para o `<img>` do painel e recebendo de volta só clique e texto. Regras medidas em
// harness/experimentos/bun-webview/README.md:
//   - um `cdp()` em voo por view: toda chamada (inclusive o ack de cada quadro) passa pela fila serial;
//   - 2x: `Emulation.setDeviceMetricsOverride` com dpr 2, e a captura sai com o dobro de pixels (2880x1800);
//   - o modo captura bloqueia escrita com `Fetch.requestPaused` (cobre fetch, XHR, sendBeacon e formulário);
//   - perfil persistente: o Chrome só grava em disco depois de segundos, e a saída normal do Bun o mata com SIGKILL e
//     perde cookie e localStorage. Fechar é `Browser.close` e esperar o processo sumir.
// Só roda no Bun (usa Bun.WebView). Os estados de erro viram `ErroDoNavegador` com um tipo, nunca um erro solto.
import { readdirSync, readFileSync } from "node:fs";
import { criarBloqueio, decidir, normalizarUrl, registrar, type Bloqueio, type LiberacaoDeEscrita } from "../bloqueio";
import { localizarChrome, perfilPadrao } from "../chrome";
import { criarFilaCdp, type FilaCdp } from "../fila-cdp";

export type TipoDeErroDoNavegador = "navegador-ausente" | "servidor-fora" | "travou" | "erro";

export class ErroDoNavegador extends Error {
  constructor(
    readonly tipo: TipoDeErroDoNavegador,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroDoNavegador";
  }
}

export interface OpcoesDoNavegador {
  /** Endereço da página, com ou sem esquema. */
  url: string;
  /** Tamanho da página em px CSS. Padrão 1440x900, como o produto é visto no desktop. */
  largura?: number;
  altura?: number;
  /** Escala da captura: 2 dá o dobro de pixels. Padrão 2. */
  escala?: number;
  /** Quadros ao vivo (JPEG). O ack só sai depois que a função volta: é a contrapressão. Sem ele não há transmissão (o headless da captura). */
  aoQuadro?: (jpeg: Buffer) => void | Promise<void>;
  /** Uma escrita foi bloqueada pelo modo captura. */
  aoBloquear?: (b: Bloqueio) => void;
  aoNavegar?: (url: string, titulo: string) => void;
  /** O navegador parou (o processo morreu ou o pipe fechou). Chega uma vez só. */
  aoTravar?: (motivo: string) => void;
  /** Modo captura ligado desde o início. Padrão: sim (o que bloqueia é o padrão seguro). */
  modoCaptura?: boolean;
  /** Pasta do perfil (cookies, login). Padrão: `perfilPadrao()`. */
  perfil?: string;
  /** Executável do navegador. Padrão: o do Remotion. */
  chrome?: string;
  /** Qualidade do JPEG do transmissão, 1 a 100. Padrão 70. */
  qualidade?: number;
}

/** Espera de uma sondagem do servidor antes de abrir o navegador. */
const ESPERA_DA_SONDAGEM_MS = 3000;

/** O servidor do produto responde? Qualquer resposta HTTP vale (404 inclusive): o que importa é a conexão. */
export async function servidorResponde(url: string, espera = ESPERA_DA_SONDAGEM_MS): Promise<boolean> {
  try {
    await fetch(url, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(espera) });
    return true;
  } catch {
    return false;
  }
}

const TECLAS_ESPECIAIS: Record<string, { key: string; code: string; vk: number; texto?: string }> = {
  enter: { key: "Enter", code: "Enter", vk: 13, texto: "\r" },
  backspace: { key: "Backspace", code: "Backspace", vk: 8 },
  tab: { key: "Tab", code: "Tab", vk: 9 },
  delete: { key: "Delete", code: "Delete", vk: 46 },
  escape: { key: "Escape", code: "Escape", vk: 27 },
  left: { key: "ArrowLeft", code: "ArrowLeft", vk: 37 },
  up: { key: "ArrowUp", code: "ArrowUp", vk: 38 },
  right: { key: "ArrowRight", code: "ArrowRight", vk: 39 },
  down: { key: "ArrowDown", code: "ArrowDown", vk: 40 },
  home: { key: "Home", code: "Home", vk: 36 },
  end: { key: "End", code: "End", vk: 35 },
};

/** A tecla do GPUIX ("enter", "left", "a") com o texto que ela produz, para o que o CDP precisa. */
export function teclaParaCdp(tecla: string, texto?: string): { tipo: "especial"; key: string; code: string; vk: number; texto?: string } | { tipo: "texto"; texto: string } | null {
  const e = TECLAS_ESPECIAIS[tecla.toLowerCase()];
  if (e) return { tipo: "especial", key: e.key, code: e.code, vk: e.vk, texto: e.texto };
  if (tecla.toLowerCase() === "space") return { tipo: "texto", texto: " " };
  if (texto && [...texto].length === 1 && texto >= " ") return { tipo: "texto", texto };
  return null;
}

// ---------------------------------------------------------------- /proc (só Linux)

function listaProcessos() {
  const out: { pid: number; ppid: number; cmd: string }[] = [];
  let nomes: string[];
  try {
    nomes = readdirSync("/proc");
  } catch {
    return out;
  }
  for (const nome of nomes) {
    if (!/^\d+$/.test(nome)) continue;
    try {
      const stat = readFileSync(`/proc/${nome}/stat`, "utf8");
      const ppid = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
      out.push({ pid: Number(nome), ppid, cmd: readFileSync(`/proc/${nome}/cmdline`, "utf8").replaceAll("\0", " ") });
    } catch {}
  }
  return out;
}

/** Processos do Chrome deste processo (o principal e os filhos). Vazio onde não há /proc. */
export function processosDoChrome(): number[] {
  const todos = listaProcessos();
  const filhos = new Set<number>([process.pid]);
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const p of todos) if (!filhos.has(p.pid) && filhos.has(p.ppid)) (filhos.add(p.pid), (mudou = true));
  }
  const principal = todos.find((p) => filhos.has(p.pid) && p.cmd.includes("--remote-debugging-pipe"));
  const dir = principal?.cmd.match(/--user-data-dir=(\S+)/)?.[1];
  return todos.filter((p) => (filhos.has(p.pid) && p.pid !== process.pid) || (dir && p.cmd.includes(dir))).map((p) => p.pid);
}

/** O pid do processo principal do Chrome deste processo, ou `null`. */
export function pidPrincipalDoChrome(): number | null {
  const todos = listaProcessos();
  const meus = new Set(processosDoChrome());
  return todos.find((p) => meus.has(p.pid) && p.cmd.includes("--remote-debugging-pipe") && !p.cmd.includes("--type="))?.pid ?? null;
}

const dorme = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const PADRAO_DE_TRAVA = /closed the pipe|webview closed|target closed|session closed|ERR_INVALID_STATE|chrome process|spawn chrome/i;

export class NavegadorDoProduto {
  /** Escritas que o modo captura barrou, as mais recentes por último. */
  bloqueios: Bloqueio[] = [];
  quadrosRecebidos = 0;
  largura: number;
  altura: number;
  escala: number;

  private view!: Bun.WebView;
  private cdp!: FilaCdp;
  private captura: boolean;
  private liberacao: LiberacaoDeEscrita | null = null;
  private travado = false;
  private fechado = false;
  private vigia: ReturnType<typeof setInterval> | null = null;

  private constructor(private readonly o: OpcoesDoNavegador) {
    this.largura = o.largura ?? 1440;
    this.altura = o.altura ?? 900;
    this.escala = o.escala ?? 2;
    this.captura = o.modoCaptura ?? true;
  }

  /**
   * Abre o navegador na página. Falha com `ErroDoNavegador`: `navegador-ausente` (nada para baixar ainda),
   * `servidor-fora` (a sondagem não conectou: o Chrome nem sobe) ou `erro`.
   */
  static async abrir(o: OpcoesDoNavegador): Promise<NavegadorDoProduto> {
    const caminho = o.chrome ?? localizarChrome();
    if (!caminho) throw new ErroDoNavegador("navegador-ausente", "O navegador de captura não está instalado.");
    const url = normalizarUrl(o.url);
    if (!(await servidorResponde(url))) throw new ErroDoNavegador("servidor-fora", `O servidor em ${url} não respondeu.`);
    const n = new NavegadorDoProduto(o);
    await n.iniciar(url, caminho);
    return n;
  }

  private async iniciar(url: string, caminho: string): Promise<void> {
    const o = this.o;
    try {
      this.view = new Bun.WebView({
        width: this.largura,
        height: this.altura,
        backend: { type: "chrome", path: caminho },
        dataStore: { directory: o.perfil ?? perfilPadrao() },
      });
      // O `cdp()` só existe depois da primeira navegação, e a página do produto já roda scripts ao carregar (um POST de telemetria, um
      // "marcar como lido"). Então a primeira navegação é uma página em branco, o bloqueio liga, e só depois vai ao endereço.
      await this.view.navigate("about:blank");
    } catch (e) {
      this.limparSemEsperar();
      throw new ErroDoNavegador("erro", e instanceof Error ? e.message : String(e));
    }
    this.cdp = criarFilaCdp((metodo, params) => this.chamar(metodo, params));
    await this.cdp("Emulation.setDeviceMetricsOverride", { width: this.largura, height: this.altura, deviceScaleFactor: this.escala, mobile: false });
    this.view.addEventListener("Fetch.requestPaused", (ev: Event) => this.aoPausar((ev as MessageEvent).data));
    const aoQuadro = o.aoQuadro;
    if (aoQuadro) {
      this.view.addEventListener("Page.screencastFrame", async (ev: Event) => {
        const d = (ev as MessageEvent).data as { data: string; sessionId: number };
        this.quadrosRecebidos++;
        try {
          await aoQuadro(Buffer.from(d.data, "base64"));
        } finally {
          this.cdp("Page.screencastFrameAck", { sessionId: d.sessionId }).catch(() => {});
        }
      });
    }
    if (this.captura) await this.ligarBloqueio();
    // 1280x800 é o teto do spike: o dpr 2 não aumenta o quadro (maxWidth/maxHeight reduzem os dois casos ao mesmo tamanho).
    if (aoQuadro) await this.cdp("Page.startScreencast", { format: "jpeg", quality: o.qualidade ?? 70, maxWidth: 1280, maxHeight: 800, everyNthFrame: 1 });
    this.vigia = setInterval(() => {
      if (!this.fechado && !this.travado && processosDoChrome().length === 0 && listaProcessos().length > 0) this.marcarTravado("O processo do navegador sumiu.");
    }, 1500);
    this.view.onNavigated = (u, t) => o.aoNavegar?.(u, t);
    try {
      await this.view.navigate(url);
    } catch (e) {
      await this.fechar();
      throw new ErroDoNavegador("erro", e instanceof Error ? e.message : String(e));
    }
  }

  private async chamar(metodo: string, params?: Record<string, unknown>): Promise<unknown> {
    if (this.travado) throw new ErroDoNavegador("travou", "O navegador parou.");
    try {
      return await this.view.cdp(metodo, params);
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      if (!this.fechado && PADRAO_DE_TRAVA.test(m) && !/ERR_INVALID_STATE/.test(m)) this.marcarTravado(m);
      throw e;
    }
  }

  private marcarTravado(motivo: string): void {
    if (this.travado || this.fechado) return;
    this.travado = true;
    if (this.vigia) clearInterval(this.vigia);
    this.vigia = null;
    this.o.aoTravar?.(motivo);
  }

  get modoCaptura(): boolean {
    return this.captura;
  }

  get estaTravado(): boolean {
    return this.travado;
  }

  private async ligarBloqueio(): Promise<void> {
    // `*` e filtro por método no handler: o CDP não filtra por método. O pior caso (uma volta de JS por requisição,
    // inclusive os GET) só vale no modo captura; desligado, o Fetch sai de cena.
    await this.cdp("Network.enable");
    await this.cdp("Network.setBypassServiceWorker", { bypass: true });
    await this.cdp("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
  }

  private aoPausar(d: { requestId: string; request: { method: string; url: string } }): void {
    if (decidir(d.request.method, this.captura, d.request.url, this.liberacao) === "bloquear") {
      const b = criarBloqueio(d.request.method, d.request.url);
      this.bloqueios = registrar(this.bloqueios, b);
      this.o.aoBloquear?.(b);
      this.cdp("Fetch.failRequest", { requestId: d.requestId, errorReason: "BlockedByClient" }).catch(() => {});
    } else {
      this.cdp("Fetch.continueRequest", { requestId: d.requestId }).catch(() => {});
    }
  }

  /** Libera os POST de autenticação enquanto o harness entra no produto (`null` restaura o bloqueio inteiro). Só vale com o modo captura ligado. */
  liberarEscrita(liberacao: LiberacaoDeEscrita | null): void {
    this.liberacao = liberacao;
  }

  /** Liga ou desliga o bloqueio de escrita. */
  async definirModoCaptura(ligado: boolean): Promise<void> {
    if (ligado === this.captura) return;
    this.captura = ligado;
    if (ligado) await this.ligarBloqueio();
    else await this.cdp("Fetch.disable");
  }

  // ------------------------------------------------------------ o que o painel manda para a página

  /** Clique em coordenadas da página, em px CSS: mover, apertar, soltar. */
  async clicar(x: number, y: number): Promise<void> {
    await this.cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await this.cdp("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await this.cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
  }

  /** Texto digitado (com acentos), inserido de uma vez no campo em foco da página. */
  async digitar(texto: string): Promise<void> {
    await this.cdp("Input.insertText", { text: texto });
  }

  /** Uma tecla do teclado (nome do GPUIX e o caractere que ela produz). Devolve se a página a recebeu. */
  async tecla(nome: string, caractere?: string): Promise<boolean> {
    const t = teclaParaCdp(nome, caractere);
    if (!t) return false;
    if (t.tipo === "texto") {
      await this.digitar(t.texto);
      return true;
    }
    await this.cdp("Input.dispatchKeyEvent", { type: "rawKeyDown", key: t.key, code: t.code, windowsVirtualKeyCode: t.vk, nativeVirtualKeyCode: t.vk });
    if (t.texto) await this.cdp("Input.dispatchKeyEvent", { type: "char", text: t.texto, key: t.key, code: t.code });
    await this.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: t.key, code: t.code, windowsVirtualKeyCode: t.vk, nativeVirtualKeyCode: t.vk });
    return true;
  }

  // Navegar, recarregar e voltar usam os métodos da view, fora da fila de CDP: com o Fetch ligado o `Page.navigate`
  // só termina quando a requisição do documento passa, e quem a libera (`Fetch.continueRequest`) entra pela mesma
  // fila. Pela fila seria um impasse (medido: a verificação parava aí).

  /**
   * Vai para o endereço. Devolve o erro de rede (`net::ERR_CONNECTION_REFUSED`) ou `null`.
   * Uma mudança só do "#" (as rotas do web/CMS) não recarrega a página, e o `navigate` da view espera um carregamento que não vem:
   * medido, ele não volta e trava a fila inteira. Nesse caso troca-se o `location.href` na própria página.
   */
  async navegar(url: string): Promise<string | null> {
    try {
      const destino = normalizarUrl(url);
      if (await this.soMudaOHash(destino)) {
        await this.avaliar(`location.href = ${JSON.stringify(destino)}`);
        return null;
      }
      await this.view.navigate(destino);
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  }

  private async soMudaOHash(destino: string): Promise<boolean> {
    try {
      const atual = new URL(await this.avaliar<string>("location.href"));
      const alvo = new URL(destino);
      return alvo.hash !== "" && atual.origin === alvo.origin && atual.pathname === alvo.pathname && atual.search === alvo.search;
    } catch {
      return false; // about:blank ou a página ainda não responde: o navigate de sempre
    }
  }

  async recarregar(): Promise<void> {
    await this.view.reload();
  }

  async voltar(): Promise<boolean> {
    try {
      await this.view.goBack();
      return true;
    } catch {
      return false;
    }
  }

  /** Executa uma expressão na página e devolve o valor (pela fila: o `evaluate` da view não pode cruzar o `cdp`). */
  async avaliar<T = unknown>(expressao: string): Promise<T> {
    const r = await this.cdp<{ result: { value: T }; exceptionDetails?: { text: string } }>("Runtime.evaluate", { expression: expressao, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new ErroDoNavegador("erro", r.exceptionDetails.text);
    return r.result.value;
  }

  /** A página pede um código de verificação (2FA)? Procura o campo de uma vez só no DOM. */
  async pedeCodigo(): Promise<boolean> {
    return this.avaliar<boolean>(`!!document.querySelector('input[autocomplete="one-time-code"], input[name*="otp" i], input[name*="2fa" i], input[name*="codigo" i], input[name*="token" i]')`);
  }

  /** Muda o tamanho da janela em px CSS (a captura sai com `escala` vezes os pixels). */
  async definirTamanho(t: { largura: number; altura: number }): Promise<void> {
    await this.cdp("Emulation.setDeviceMetricsOverride", { width: t.largura, height: t.altura, deviceScaleFactor: this.escala, mobile: false });
    this.largura = t.largura;
    this.altura = t.altura;
  }

  /** A captura de tela: PNG com `escala` vezes os pixels (2880x1800 para 1440x900 em 2x). */
  async capturar(): Promise<Buffer> {
    const r = await this.cdp<{ data: string }>("Page.captureScreenshot", { format: "png" });
    return Buffer.from(r.data, "base64");
  }

  // ------------------------------------------------------------ fechar

  private limparSemEsperar(): void {
    if (this.vigia) clearInterval(this.vigia);
    this.vigia = null;
    try {
      this.view?.close();
    } catch {}
  }

  /**
   * Fecha o navegador do jeito que guarda o perfil: `Browser.close` e espera o processo sumir. `view.close()` e a saída
   * do Bun matam com SIGKILL e perdem o que o Chrome ainda não gravou (cookie leva ~30 s, localStorage ~5 s).
   */
  async fechar(): Promise<void> {
    if (this.fechado) return;
    this.fechado = true;
    if (this.vigia) clearInterval(this.vigia);
    this.vigia = null;
    if (!this.travado) {
      await this.cdp("Page.stopScreencast").catch(() => {});
      await this.cdp("Browser.close").catch(() => {});
      const t0 = performance.now();
      while (processosDoChrome().length > 0 && performance.now() - t0 < 4000) await dorme(20);
    }
    try {
      this.view.close();
    } catch {}
    const t1 = performance.now();
    while (processosDoChrome().length > 0 && performance.now() - t1 < 2000) await dorme(20);
  }
}
