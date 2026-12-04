// Dados de exemplo da área Mídia (player e painel do produto), tirados do vídeo `out/prova-direcao.mp4` e das capturas
// de docs/harness/amostras/. A galeria e os testes usam isto; o app real recebe o mesmo formato do feed do vídeo.
import { fileURLToPath } from "node:url";
import type { AchadoDoVideo, CapturaDeTela, ComentarioDoVideo, MarcaDoVideo } from "../componentes/midia/tipos";

const raiz = (caminho: string) => fileURLToPath(new URL(`../../../../${caminho}`, import.meta.url));

/** O render de verdade da prova: 1920x1080, 30 fps, 560 quadros (18,67 s), com áudio. Só leitura. */
export const VIDEO_DA_PROVA = { caminho: raiz("out/prova-direcao.mp4"), fps: 30, quadros: 560, duracao: 560 / 30 } as const;

/** Quadros fixos da prova (JPEG), para as seções da galeria que não tocam: o do q126, o do q324 e o do q525. */
export const QUADROS_DA_PROVA = {
  q126: raiz("docs/harness/amostras/prova-4.2.jpg"),
  q324: raiz("docs/harness/amostras/prova-10.8.jpg"),
  q525: raiz("docs/harness/amostras/prova-17.5.jpg"),
} as const;

/** Os cinco marcos do quadro de referência (player.png), medidos na linha do tempo. */
export const MARCAS_DA_PROVA: MarcaDoVideo[] = [
  { id: "abertura", rotulo: "abertura", tempo: 0.6 },
  { id: "painel", rotulo: "painel", tempo: 4.1 },
  { id: "fila", rotulo: "fila", tempo: 8.8 },
  { id: "assinatura", rotulo: "assinatura", tempo: 13.3 },
  { id: "fecho", rotulo: "fecho", tempo: 17.4 },
];

export const COMENTARIOS_DA_PROVA: ComentarioDoVideo[] = [
  {
    id: "c1",
    numero: 1,
    quadro: 126,
    x: 0.383,
    y: 0.365,
    alvo: { arquivo: "Video.tsx", linha: 142, componente: "CardTexto" },
    mensagens: [
      { id: "m1", autor: "voce", hora: "14h45", texto: "O destaque amarelo entra cedo demais: espera a segunda linha aparecer." },
      { id: "m2", autor: "pi", hora: "14h45", situacao: "entregue", texto: "Atrasei o destaque para o marco painel + 0,8 s. Publiquei a prova 32." },
    ],
  },
  {
    id: "c2",
    numero: 2,
    quadro: 525,
    x: 0.5,
    y: 0.62,
    mensagens: [{ id: "m3", autor: "voce", hora: "14h52", texto: "O fecho segura demais antes do logo." }],
  },
];

export const ACHADOS_DA_PROVA: AchadoDoVideo[] = [{ id: "a1", quadro: 324, titulo: "Salto em 10,8 s" }];

// ---------------------------------------------------------------------------------------------- painel do produto

/** As quatro miniaturas do quadro tela_produto.png: duas capturadas, duas por vir. */
export const CAPTURAS_DO_PRODUTO: CapturaDeTela[] = [
  { id: "lista", legenda: "lista", imagem: raiz("docs/harness/amostras/produto-lista.jpg") },
  { id: "dossie-copia", legenda: "dossie-copia", imagem: raiz("docs/harness/amostras/produto-dossie-copia.jpg") },
  { id: "comparacao", legenda: "comparacao…" },
  { id: "cms-regras", legenda: "cms-regras" },
];

/** A tela da lista do produto (captura real), usada como página nos estados estáticos. */
export const PAGINA_DO_PRODUTO = raiz("docs/harness/amostras/produto-lista.jpg");

export const URL_DO_PRODUTO = "localhost:4200/#/operacoes/validacao";

/** A linha "Bloqueado:" do quadro de referência. */
export const BLOQUEIO_DE_EXEMPLO = { metodo: "POST", caminho: "/api/atendimentos/63157/dispensar", hora: "14h43" } as const;
