// As regras da moldura que não dependem de tela: iniciais, busca, linhas da lista, situação de cada fase, o que o
// pi diz, formatação de números e tempos e o agrupamento dos achados. Funções puras, testadas em logica.test.ts.
import {
  FASES,
  type AchadoDeRevisao,
  type CabecalhoDados,
  type FaseId,
  type Gravidade,
  type StatusDoPi,
  type TipoDeItem,
  type VideoAtivo,
  type VideoDaLista,
  type ItemDoFeedDados,
} from "../../dados/moldura";

// ---------------------------------------------------------------------------------------------------------------
// Texto

/** 3720 vira "3.720" (separador de milhar do português, sem depender do ICU do runtime). */
export function milhar(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** 0.43 vira "US$ 0,43"; abaixo de dez centavos, três casas ("US$ 0,043"). */
export function dolares(n: number): string {
  if (n === 0) return "US$ 0";
  return `US$ ${n.toFixed(n < 0.1 ? 3 : 2).replace(".", ",")}`;
}

/** 4.2 vira "04,20"; 18.67 vira "18,67": segundos com vírgula e duas casas, como no timecode do player. */
export function segundos(s: number): string {
  const [inteiro, frac] = s.toFixed(2).split(".") as [string, string];
  return `${inteiro.padStart(2, "0")},${frac}`;
}

/** `00:04,20` ou, para um trecho, `00:12,00 a 00:13,00`. */
export function tempoDoAchado(em: number | readonly [number, number]): string {
  const um = (s: number) => `00:${segundos(s)}`;
  return typeof em === "number" ? um(em) : `${um(em[0])} a ${um(em[1])}`;
}

const sem_acento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// ---------------------------------------------------------------------------------------------------------------
// Lateral

const LIGACOES = new Set(["de", "da", "do", "das", "dos", "em", "no", "na", "por", "para", "com", "e", "a", "o", "um", "uma"]);

/** As iniciais da lateral recolhida: a primeira letra das duas primeiras palavras que dizem algo ("Reserva de horário" é RH). */
export function iniciais(titulo: string): string {
  const significativas = (palavras: string[]) => palavras.filter((p) => p !== "" && !/^\d+$/.test(p) && !LIGACOES.has(sem_acento(p)));
  let palavras = significativas(titulo.split(/\s+/u));
  // Um slug ("validacao-atendimentos") é uma palavra só: as partes dele fazem o papel das palavras.
  if (palavras.length < 2) palavras = significativas(titulo.split(/[^\p{L}\p{N}]+/u));
  const letras = palavras.slice(0, 2).map((p) => (p.match(/\p{L}/u)?.[0] ?? p[0] ?? "").toUpperCase());
  return letras.length > 0 ? letras.join("") : titulo.slice(0, 2).toUpperCase();
}

/** Acha pelo título ou pelo slug, sem ligar para caixa nem acento. Busca vazia acha tudo. */
export function acha(video: VideoDaLista, busca: string): boolean {
  const termo = sem_acento(busca.trim());
  return termo === "" || sem_acento(video.titulo).includes(termo) || sem_acento(video.slug).includes(termo);
}

/** O que a segunda linha da lateral diz: a fase e, se há algo a dizer, o estado do pi. */
export function subtituloDoVideo(v: VideoAtivo): string {
  if (v.pi === "espera") return `${v.fase} · espera você`;
  if (v.pi === "trabalhando") return `${v.fase} · pi trabalhando`;
  return v.fase;
}

export type LinhaDaLateral =
  | { tipo: "grupo"; id: string; rotulo: string }
  | { tipo: "video"; video: VideoDaLista }
  | { tipo: "legados"; total: number; aberto: boolean }
  | { tipo: "vazio" }
  | { tipo: "semResultado"; busca: string };

/**
 * As linhas da lista, na ordem em que aparecem. Uma lista plana (e não dois grupos aninhados) porque é o que a lista
 * virtual precisa: cada linha tem a sua altura. Sem vídeo nenhum vem só `vazio`.
 */
export function linhasDaLateral(videos: readonly VideoDaLista[], busca: string, legadosAbertos: boolean): LinhaDaLateral[] {
  if (videos.length === 0) return [{ tipo: "vazio" }];
  const achados = videos.filter((v) => acha(v, busca));
  if (achados.length === 0) return [{ tipo: "semResultado", busca: busca.trim() }];
  const andamento = achados.filter((v) => !v.legado);
  const legados = achados.filter((v) => v.legado);
  const linhas: LinhaDaLateral[] = [];
  if (andamento.length > 0) linhas.push({ tipo: "grupo", id: "andamento", rotulo: "Em andamento" }, ...andamento.map((video): LinhaDaLateral => ({ tipo: "video", video })));
  if (legados.length > 0) {
    linhas.push({ tipo: "legados", total: legados.length, aberto: legadosAbertos });
    if (legadosAbertos) linhas.push(...legados.map((video): LinhaDaLateral => ({ tipo: "video", video })));
  }
  return linhas;
}

/** Os vídeos que a lateral recolhida mostra: só os que têm estado (legado não tem sigla). */
export const videosDaColuna = (videos: readonly VideoDaLista[], busca = ""): VideoAtivo[] => videos.filter((v): v is VideoAtivo => !v.legado && !("ilegivel" in v) && acha(v, busca));

// ---------------------------------------------------------------------------------------------------------------
// Cabeçalho

export type SituacaoDaFase = "feita" | "atual" | "espera" | "futura" | "pulada";

/**
 * A situação de cada fase na trilha. Antes da atual é feita, a atual é verde (ou âmbar com a mão, se o pi espera você),
 * depois é futura. A fase 6 de um vídeo sem voz é pulada. Sem fase (vídeo legado) tudo é futuro.
 */
export function situacaoDasFases(dados: Pick<CabecalhoDados, "fase" | "pi" | "semVoz" | "legado">): Record<FaseId, SituacaoDaFase> {
  const atual = dados.legado || dados.fase === undefined ? -1 : FASES.findIndex((f) => f.id === dados.fase);
  const entries = FASES.map((f, i): [FaseId, SituacaoDaFase] => {
    if (f.id === "narracao" && dados.semVoz === true) return [f.id, "pulada"];
    if (atual < 0) return [f.id, "futura"];
    if (i < atual) return [f.id, "feita"];
    if (i === atual) return [f.id, dados.pi?.estado === "espera" ? "espera" : "atual"];
    return [f.id, "futura"];
  });
  return Object.fromEntries(entries) as Record<FaseId, SituacaoDaFase>;
}

/** O pedido de revisão só existe nas fases prova e completo, e não num vídeo legado. */
export const podePedirRevisao = (dados: Pick<CabecalhoDados, "fase" | "legado">): boolean => dados.legado !== true && (dados.fase === "prova" || dados.fase === "completo");

/** O texto da pílula do status do pi. */
export function textoDoStatus(pi: StatusDoPi): string {
  switch (pi.estado) {
    case "pronto":
      return "pi pronto";
    case "espera":
      return "pi espera você";
    case "trabalhando":
      return pi.detalhe ? `pi trabalhando · ${pi.detalhe}` : "pi trabalhando";
    case "parado":
      return pi.detalhe ? `pi parado: ${pi.detalhe}` : "pi parado";
  }
}

/** O que a voz custou no vídeo, em dólares, só como informação: não há orçamento nem limite. */
export const custoDoVideo = (c: { gasto: number }): string => `${dolares(c.gasto)} gastos`;

// ---------------------------------------------------------------------------------------------------------------
// Feed

export const ICONE_DO_TIPO: Record<TipoDeItem, string> = {
  prova: "clapperboard",
  render: "clapperboard",
  folha: "images",
  revisao: "scan-eye",
  conferencia: "scan-search",
  tratamento: "file-text",
  tela: "image",
};

export const ROTULO_DO_TIPO: Record<TipoDeItem, string> = {
  prova: "prova",
  render: "render",
  folha: "folha",
  revisao: "revisão",
  conferencia: "conferência",
  tratamento: "tratamento",
  tela: "tela",
};

/** "prova · render 31", ou só "tratamento". */
export const linhaDoTipo = (i: Pick<ItemDoFeedDados, "tipo" | "referencia">): string => (i.referencia ? `${ROTULO_DO_TIPO[i.tipo]} · ${i.referencia}` : ROTULO_DO_TIPO[i.tipo]);

/** A linha mono do item: quem, quando e o resto, separados por " · ". */
export const metaDoItem = (i: Pick<ItemDoFeedDados, "autor" | "hora" | "extras">): string => [i.autor, i.hora, ...(i.extras ?? [])].filter((p) => p !== "").join(" · ");

/** "4 achados", "1 achado", "2 achados · 1 aberto". */
export function textoDosAchados(a: { total: number; abertos?: number }): string {
  const base = `${a.total} ${a.total === 1 ? "achado" : "achados"}`;
  if (a.abertos === undefined || a.abertos === 0) return base;
  return `${base} · ${a.abertos} ${a.abertos === 1 ? "aberto" : "abertos"}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Detalhe

export const ROTULO_DA_GRAVIDADE: Record<Gravidade, string> = { alta: "alta", media: "média", baixa: "baixa", nao_verificavel: "não verificável" };
const ORDEM_DA_GRAVIDADE: readonly Gravidade[] = ["alta", "media", "baixa", "nao_verificavel"];

export type GrupoDeAchados = { id: Gravidade | "resolvidos"; rotulo: string; achados: AchadoDeRevisao[] };

/** Agrupa por gravidade, na ordem alta, média, baixa, não verificável; os resolvidos saem dos grupos e vão para o fim. */
export function agruparAchados(achados: readonly AchadoDeRevisao[]): GrupoDeAchados[] {
  const resolvido = (a: AchadoDeRevisao) => a.situacao.tipo === "resolvido";
  const grupos: GrupoDeAchados[] = ORDEM_DA_GRAVIDADE.map((g) => ({ id: g, rotulo: ROTULO_DA_GRAVIDADE[g], achados: achados.filter((a) => a.gravidade === g && !resolvido(a)) }));
  grupos.push({ id: "resolvidos", rotulo: "resolvidos", achados: achados.filter(resolvido) });
  return grupos.filter((g) => g.achados.length > 0);
}

/** Quantos achados abertos de cada gravidade: as pílulas de contagem do alto ("1 alta · 2 média"). */
export function contagemPorGravidade(achados: readonly AchadoDeRevisao[]): { gravidade: Gravidade; total: number }[] {
  return ORDEM_DA_GRAVIDADE.map((g) => ({ gravidade: g, total: achados.filter((a) => a.gravidade === g).length })).filter((c) => c.total > 0);
}

/** Acima disto o detalhe agrupa por gravidade em vez de listar todos. */
export const LIMITE_PARA_AGRUPAR = 8;

/** "q126 · 00:04,20 · painel", ou só o trecho quando não há quadro. */
export function lugarDoAchado(a: Pick<AchadoDeRevisao, "quadro" | "em" | "marco">): string {
  return [a.quadro !== undefined ? `q${a.quadro}` : undefined, tempoDoAchado(a.em), a.marco].filter((p): p is string => p !== undefined).join(" · ");
}

/** "q126 · 04,20" no rótulo da grade da folha. */
export const rotuloDoQuadro = (q: { quadro: number; em: number }): string => `q${q.quadro} · ${segundos(q.em)}`;

/** As linhas do popover de uma fase: o resumo que o harness tem, ou o que dizer quando não há. */
export function linhasDoResumo(situacao: SituacaoDaFase, resumo?: { linhas: readonly string[] }): readonly string[] {
  if (resumo && resumo.linhas.length > 0) return resumo.linhas;
  if (situacao === "pulada") return ["Pulada: o vídeo não tem narração"];
  return situacao === "futura" ? ["Ainda não começou"] : ["Sem registro desta fase"];
}
