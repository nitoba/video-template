// Gera src/tema/tokens.ts a partir de docs/harness/tokens.json (exportado do Pencil). Nunca edite o resultado.
// `bun run tokens` grava o arquivo; `gerarTokens()` devolve o texto, e o teste confere que o arquivo em disco é o mesmo.
import { readFileSync, writeFileSync } from "node:fs";

export const ORIGEM = new URL("../../../docs/harness/tokens.json", import.meta.url);
export const DESTINO = new URL("../src/tema/tokens.ts", import.meta.url);

type Tokens = {
  cor: Record<string, string>;
  fonte: Record<string, string>;
  espaco: Record<string, number>;
  raio: Record<string, number>;
  tipo: Record<string, [number, number, number, string]>;
  sombra: Record<string, { y: number; blur: number; cor: string }>;
  movimento: { quick: number; fast: number; medium: number; curva: number[] };
  layout: Record<string, number | number[]>;
};

/** "text-muted" vira "textMuted", "fill-1" vira "fill1". */
export const camel = (s: string) => s.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

const lit = (v: unknown) => JSON.stringify(v);
const objeto = (linhas: string[]) => `{\n${linhas.map((l) => `  ${l},`).join("\n")}\n}`;

export function gerarTokens(t: Tokens = JSON.parse(readFileSync(ORIGEM, "utf8"))): string {
  const cor = objeto(Object.entries(t.cor).map(([k, v]) => `${camel(k)}: ${lit(v)}`));
  const fonte = objeto(Object.entries(t.fonte).map(([k, v]) => `${camel(k)}: ${lit(v)}`));
  const espaco = objeto(Object.entries(t.espaco).map(([k, v]) => `${k}: ${v}`));
  const raio = objeto(Object.entries(t.raio).map(([k, v]) => `${k}: ${v}`));
  const tipo = objeto(
    Object.entries(t.tipo).map(([k, [tamanho, linha, peso, familia]]) => {
      const nome = t.fonte[familia];
      if (nome === undefined) throw new Error(`tokens.json: o estilo "${k}" usa a família "${familia}", que não está em "fonte"`);
      return `${camel(k)}: { tamanho: ${tamanho}, linha: ${linha}, peso: ${peso}, familia: ${lit(nome)} }`;
    }),
  );
  const sombra = objeto(
    Object.entries(t.sombra).map(([k, s]) => {
      const cor = t.cor[s.cor];
      if (cor === undefined) throw new Error(`tokens.json: a sombra "${k}" usa a cor "${s.cor}", que não existe`);
      return `${camel(k)}: { offsetX: 0, offsetY: ${s.y}, blurRadius: ${s.blur}, spreadRadius: 0, color: ${lit(cor)} }`;
    }),
  );
  const mov = t.movimento;
  const layout = objeto(Object.entries(t.layout).map(([k, v]) => `${k}: ${lit(v)}`));
  return `// GERADO por scripts/tokens.ts a partir de docs/harness/tokens.json. Não edite: mude no Pencil, exporte e rode \`bun run tokens\`.

/** Cores. Os nomes são os do Pencil em camelCase: \`text-muted\` é \`cor.textMuted\`, \`fill-1\` é \`cor.fill1\`. */
export const cor = ${cor} as const;
export type NomeCor = keyof typeof cor;

export const fonte = ${fonte} as const;

/** Espaço de base 4. A chave é o número do token (\`space-4\`), o valor são os pixels: \`espaco[4]\` é 16. */
export const espaco = ${espaco} as const;
export type NomeEspaco = keyof typeof espaco;

export const raio = ${raio} as const;
export type NomeRaio = keyof typeof raio;

/** Os oito estilos de texto: tamanho e linha em px, peso e família já resolvida. */
export const tipo = ${tipo} as const;
export type NomeTipo = keyof typeof tipo;

/** Sombras prontas para \`boxShadow\`. Só no que flutua. */
export const sombra = ${sombra} as const;
export type NomeSombra = keyof typeof sombra;

/** Durações em ms (a \`motion\` do GPUIX pede segundos: divida por 1000) e a curva ease-out. */
export const movimento = {
  quick: ${mov.quick},
  fast: ${mov.fast},
  medium: ${mov.medium},
  curva: ${lit(mov.curva)} as [number, number, number, number],
} as const;

export const layout = ${layout} as const;
`;
}

if (import.meta.main) {
  writeFileSync(DESTINO, gerarTokens());
  console.log("src/tema/tokens.ts gerado a partir de docs/harness/tokens.json");
}
