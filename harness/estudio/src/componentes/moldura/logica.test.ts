import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ACHADOS_DA_REVISAO,
  CABECALHO_ESPERA,
  CABECALHO_LEGADO,
  CABECALHO_PRONTO,
  CABECALHO_SEM_VOZ,
  CABECALHO_VENCIDO,
  FASES,
  FEED_DO_VIDEO,
  MINIATURAS,
  VIDEOS_DA_LATERAL,
  muitosAchados,
  muitosItens,
  muitosVideos,
} from "../../dados/moldura";
import {
  ICONE_DO_TIPO,
  acha,
  agruparAchados,
  contagemPorGravidade,
  custoDoVideo,
  iniciais,
  linhaDoTipo,
  linhasDaLateral,
  lugarDoAchado,
  metaDoItem,
  milhar,
  podePedirRevisao,
  rotuloDoQuadro,
  segundos,
  situacaoDasFases,
  subtituloDoVideo,
  tempoDoAchado,
  textoDoStatus,
  textoDosAchados,
  videosDaColuna,
} from "./logica";
import { imagemAbre } from "./pecas";

describe("texto", () => {
  it("separa milhar com ponto", () => {
    expect([milhar(0), milhar(950), milhar(3720), milhar(12480), milhar(1234567)]).toEqual(["0", "950", "3.720", "12.480", "1.234.567"]);
    expect(custoDoVideo({ gasto: 1240 })).toBe("1.240 créditos gastos");
  });
  it("escreve segundos com vírgula e tempo de achado como o player", () => {
    expect(segundos(4.2)).toBe("04,20");
    expect(tempoDoAchado(4.2)).toBe("00:04,20");
    expect(tempoDoAchado([12, 13])).toBe("00:12,00 a 00:13,00");
    expect(rotuloDoQuadro({ quadro: 126, em: 4.2 })).toBe("q126 · 04,20");
  });
  it("conta achados no singular e no plural", () => {
    expect(textoDosAchados({ total: 1 })).toBe("1 achado");
    expect(textoDosAchados({ total: 4 })).toBe("4 achados");
    expect(textoDosAchados({ total: 2, abertos: 1 })).toBe("2 achados · 1 aberto");
    expect(textoDosAchados({ total: 3, abertos: 2 })).toBe("3 achados · 2 abertos");
  });
});

describe("lateral", () => {
  it("tira as iniciais como o desenho: VA, EL, RH, AE", () => {
    expect(["Validação de atendimentos 2", "Exportação em lote", "Reserva de horário", "Alertas por e-mail", "Dossiê do produtor"].map(iniciais)).toEqual(["VA", "EL", "RH", "AE", "DP"]);
  });
  it("tira iniciais de um slug e de um título de uma palavra", () => {
    expect(iniciais("validacao-atendimentos")).toBe("VA");
    expect(iniciais("Dossiê")).toBe("D");
  });
  it("busca pelo título ou pelo slug, sem ligar para acento nem caixa", () => {
    const [validacao] = VIDEOS_DA_LATERAL;
    expect(acha(validacao!, "VALIDACAO")).toBe(true);
    expect(acha(validacao!, "  atendimentos 2 ")).toBe(true);
    expect(acha(validacao!, "zzz")).toBe(false);
    expect(acha(validacao!, "")).toBe(true);
  });
  it("monta as linhas: grupo, vídeos, grupo de legados e os legados quando aberto", () => {
    const linhas = linhasDaLateral(VIDEOS_DA_LATERAL, "", true);
    expect(linhas[0]).toEqual({ tipo: "grupo", id: "andamento", rotulo: "Em andamento" });
    expect(linhas.filter((l) => l.tipo === "video")).toHaveLength(VIDEOS_DA_LATERAL.length);
    expect(linhas.find((l) => l.tipo === "legados")).toEqual({ tipo: "legados", total: 9, aberto: true });
    expect(linhasDaLateral(VIDEOS_DA_LATERAL, "", false).filter((l) => l.tipo === "video")).toHaveLength(5);
  });
  it("lista vazia e busca sem resultado têm a sua linha", () => {
    expect(linhasDaLateral([], "", true)).toEqual([{ tipo: "vazio" }]);
    expect(linhasDaLateral(VIDEOS_DA_LATERAL, " zzz ", true)).toEqual([{ tipo: "semResultado", busca: "zzz" }]);
  });
  it("a segunda linha diz a fase e, se há algo a dizer, o estado do pi", () => {
    const [espera, trabalhando, pronto] = VIDEOS_DA_LATERAL;
    expect(subtituloDoVideo(espera as never)).toBe("prova · espera você");
    expect(subtituloDoVideo(trabalhando as never)).toBe("tratamento · pi trabalhando");
    expect(subtituloDoVideo(pronto as never)).toBe("material");
  });
  it("a coluna recolhida só tem vídeo com histórico", () => {
    expect(videosDaColuna(VIDEOS_DA_LATERAL)).toHaveLength(5);
  });
  it("uma lista de 60 vídeos tem slugs únicos", () => {
    const lista = muitosVideos(48, 12);
    expect(lista).toHaveLength(60);
    expect(new Set(lista.map((v) => v.slug)).size).toBe(60);
  });
});

describe("cabeçalho", () => {
  it("antes da atual é feita, a atual é verde e as outras são futuras", () => {
    const s = situacaoDasFases(CABECALHO_PRONTO);
    expect(FASES.map((f) => s[f.id])).toEqual(["feita", "feita", "atual", "futura", "futura", "futura", "futura", "futura"]);
  });
  it("a fase que espera você é âmbar", () => {
    expect(situacaoDasFases(CABECALHO_ESPERA).prova).toBe("espera");
  });
  it("sem voz pula a narração, em qualquer posição da trilha", () => {
    expect(situacaoDasFases(CABECALHO_SEM_VOZ).narracao).toBe("pulada");
    expect(situacaoDasFases(CABECALHO_SEM_VOZ).completo).toBe("atual");
  });
  it("vídeo legado tem a trilha toda futura", () => {
    expect(Object.values(situacaoDasFases(CABECALHO_LEGADO)).every((v) => v === "futura")).toBe(true);
  });
  it("Pedir revisão só em prova e completo, e nunca em legado", () => {
    expect(FASES.filter((f) => podePedirRevisao({ fase: f.id })).map((f) => f.id)).toEqual(["prova", "completo"]);
    expect(podePedirRevisao({ fase: "prova", legado: true })).toBe(false);
    expect(podePedirRevisao(CABECALHO_VENCIDO)).toBe(false);
  });
  it("o status do pi diz o que ele faz", () => {
    expect(textoDoStatus({ estado: "pronto" })).toBe("pi pronto");
    expect(textoDoStatus({ estado: "espera" })).toBe("pi espera você");
    expect(textoDoStatus({ estado: "trabalhando", detalhe: "render 1m 12s" })).toBe("pi trabalhando · render 1m 12s");
    expect(textoDoStatus({ estado: "trabalhando" })).toBe("pi trabalhando");
    expect(textoDoStatus({ estado: "parado" })).toBe("pi parado");
  });
});

describe("feed", () => {
  it("monta a linha do tipo e a linha mono do item", () => {
    const [prova, , , tratamento] = FEED_DO_VIDEO;
    expect(linhaDoTipo(prova!)).toBe("prova · render 31");
    expect(linhaDoTipo(tratamento!)).toBe("tratamento");
    expect(metaDoItem(prova!)).toBe("pi · 14h31 · 18,7 s · 5e1b");
    expect(metaDoItem(tratamento!)).toBe("pi · 14h20 · a3f9c2e1");
  });
  it("todo tipo tem um ícone que existe no Lucide", () => {
    const dir = join(dirname(createRequire(import.meta.url).resolve("lucide-static/package.json")), "icons");
    const faltando = [...Object.values(ICONE_DO_TIPO), "image-off", "inbox", "message-circle", "scan-eye", "coins", "circle-dot", "hand", "minus", "message-square-reply", "eye-off", "history", "file-x", "send", "circle-check", "maximize-2", "panel-left-open", "panel-left-close"].filter((n) => !existsSync(join(dir, `${n}.svg`)));
    expect(faltando).toEqual([]);
  });
  it("as amostras da galeria existem e a que não existe é detectada", () => {
    expect(Object.values(MINIATURAS).every(imagemAbre)).toBe(true);
    expect(imagemAbre("/nao/existe.jpg")).toBe(false);
    expect(imagemAbre(undefined)).toBe(false);
  });
  it("itens de uma lista longa têm id único", () => {
    expect(new Set(muitosItens(60).map((i) => i.id)).size).toBe(60);
  });
});

describe("achados", () => {
  it("conta por gravidade, incluindo o resolvido", () => {
    expect(contagemPorGravidade(ACHADOS_DA_REVISAO)).toEqual([
      { gravidade: "alta", total: 1 },
      { gravidade: "media", total: 2 },
      { gravidade: "nao_verificavel", total: 1 },
    ]);
  });
  it("agrupa os 20 achados: 3 altas, 9 médias, 5 baixas, 1 não verificável e 2 resolvidos, na ordem", () => {
    const grupos = agruparAchados(muitosAchados());
    expect(grupos.map((g) => [g.id, g.achados.length])).toEqual([["alta", 3], ["media", 9], ["baixa", 5], ["nao_verificavel", 1], ["resolvidos", 2]]);
    expect(grupos.flatMap((g) => g.achados)).toHaveLength(20);
  });
  it("descreve o lugar do achado com e sem quadro", () => {
    expect(lugarDoAchado(ACHADOS_DA_REVISAO[0]!)).toBe("q126 · 00:04,20 · painel");
    expect(lugarDoAchado(ACHADOS_DA_REVISAO[3]!)).toBe("00:12,00 a 00:13,00");
  });
});
