// Ícones Lucide (lucide-static, versão exata no package.json) por nome, monocromáticos: a cor vem de `cor`.
// O <svg source> do GPUIX só pinta com `style.color` e quer o traço em #000 (não `currentColor`), então o SVG
// de cada ícone é lido uma vez, reescrito e guardado.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { cor as cores, type NomeCor } from "../../tema/tokens";
import { estilo } from "../../tema/estilo";

/**
 * Nome de um ícone do Lucide (`check`, `wrench`, `message-square`, `triangle-alert`...), o nome do arquivo em
 * node_modules/lucide-static/icons sem o `.svg`. O tipo é texto livre porque o pacote não publica a lista de nomes
 * (os apelidos não entram no tags.json); quem confere é o erro de `Icone` e o teste de estrutura, que lê todo
 * `icone="..."` do código.
 */
export type NomeIcone = string;

const DIR = join(dirname(createRequire(import.meta.url).resolve("lucide-static/package.json")), "icons");
const cache = new Map<string, string>();

/** O texto SVG de um ícone, pronto para `<svg source>`. Lança com o nome se o ícone não existe. */
export function svgDoIcone(nome: NomeIcone, traco = 1.75): string {
  const chave = `${nome}@${traco}`;
  let svg = cache.get(chave);
  if (svg === undefined) {
    let bruto: string;
    try {
      bruto = readFileSync(join(DIR, `${nome}.svg`), "utf8");
    } catch {
      throw new Error(`Icone: o Lucide não tem um ícone "${nome}". Veja os nomes em node_modules/lucide-static/icons.`);
    }
    svg = bruto.replace(/<!--.*?-->\s*/gs, "").replace(/currentColor/g, "#000").replace(/stroke-width="[^"]*"/, `stroke-width="${traco}"`);
    cache.set(chave, svg);
  }
  return svg;
}

export interface IconeProps {
  nome: NomeIcone;
  /** Lado em px. O Lucide é desenhado em 24; 16 é o padrão dos botões. */
  tamanho?: number;
  cor?: NomeCor;
  /** Espessura do traço no desenho de 24 (Lucide usa 2; o Estúdio, traço fino: 1,75). */
  traco?: number;
}

export function Icone({ nome, tamanho = 16, cor = "text", traco = 1.75 }: IconeProps) {
  return <svg source={svgDoIcone(nome, traco)} style={estilo({ width: tamanho, height: tamanho, color: cores[cor], flexShrink: 0 }, `Icone(${nome})`)} />;
}
