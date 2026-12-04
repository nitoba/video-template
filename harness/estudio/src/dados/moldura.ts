// Os dados da moldura do vídeo (lateral, cabeçalho, feed e detalhe do item): os tipos que os compostos de
// src/componentes/moldura/ recebem e os exemplos da galeria. Tudo em português do Brasil, no formato do desenho
// (docs/harness/desenho.md): datas 26/11, horas 14h30, tempos em segundos com vírgula, quadros como número.
import { fileURLToPath } from "node:url";
import type { PoseDoBroto } from "../componentes/base/broto";

// ---------------------------------------------------------------------------------------------------------------
// Fases e estado do pi

/** As oito fases de um vídeo, na ordem da trilha. `numero` é o que aparece antes do nome ("2 material"). */
export const FASES = [
  { id: "pedido", numero: 0, rotulo: "pedido" },
  { id: "pasta", numero: 1, rotulo: "pasta" },
  { id: "material", numero: 2, rotulo: "material" },
  { id: "tratamento", numero: 3, rotulo: "tratamento" },
  { id: "telas", numero: 4, rotulo: "telas" },
  { id: "prova", numero: 5, rotulo: "prova" },
  { id: "narracao", numero: 6, rotulo: "narração" },
  { id: "completo", numero: 7, rotulo: "completo" },
] as const;
export type FaseId = (typeof FASES)[number]["id"];

/** O que o pi está fazendo pelo vídeo. `parado` é o pi que caiu ou parou com erro. */
export type EstadoDoPi = "pronto" | "espera" | "trabalhando" | "parado";

export interface StatusDoPi {
  estado: EstadoDoPi;
  /** A pose do Broto, quando o estado não basta (pensando e trabalhando são os dois `trabalhando`; sem sessão é `dormindo`). */
  pose?: PoseDoBroto;
  /** Só com `trabalhando`: o que roda agora ("render 1m 12s"). */
  detalhe?: string;
}

// ---------------------------------------------------------------------------------------------------------------
// Lateral

/** Vídeo com histórico: tem fase e estado. `entregue` é o vídeo depois da fase 7. */
export interface VideoAtivo {
  legado: false;
  slug: string;
  titulo: string;
  fase: FaseId | "entregue";
  pi: EstadoDoPi;
}
/** Vídeo sem `historico.jsonl`: só leitura. O título é o próprio slug. */
export interface VideoLegado {
  legado: true;
  slug: string;
  titulo: string;
}
/** Vídeo cujo `historico.jsonl` não se lê: aparece na lista e, aberto, mostra o erro (arquivo e linha). */
export interface VideoIlegivel {
  legado: false;
  ilegivel: true;
  slug: string;
  titulo: string;
  erro: string;
}
export type VideoDaLista = VideoAtivo | VideoLegado | VideoIlegivel;

const ativo = (slug: string, titulo: string, fase: VideoAtivo["fase"], pi: EstadoDoPi): VideoAtivo => ({ legado: false, slug, titulo, fase, pi });
const legado = (slug: string): VideoLegado => ({ legado: true, slug, titulo: slug });

export const VIDEOS_EM_ANDAMENTO: readonly VideoAtivo[] = [
  ativo("validacao-atendimentos-2", "Validação de atendimentos 2", "prova", "espera"),
  ativo("exportacao-em-lote", "Exportação em lote", "tratamento", "trabalhando"),
  ativo("reserva-de-horario", "Reserva de horário", "material", "pronto"),
  ativo("alertas-por-email", "Alertas por e-mail", "telas", "pronto"),
  ativo("dossie-do-produtor", "Dossiê do produtor", "entregue", "pronto"),
];

export const VIDEOS_LEGADOS: readonly VideoLegado[] = [
  "validacao-atendimentos",
  "prova-direcao",
  "como-fazemos-reserva",
  "tres-erros-reserva",
  "ola-reserva",
  "ola",
  "exemplo-validacao",
  "exemplo-skia-gsap",
  "piloto-remocn",
].map(legado);

export const VIDEOS_DA_LATERAL: readonly VideoDaLista[] = [...VIDEOS_EM_ANDAMENTO, ...VIDEOS_LEGADOS];

const FRASES_DE_TITULO = [
  "Cadastro de propriedade",
  "Ráti de campo sem sinal",
  "Comparação de laudos",
  "Regras do CMS por perfil",
  "Dossiê com cópia e cola",
  "Importação de talhões",
  "Assinatura do produtor",
  "Fila de pendências do técnico",
  "Relatório de safra",
  "Alerta de semelhança",
];
const FASES_DE_EXEMPLO: readonly FaseId[] = ["pedido", "pasta", "material", "tratamento", "telas", "prova", "narracao", "completo"];

/** Uma lista longa, para provar a lista virtual: `n` vídeos em andamento e `legados` legados. */
export function muitosVideos(n: number, legados = 12): VideoDaLista[] {
  const andamento = Array.from({ length: n }, (_, i): VideoAtivo => {
    const base = FRASES_DE_TITULO[i % FRASES_DE_TITULO.length] as string;
    const titulo = i < FRASES_DE_TITULO.length ? base : `${base} ${Math.floor(i / FRASES_DE_TITULO.length) + 1}`;
    const slug = titulo.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-");
    const pi: EstadoDoPi = i % 7 === 0 ? "espera" : i % 5 === 0 ? "trabalhando" : "pronto";
    return { legado: false, slug: `${slug}-${i}`, titulo, fase: FASES_DE_EXEMPLO[i % FASES_DE_EXEMPLO.length] as FaseId, pi };
  });
  return [...andamento, ...Array.from({ length: legados }, (_, i) => legado(`video-antigo-${String(i + 1).padStart(2, "0")}`))];
}

export const TITULO_MUITO_LONGO = "Validação de atendimentos com cópia e cola entre propriedades da mesma fazenda 2";

// ---------------------------------------------------------------------------------------------------------------
// Cabeçalho

export interface CabecalhoDados {
  titulo: string;
  /** Nome da marca ("agrotrace"). */
  marca: string;
  /** Fase em que o vídeo está. Sem fase (legado), a trilha toda fica apagada. */
  fase?: FaseId;
  pi?: StatusDoPi;
  /** Dólares de voz gastos neste vídeo (só informação, sem limite). Sem gasto, sem esta linha. */
  custo?: { gasto: number };
  /** O vídeo não tem narração: a fase 6 é pulada. */
  semVoz?: boolean;
  /** Um artefato aprovado mudou depois da aprovação. Só avisa, nada é bloqueado. */
  aprovacaoVencida?: { artefato: string; de: string; para: string };
  /** Vídeo sem histórico: só leitura, sem estado do pi, custo nem ação. */
  legado?: boolean;
  /** O vídeo não abriu: sem a trilha das fases (não há estado para pintá-la). */
  semTrilha?: boolean;
}

/** O que a trilha mostra de uma fase. */
export interface ResumoDeFase {
  linhas: readonly string[];
}

export const RESUMOS_DAS_FASES: Partial<Record<FaseId, ResumoDeFase>> = {
  pedido: { linhas: ["Pedido em 26/11 às 13h02", "Escrito por você, 3 frases"] },
  pasta: { linhas: ["src/videos/validacao-atendimentos-2/", "Criada pelo pi às 13h10"] },
  material: { linhas: ["4 capturas e 1 trilha", "Aprovado por você às 13h48"] },
  tratamento: { linhas: ["Pedido 6 às 14h20 · aprovado por você às 14h40", "tratamento.md · a3f9c2e1", "2 decisões registradas"] },
  telas: { linhas: ["Pedido 3 às 14h42 · aprovado por você às 14h58", "4 telas · 2880×1800"] },
  prova: { linhas: ["Render 31 às 14h31 · 18,7 s", "Esperando a sua aprovação", "2 achados respondidos"] },
};

export const CABECALHO_PRONTO: CabecalhoDados = {
  titulo: "Validação de atendimentos 2",
  marca: "agrotrace",
  fase: "material",
  pi: { estado: "pronto" },
};
export const CABECALHO_ESPERA: CabecalhoDados = { ...CABECALHO_PRONTO, fase: "prova", pi: { estado: "espera" } };
export const CABECALHO_TRABALHANDO: CabecalhoDados = {
  ...CABECALHO_PRONTO,
  titulo: "Exportação em lote",
  fase: "prova",
  pi: { estado: "trabalhando", detalhe: "render 1m 12s" },
};
export const CABECALHO_VENCIDO: CabecalhoDados = {
  ...CABECALHO_PRONTO,
  fase: "narracao",
  aprovacaoVencida: { artefato: "tratamento", de: "a3f9c2e1", para: "7be0d415" },
};
export const CABECALHO_LEGADO: CabecalhoDados = { titulo: "prova-direcao", marca: "agrotrace", legado: true };
export const CABECALHO_SEM_VOZ: CabecalhoDados = { ...CABECALHO_PRONTO, titulo: "Alertas por e-mail", fase: "completo", semVoz: true, custo: { gasto: 0.43 } };
export const CABECALHO_PARADO: CabecalhoDados = { ...CABECALHO_PRONTO, fase: "telas", pi: { estado: "parado" } };

// ---------------------------------------------------------------------------------------------------------------
// Feed

const AMOSTRAS = new URL("../../../../docs/harness/amostras/", import.meta.url);
/** Caminho absoluto de uma amostra de docs/harness/amostras/. */
export const amostra = (nome: string) => fileURLToPath(new URL(nome, AMOSTRAS));
export const AMOSTRA_QUE_NAO_EXISTE = amostra("nao-existe.jpg");

export const MINIATURAS = {
  provaA: amostra("prova-4.2.jpg"),
  provaB: amostra("prova-10.8.jpg"),
  provaC: amostra("prova-1.0.jpg"),
  fecho: amostra("prova-17.5.jpg"),
  tela: amostra("produto-dossie-copia.jpg"),
} as const;

export type TipoDeItem = "prova" | "render" | "conferencia" | "revisao" | "tratamento" | "folha" | "tela";
export type Veredito = "entregar" | "refazer";

export interface ItemDoFeedDados {
  id: string;
  tipo: TipoDeItem;
  /** O que vem depois do tipo na linha de cima ("render 31"). */
  referencia?: string;
  titulo: string;
  /** Quem publicou ("pi", "revisor", "capturador"). */
  autor: string;
  hora: string;
  /** O resto da linha mono: duração, modelo, hash. */
  extras?: readonly string[];
  /** Caminho de uma imagem. Sem ela, o ícone do tipo ocupa o lugar. */
  miniatura?: string;
  /** Você ainda não abriu. */
  novo?: boolean;
  comentarios?: number;
  veredito?: Veredito;
  achados?: { total: number; abertos?: number };
}

export const ITEM_PROVA: ItemDoFeedDados = {
  id: "prova-31",
  tipo: "prova",
  referencia: "render 31",
  titulo: "Prova de 15 a 20 s",
  autor: "pi",
  hora: "14h31",
  extras: ["18,7 s", "5e1b"],
  miniatura: MINIATURAS.provaA,
  novo: true,
};
export const ITEM_PROVA_COMENTADA: ItemDoFeedDados = { ...ITEM_PROVA, novo: false, extras: ["5e1b"], comentarios: 3, miniatura: MINIATURAS.provaB };
export const ITEM_FOLHA: ItemDoFeedDados = {
  id: "folha-marcos",
  tipo: "folha",
  referencia: "marcos",
  titulo: "Folha dos marcos painel e fecho",
  autor: "pi",
  hora: "14h33",
  miniatura: MINIATURAS.fecho,
};
export const ITEM_REVISAO_REFAZER: ItemDoFeedDados = {
  id: "revisao-31",
  tipo: "revisao",
  referencia: "render 31",
  titulo: "Revisão de contexto limpo",
  autor: "revisor",
  hora: "14h40",
  extras: ["Opus 5.5"],
  veredito: "refazer",
  achados: { total: 4 },
};
export const ITEM_CONFERENCIA: ItemDoFeedDados = {
  id: "conferencia-31",
  tipo: "conferencia",
  referencia: "render 31",
  titulo: "conferir + audio",
  autor: "pi",
  hora: "14h32",
  achados: { total: 2, abertos: 1 },
};
export const ITEM_TRATAMENTO: ItemDoFeedDados = {
  id: "tratamento-v2",
  tipo: "tratamento",
  titulo: "Tratamento v2 (a fila que esvazia)",
  autor: "pi",
  hora: "14h20",
  extras: ["a3f9c2e1"],
};
export const ITEM_REVISAO_ENTREGAR: ItemDoFeedDados = {
  id: "revisao-34",
  tipo: "revisao",
  referencia: "render 34",
  titulo: "Revisão de contexto limpo",
  autor: "revisor",
  hora: "15h10",
  veredito: "entregar",
};
export const ITEM_TELA: ItemDoFeedDados = {
  id: "tela-dossie-copia",
  tipo: "tela",
  referencia: "dossie-copia",
  titulo: "Tela · dossie-copia",
  autor: "capturador",
  hora: "14h43",
  extras: ["2880×1800"],
  miniatura: MINIATURAS.tela,
};
export const ITEM_TITULO_LONGO: ItemDoFeedDados = {
  ...ITEM_PROVA,
  id: "prova-longa",
  titulo: "Prova de 15 a 20 s com o alerta de cópia e cola e o selo verde do fecho aprovado pelo dono",
  novo: false,
};

/** Os nove itens do feed do vídeo aberto, do mais novo para o mais antigo. */
export const FEED_DO_VIDEO: readonly ItemDoFeedDados[] = [
  ITEM_PROVA,
  ITEM_CONFERENCIA,
  ITEM_FOLHA,
  ITEM_TRATAMENTO,
  ITEM_REVISAO_REFAZER,
  ITEM_TELA,
  { ...ITEM_PROVA, id: "prova-29", referencia: "render 29", hora: "ontem 18h10", novo: false, miniatura: MINIATURAS.provaC },
  { ...ITEM_REVISAO_ENTREGAR, id: "revisao-29", referencia: "render 29", hora: "ontem 18h30" },
  { ...ITEM_TRATAMENTO, id: "tratamento-v1", titulo: "Tratamento v1", hora: "ontem 17h02", extras: ["6c01d7aa"] },
];

/** Um feed de `n` itens para a lista virtual. */
export function muitosItens(n: number): ItemDoFeedDados[] {
  return Array.from({ length: n }, (_, i) => {
    const modelo = FEED_DO_VIDEO[i % FEED_DO_VIDEO.length] as ItemDoFeedDados;
    return { ...modelo, id: `${modelo.id}-${i}`, referencia: modelo.referencia ? `render ${31 - Math.floor(i / 3)}` : undefined, novo: i < 2 };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Detalhe do item

export type Gravidade = "alta" | "media" | "baixa" | "nao_verificavel";

export type SituacaoDoAchado = { tipo: "aberto" } | { tipo: "entregue"; hora: string } | { tipo: "resolvido"; render: number };

export interface AchadoDeRevisao {
  id: string;
  gravidade: Gravidade;
  texto: string;
  /** Número do quadro, quando o revisor viu o quadro. */
  quadro?: number;
  /** Tempo em segundos, ou um trecho (`[de, ate]`) quando o quadro não abriu. */
  em: number | readonly [number, number];
  marco?: string;
  situacao: SituacaoDoAchado;
  /** Miniatura do quadro; sem ela o achado é "não verificável". */
  miniatura?: string;
}

export interface AchadoDeConferencia {
  /** `parado@17.50`: o tipo do achado e o instante. */
  id: string;
  texto: string;
  /** A justificativa do pi, com a hora; sem ela, "sem resposta ainda". */
  resposta?: { texto: string; hora: string };
}

export interface QuadroDaFolha {
  quadro: number;
  /** Segundos no vídeo. */
  em: number;
  miniatura: string;
}

export interface SecaoDoTratamento {
  titulo: string;
  texto: string;
}

export interface Abreviacao {
  de: string;
  para: string;
}

export type ConteudoDoDetalhe =
  | { tipo: "revisao"; veredito?: Veredito; achados: readonly AchadoDeRevisao[]; selecionado?: string }
  | { tipo: "conferencia"; achados: readonly AchadoDeConferencia[] }
  | { tipo: "folha"; quadros: readonly QuadroDaFolha[] }
  | { tipo: "tratamento"; secoes: readonly SecaoDoTratamento[]; secoesOcultas: number }
  | { tipo: "tela"; imagem: string; abreviacoes: readonly Abreviacao[] };

export type SituacaoDoDetalhe =
  | { tipo: "pronto"; conteudo: ConteudoDoDetalhe }
  | { tipo: "carregando" }
  /** O arquivo do item sumiu do disco; o registro continua no histórico. */
  | { tipo: "arquivoAusente"; caminho: string; substituidoPor: number }
  /** Item de um render anterior ao vigente. */
  | { tipo: "antigo"; render: number; atual: number }
  /** A revisão ainda roda; `texto` diz o que o revisor faz agora. */
  | { tipo: "rodando"; texto: string };

export interface DetalheDoItemDados {
  titulo: string;
  /** Linha mono embaixo do título. Sem ela (carregando), vira reticências. */
  meta?: string;
  situacao: SituacaoDoDetalhe;
}

export const ACHADOS_DA_REVISAO: readonly AchadoDeRevisao[] = [
  {
    id: "a-126",
    gravidade: "alta",
    quadro: 126,
    em: 4.2,
    marco: "painel",
    texto: "O destaque amarelo entra antes da segunda linha aparecer; o olho lê o destaque sem o texto.",
    situacao: { tipo: "resolvido", render: 32 },
    miniatura: MINIATURAS.provaA,
  },
  {
    id: "a-324",
    gravidade: "media",
    quadro: 324,
    em: 10.8,
    marco: "fila",
    texto: "Corte seco sem respiro: o card some no mesmo quadro em que o painel entra.",
    situacao: { tipo: "entregue", hora: "14h41" },
    miniatura: MINIATURAS.provaB,
  },
  {
    id: "a-525",
    gravidade: "media",
    quadro: 525,
    em: 17.5,
    marco: "fecho",
    texto: "Hold de 0,6 s no fecho parece tela parada; dá para entrar o selo um pouco antes.",
    situacao: { tipo: "aberto" },
    miniatura: MINIATURAS.fecho,
  },
  {
    id: "a-nv",
    gravidade: "nao_verificavel",
    em: [12, 13],
    texto: "Os quadros desse trecho não abriram na folha; não deu para conferir o alerta.",
    situacao: { tipo: "aberto" },
  },
];

const TEXTOS_DE_ACHADO = [
  "A legenda cobre o ícone do botão por dois quadros.",
  "O áudio da trilha ficou 6 dB abaixo da voz só neste trecho.",
  "O cursor entra antes do clique e some antes do retorno da tela.",
  "O card de alerta sai da área segura no canto inferior direito.",
  "A transição repete o movimento da cena anterior.",
  "A fila esvazia rápido demais para ler o terceiro item.",
  "O selo verde aparece sem o texto que ele confirma.",
];

/** Vinte achados (3 altas, 9 médias, 5 baixas, 1 não verificável, 2 resolvidos) para o estado de muitos achados. */
export function muitosAchados(): AchadoDeRevisao[] {
  const grav: Gravidade[] = [...Array<Gravidade>(3).fill("alta"), ...Array<Gravidade>(9).fill("media"), ...Array<Gravidade>(5).fill("baixa"), "nao_verificavel"];
  const achados = grav.map((gravidade, i): AchadoDeRevisao => {
    const quadro = 30 + i * 27;
    return {
      id: `m-${i}`,
      gravidade,
      quadro: gravidade === "nao_verificavel" ? undefined : quadro,
      em: gravidade === "nao_verificavel" ? ([14, 15] as const) : Math.round((quadro / 30) * 100) / 100,
      texto: TEXTOS_DE_ACHADO[i % TEXTOS_DE_ACHADO.length] as string,
      situacao: { tipo: "aberto" },
      miniatura: gravidade === "nao_verificavel" ? undefined : [MINIATURAS.provaA, MINIATURAS.provaB, MINIATURAS.fecho][i % 3],
    };
  });
  return [
    ...achados,
    { id: "r-1", gravidade: "media", quadro: 90, em: 3, texto: "O título sobe 8 px acima da linha de base da trilha.", situacao: { tipo: "resolvido", render: 27 }, miniatura: MINIATURAS.provaA },
    { id: "r-2", gravidade: "alta", quadro: 210, em: 7, texto: "A narração termina 0,4 s depois do último quadro.", situacao: { tipo: "resolvido", render: 27 }, miniatura: MINIATURAS.provaB },
  ];
}

export const DETALHE_REVISAO: DetalheDoItemDados = {
  titulo: "Revisão de contexto limpo · render 31",
  meta: "revisor · Opus 5.5 · 14h40 · 4 min · 4 achados",
  situacao: { tipo: "pronto", conteudo: { tipo: "revisao", veredito: "refazer", achados: ACHADOS_DA_REVISAO, selecionado: "a-126" } },
};

export const DETALHE_CONFERENCIA: DetalheDoItemDados = {
  titulo: "conferir + audio · render 31",
  meta: "pi · 14h32 · 2 achados · LUFS -14,2",
  situacao: {
    tipo: "pronto",
    conteudo: {
      tipo: "conferencia",
      achados: [
        { id: "parado@17.50", texto: "Trecho parado de 0,6 s no marco fecho", resposta: { texto: "hold de leitura planejado, dentro da regra", hora: "14h33" } },
        { id: "salto@10.80", texto: "Salto isolado em 10,8 s" },
      ],
    },
  },
};

export const DETALHE_FOLHA: DetalheDoItemDados = {
  titulo: "Folha dos marcos painel e fecho",
  meta: "pi · 14h33 · 6 quadros",
  situacao: {
    tipo: "pronto",
    conteudo: {
      tipo: "folha",
      quadros: [
        { quadro: 126, em: 4.2, miniatura: MINIATURAS.provaA },
        { quadro: 324, em: 10.8, miniatura: MINIATURAS.provaB },
        { quadro: 30, em: 1, miniatura: MINIATURAS.provaC },
        { quadro: 525, em: 17.5, miniatura: MINIATURAS.fecho },
        { quadro: 140, em: 4.67, miniatura: MINIATURAS.provaA },
        { quadro: 330, em: 11, miniatura: MINIATURAS.provaB },
      ],
    },
  },
};

export const DETALHE_TRATAMENTO: DetalheDoItemDados = {
  titulo: "Tratamento v2 (a fila que esvazia)",
  meta: "pi · 14h20 · a3f9c2e1 · aprovado por você 14h40",
  situacao: {
    tipo: "pronto",
    conteudo: {
      tipo: "tratamento",
      secoes: [
        { titulo: "Para quem e para quê", texto: "Quem assiste: o técnico de campo, no celular, sem som. O problema: o ráti volta da JBS dias depois com assinatura faltando." },
        { titulo: "Estrutura", texto: "A escolhida: a fila que esvazia. Abre no zip chegando, fecha com a fila zerada e o selo verde." },
      ],
      secoesOcultas: 4,
    },
  },
};

export const DETALHE_TELA: DetalheDoItemDados = {
  titulo: "Tela · dossie-copia",
  meta: "capturador · 14h43 · 2880×1800",
  situacao: {
    tipo: "pronto",
    conteudo: {
      tipo: "tela",
      imagem: MINIATURAS.tela,
      abreviacoes: [
        { de: "nome do técnico", para: "William S." },
        { de: "nome da propriedade", para: "Três irmãos" },
        { de: "assinatura do produtor", para: "SVG sintético" },
      ],
    },
  },
};

export const DETALHE_CARREGANDO: DetalheDoItemDados = { titulo: "Revisão de contexto limpo · render 31", situacao: { tipo: "carregando" } };

export const DETALHE_ARQUIVO_AUSENTE: DetalheDoItemDados = {
  titulo: "Prova · render 29",
  meta: "pi · ontem 18h10 · 7be0d415",
  situacao: { tipo: "arquivoAusente", caminho: "out/validacao-atendimentos-2.mp4", substituidoPor: 31 },
};

export const DETALHE_ANTIGO: DetalheDoItemDados = {
  titulo: "Revisão de contexto limpo · render 29",
  meta: "revisor · ontem 18h30 · entregar",
  situacao: { tipo: "antigo", render: 29, atual: 31 },
};

export const DETALHE_RODANDO: DetalheDoItemDados = {
  titulo: "Revisão de contexto limpo · render 31",
  meta: "revisor · Opus 5.5 · começou 14h36",
  situacao: { tipo: "rodando", texto: "O revisor está lendo a folha de 0,5 em 0,5 s · 3 min. Os achados aparecem aqui quando ele terminar." },
};

export const DETALHE_MUITOS_ACHADOS: DetalheDoItemDados = {
  titulo: "Revisão de contexto limpo · render 27",
  meta: "revisor · 13h10 · 20 achados",
  situacao: { tipo: "pronto", conteudo: { tipo: "revisao", achados: muitosAchados() } },
};
