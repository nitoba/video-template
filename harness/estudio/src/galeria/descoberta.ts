// Descobre as seções da galeria: todo src/galeria/secoes/*.tsx, na partida. Arquivos que começam com `_` são
// auxiliares e ficam de fora.
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Secao } from "./secao";

const DIR = new URL("./secoes/", import.meta.url);

export interface SecaoDescoberta extends Secao {
  /** Arquivo de onde veio, para a mensagem de erro e o desempate. */
  arquivo: string;
}

export function ordenaSecoes(lista: SecaoDescoberta[]): SecaoDescoberta[] {
  return [...lista].sort((a, b) => (a.ordem ?? 100) - (b.ordem ?? 100) || a.arquivo.localeCompare(b.arquivo) || a.id.localeCompare(b.id));
}

/** Confere o que um arquivo exportou. Falha com o nome do arquivo, não com um erro solto de React depois. */
export function validaSecao(s: unknown, arquivo: string): Secao {
  const o = s as Partial<Secao> | null;
  if (typeof o !== "object" || o === null) throw new Error(`${arquivo}: a seção precisa ser exportada por padrão com definirSecao({...})`);
  if (typeof o.id !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(o.id)) throw new Error(`${arquivo}: "id" precisa estar em kebab-case (veio ${JSON.stringify(o.id)})`);
  if (typeof o.titulo !== "string" || o.titulo === "") throw new Error(`${arquivo}: falta o "titulo" da seção "${o.id}"`);
  if (typeof o.Conteudo !== "function") throw new Error(`${arquivo}: falta o "Conteudo" da seção "${o.id}"`);
  return o as Secao;
}

export async function descobrirSecoes(dir: URL = DIR): Promise<SecaoDescoberta[]> {
  const arquivos = readdirSync(dir)
    .filter((f) => f.endsWith(".tsx") && !f.startsWith("_"))
    .sort();
  const vistos = new Map<string, string>();
  const secoes: SecaoDescoberta[] = [];
  for (const arquivo of arquivos) {
    const modulo = (await import(fileURLToPath(new URL(arquivo, dir)))) as { default?: unknown };
    const exportado = modulo.default;
    for (const s of Array.isArray(exportado) ? exportado : [exportado]) {
      const secao = validaSecao(s, arquivo);
      const outro = vistos.get(secao.id);
      if (outro !== undefined) throw new Error(`${arquivo}: o id "${secao.id}" já é usado por ${outro}`);
      vistos.set(secao.id, arquivo);
      secoes.push({ ...secao, arquivo });
    }
  }
  return ordenaSecoes(secoes);
}
