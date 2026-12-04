// GERADO por scripts/tokens.ts a partir de docs/harness/tokens.json. Não edite: mude no Pencil, exporte e rode `bun run tokens`.

/** Cores. Os nomes são os do Pencil em camelCase: `text-muted` é `cor.textMuted`, `fill-1` é `cor.fill1`. */
export const cor = {
  ground: "#0B0D0B",
  surface: "#121512",
  raised: "#181C18",
  fill1: "#1D221D",
  fill2: "#252B25",
  border: "#FFFFFF17",
  borderHover: "#FFFFFF2E",
  divider: "#FFFFFF0D",
  text: "#ECEFEA",
  textMuted: "#9BA59A",
  textPlaceholder: "#6B746A",
  textDisabled: "#565E55",
  onPrimary: "#112F0C",
  onDark: "#ECEFEA",
  tintHover: "#FFFFFF0A",
  tintSelected: "#FFFFFF12",
  tintPressed: "#FFFFFF1A",
  primary: "#93ED5C",
  primaryHover: "#ADF182",
  primaryPressed: "#7AE936",
  accentText: "#93ED5C",
  accentSubtle: "#7AE93624",
  accentBorder: "#7AE93666",
  focus: "#ADF182",
  overlay: "#000000A6",
  shadow: "#00000080",
  shadowStrong: "#000000B3",
  successBg: "#7AE93624",
  successText: "#ADF182",
  successStrong: "#7AE936",
  warnBg: "#F59E0B29",
  warnText: "#FCD34D",
  warnStrong: "#FBBF24",
  dangerBg: "#EF444429",
  dangerText: "#FCA5A5",
  dangerStrong: "#F87171",
  infoBg: "#0EA5E929",
  infoText: "#7DD3FC",
  infoStrong: "#38BDF8",
} as const;
export type NomeCor = keyof typeof cor;

export const fonte = {
  display: "Saira",
  ui: "Rubik",
  mono: "JetBrains Mono",
} as const;

/** Espaço de base 4. A chave é o número do token (`space-4`), o valor são os pixels: `espaco[4]` é 16. */
export const espaco = {
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  12: 48,
} as const;
export type NomeEspaco = keyof typeof espaco;

export const raio = {
  sm: 4,
  md: 6,
  lg: 8,
  xl: 12,
} as const;
export type NomeRaio = keyof typeof raio;

/** Os oito estilos de texto: tamanho e linha em px, peso e família já resolvida. */
export const tipo = {
  display: { tamanho: 28, linha: 34, peso: 600, familia: "Saira" },
  title: { tamanho: 20, linha: 26, peso: 600, familia: "Saira" },
  heading: { tamanho: 15, linha: 22, peso: 500, familia: "Rubik" },
  chat: { tamanho: 15, linha: 24, peso: 400, familia: "Rubik" },
  body: { tamanho: 14, linha: 20, peso: 400, familia: "Rubik" },
  small: { tamanho: 12, linha: 16, peso: 400, familia: "Rubik" },
  mono: { tamanho: 12, linha: 16, peso: 400, familia: "JetBrains Mono" },
  timecode: { tamanho: 13, linha: 16, peso: 500, familia: "JetBrains Mono" },
  rotulo: { tamanho: 13, linha: 16, peso: 500, familia: "Rubik" },
} as const;
export type NomeTipo = keyof typeof tipo;

/** Sombras prontas para `boxShadow`. Só no que flutua. */
export const sombra = {
  shadow: { offsetX: 0, offsetY: 8, blurRadius: 24, spreadRadius: 0, color: "#00000080" },
  shadowStrong: { offsetX: 0, offsetY: 24, blurRadius: 64, spreadRadius: 0, color: "#000000B3" },
} as const;
export type NomeSombra = keyof typeof sombra;

/** Durações em ms (a `motion` do GPUIX pede segundos: divida por 1000) e a curva ease-out. */
export const movimento = {
  quick: 120,
  fast: 200,
  medium: 300,
  curva: [0.2,0,0,1] as [number, number, number, number],
} as const;

export const layout = {
  janelaMinima: [1280,800],
  janela: [1440,900],
  topo: 44,
  lateral: 248,
  lateralRecolhida: 56,
  chat: [560,760],
  painel: [420,560],
} as const;
