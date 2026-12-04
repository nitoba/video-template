// O modo captura bloqueia escritas: com ele ligado, nenhuma requisição que muda dados chega ao servidor do produto.
// A decisão é pura (aqui); quem pausa e falha a requisição é o Fetch do CDP, em navegador.ts.

const LEITURA = new Set(["GET", "HEAD", "OPTIONS"]);

/** Escrita é tudo que não é leitura: POST, PUT, PATCH, DELETE e o que vier. */
export const ehEscrita = (metodo: string): boolean => !LEITURA.has(metodo.toUpperCase());

export type Decisao = "bloquear" | "continuar";

/**
 * O único buraco no bloqueio de escrita: durante o login do harness (`entrar`), os POST para os caminhos de autenticação do
 * produto passam. `host` é o nome do servidor do produto (a API pode estar em outra porta); `caminhos` são prefixos do caminho.
 */
export type LiberacaoDeEscrita = { host: string; caminhos: readonly string[] };

/** Os caminhos de autenticação que o login libera: "/auth/login", "/api/auth/device/bootstrap"... Nada fora deles. */
export const CAMINHOS_DE_AUTENTICACAO: readonly string[] = ["/auth/", "/api/auth/"];

/** A requisição é um POST de autenticação que a liberação cobre? Um URL que não se lê, ou outro método, nunca é liberado. */
export function escritaLiberada(metodo: string, url: string, liberacao: LiberacaoDeEscrita | null | undefined): boolean {
  if (!liberacao || metodo.toUpperCase() !== "POST") return false;
  try {
    const u = new URL(url);
    return u.hostname === liberacao.host && liberacao.caminhos.some((c) => u.pathname.startsWith(c));
  } catch {
    return false;
  }
}

export const decidir = (metodo: string, modoCaptura: boolean, url?: string, liberacao?: LiberacaoDeEscrita | null): Decisao =>
  modoCaptura && ehEscrita(metodo) && !(url !== undefined && escritaLiberada(metodo, url, liberacao)) ? "bloquear" : "continuar";

export interface Bloqueio {
  metodo: string;
  /** Caminho com a query, sem o servidor: "/api/atendimentos/63157/dispensar". */
  caminho: string;
  /** "14h43". */
  hora: string;
}

/** "/api/x?y=1" de uma URL completa; URL que não é válida volta como veio. */
export function caminhoDaUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}`;
  } catch {
    return url;
  }
}

export const horaDoRelogio = (d: Date): string => `${String(d.getHours()).padStart(2, "0")}h${String(d.getMinutes()).padStart(2, "0")}`;

export const criarBloqueio = (metodo: string, url: string, agora = new Date()): Bloqueio => ({ metodo: metodo.toUpperCase(), caminho: caminhoDaUrl(url), hora: horaDoRelogio(agora) });

/** "Bloqueado: POST /api/atendimentos/63157/dispensar", a linha do painel. */
export const textoDoBloqueio = (b: Pick<Bloqueio, "metodo" | "caminho">): string => `Bloqueado: ${b.metodo} ${b.caminho}`;

/** Acrescenta ao registro e guarda só os últimos `max`: um produto que insiste não pode crescer a lista sem fim. */
export function registrar(lista: readonly Bloqueio[], b: Bloqueio, max = 200): Bloqueio[] {
  return [...lista, b].slice(-max);
}

/** "localhost:4200/#/x" vira "http://localhost:4200/#/x": o campo de endereço aceita sem o esquema. */
export function normalizarUrl(entrada: string): string {
  const t = entrada.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return t;
  return `http://${t}`;
}

/** O endereço como o painel mostra: sem o esquema. */
export const urlParaMostrar = (url: string): string => url.replace(/^https?:\/\//, "");
