// Os arquivos do vídeo como itens do menu "@" do composer. A ponte devolve caminhos relativos à raiz do template
// (`src/videos/<slug>/tratamento.md`, `public/<slug>/telas/lista.png`); o item mostra só o nome e a pasta de apoio, e
// o que entra no texto é o caminho inteiro, em texto simples, que o pi lê (a ferramenta `read` abre o caminho como está).
import type { ItemDoMenuDoComposer } from "./composer";

/** Quantos itens o menu mostra de uma vez: a camada flutua acima da caixa e não rola. Digitar mais afina a busca. */
export const MAXIMO_NO_MENU_DE_ARQUIVOS = 8;

const ICONE_POR_EXTENSAO: Record<string, string> = {
  md: "file-text",
  txt: "file-text",
  json: "file-json",
  jsonl: "file-json",
  ts: "file-code",
  tsx: "file-code",
  mjs: "file-code",
  js: "file-code",
  png: "image",
  jpg: "image",
  jpeg: "image",
  webp: "image",
  svg: "image",
  mp4: "film",
  wav: "music",
  mp3: "music",
};

/** O ícone do arquivo pela extensão; o que não se conhece é um arquivo comum. */
export const iconeDoArquivo = (caminho: string): string => ICONE_POR_EXTENSAO[caminho.split(".").at(-1)?.toLowerCase() ?? ""] ?? "file";

export function itensDeArquivos(caminhos: readonly string[]): ItemDoMenuDoComposer[] {
  return caminhos.map((caminho) => {
    const i = caminho.lastIndexOf("/");
    return { id: caminho, icone: iconeDoArquivo(caminho), rotulo: caminho, exibir: caminho.slice(i + 1), detalhe: i < 0 ? "" : caminho.slice(0, i) };
  });
}
