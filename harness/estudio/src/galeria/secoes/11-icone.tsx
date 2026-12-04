import { espaco, type NomeCor } from "../../tema/tokens";
import { Linha } from "../../componentes/base/caixa";
import { Icone, type NomeIcone } from "../../componentes/base/icone";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

/** Os ícones que o desenho usa (quadros de referência), por tema. */
const USADOS: ReadonlyArray<readonly [string, readonly NomeIcone[]]> = [
  ["ações", ["check", "x", "plus", "undo-2", "message-square", "wrench", "send", "paperclip", "copy", "trash-2", "download", "refresh-cw"]],
  ["navegação", ["chevron-down", "chevron-right", "chevron-up", "arrow-up", "panel-left", "panel-right", "maximize-2", "search", "settings", "ellipsis"]],
  ["vídeo", ["play", "pause", "skip-back", "skip-forward", "volume-2", "film", "clapperboard", "captions", "scan-search", "globe", "image", "file-text"]],
  ["estado", ["info", "circle-check", "triangle-alert", "circle-alert", "hand", "shield-check", "loader", "clock", "terminal", "key-round", "zap", "coins"]],
];
const TAMANHOS = [12, 16, 20, 24] as const;
const CORES: NomeCor[] = ["text", "textMuted", "accentText", "warnText", "dangerText", "infoText"];

export default definirSecao({
  id: "icone",
  titulo: "Ícone",
  grupo: "Primitivas",
  ordem: 20,
  descricao: "Lucide por nome, monocromático: a cor vem de um papel.",
  largura: 1200,
  altura: 1056,
  Conteudo: () => (
    <Pagina titulo="Ícone" descricao="Lucide (lucide-static, versão exata) pelo nome do arquivo, traço fino (1,75). O GPUIX pinta o SVG como uma forma só, tingida por `color`: um ícone, uma cor. Ilustração colorida entra como imagem.">
      {USADOS.map(([tema, nomes]) => (
        <Bloco key={tema} titulo={tema}>
          <Linha e={{ flexWrap: "wrap", gap: espaco[5] }}>
            {nomes.map((n) => (
              <Celula key={n} legenda={n} largura={110}>
                <Icone nome={n} tamanho={20} />
              </Celula>
            ))}
          </Linha>
        </Bloco>
      ))}
      <Bloco titulo="Tamanhos e cores">
        <Linha e={{ gap: espaco[6], alignItems: "center" }}>
          {TAMANHOS.map((t) => (
            <Celula key={t} legenda={`${t} px`}>
              <Icone nome="wrench" tamanho={t} />
            </Celula>
          ))}
          {CORES.map((c) => (
            <Celula key={c} legenda={c}>
              <Icone nome="circle-check" tamanho={20} cor={c} />
            </Celula>
          ))}
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
