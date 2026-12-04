// Regras de estrutura do Estúdio, conferidas no código-fonte. Cada uma nasceu de um erro que o GPUIX não avisa
// (a janela fica em branco, ou a propriedade some em silêncio), então virou teste em vez de texto no README.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL(".", import.meta.url));

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho];
  });
}
const todos = arquivos(SRC).filter((f) => /\.tsx?$/.test(f));
const rel = (f: string) => relative(SRC, f);
/** Código de produto: tudo menos o tema, a camada segura e os testes. */
const produto = todos.filter((f) => !/\.test\.tsx?$/.test(f) && !rel(f).startsWith("tema/"));
const leia = (f: string) => readFileSync(f, "utf8");
const sem_comentarios = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("estrutura", () => {
  it("nenhum componente escreve `style={{`: todo estilo passa por estilo() e é validado (a janela em branco nasce aqui)", () => {
    const culpados = produto.filter((f) => /style=\{\{/.test(sem_comentarios(leia(f)))).map(rel);
    expect(culpados).toEqual([]);
  });

  it("nenhum hex de 6 ou 8 dígitos fora de src/tema: cor é papel de tokens.ts", () => {
    const culpados = produto.filter((f) => /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{8}\b/.test(sem_comentarios(leia(f)))).map(rel);
    expect(culpados).toEqual([]);
  });

  it("nenhum <button>: o GPUIX não tem; o Button dele dá tab stop e teclado", () => {
    const culpados = produto.filter((f) => /<button[\s>]/.test(sem_comentarios(leia(f)))).map(rel);
    expect(culpados).toEqual([]);
  });

  it("nenhuma propriedade que o GPUIX ignora (transform, zIndex, backdropFilter...) em código de produto", () => {
    const culpados = produto.filter((f) => /\b(zIndex|transform|backdropFilter|letterSpacing|textTransform|fontStyle)\s*:/.test(sem_comentarios(leia(f)))).map(rel);
    expect(culpados).toEqual([]);
  });

  it("todo ícone escrito por nome existe no Lucide instalado", () => {
    const dir = join(dirname(createRequire(import.meta.url).resolve("lucide-static/package.json")), "icons");
    const faltando: string[] = [];
    for (const f of produto) {
      for (const m of sem_comentarios(leia(f)).matchAll(/\b(?:icone|nome)(?:=|:\s*)"([a-z0-9-]+)"/g)) {
        if (!existsSync(join(dir, `${m[1]}.svg`))) faltando.push(`${rel(f)}: ${m[1]}`);
      }
    }
    expect(faltando).toEqual([]);
  });

  it("toda primitiva de componentes/base é exportada por base/index.ts", () => {
    const index = leia(join(SRC, "componentes/base/index.ts"));
    const base = readdirSync(join(SRC, "componentes/base")).filter((f) => f.endsWith(".tsx") && !f.endsWith(".test.tsx"));
    expect(base.filter((f) => !index.includes(`"./${f.replace(/\.tsx$/, "")}"`))).toEqual([]);
  });

  it("composto não mora em base/: componentes/<area>/ importa de base, base não importa de outra área", () => {
    // De base/, "../<area>/x" (um nível acima, dentro de componentes/) é outra área; "../../tema/x" é o tema.
    const culpados = todos
      .filter((f) => rel(f).startsWith("componentes/base/") && !f.endsWith(".test.ts"))
      .filter((f) => /from "\.\.\/(?!\.\.\/)[^"]+"/.test(leia(f)))
      .map(rel);
    expect(culpados).toEqual([]);
  });

  it("toda seção da galeria usa definirSecao", () => {
    const dir = join(SRC, "galeria/secoes");
    const culpados = readdirSync(dir).filter((f) => f.endsWith(".tsx") && !f.startsWith("_") && !leia(join(dir, f)).includes("definirSecao(")).map((f) => f);
    expect(culpados).toEqual([]);
  });
});
