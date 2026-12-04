import { espaco, type NomeCor } from "../../tema/tokens";
import { Indicador } from "../../componentes/base/indicador";
import { Linha } from "../../componentes/base/caixa";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

const CORES: NomeCor[] = ["text", "textMuted", "primary", "infoStrong", "warnStrong", "dangerStrong"];

export default definirSecao({
  id: "indicador",
  titulo: "Indicador",
  grupo: "Primitivas",
  ordem: 130,
  descricao: "Arco de progresso: gira ou mede.",
  largura: 1200,
  altura: 640,
  Conteudo: () => (
    <Pagina titulo="Indicador" descricao="O GPUIX não tem rotação: o arco gira porque o caminho do SVG é regenerado a cada quadro (24 por segundo, 24 posições, num relógio). Com redução de movimento fica parado. Com `progresso` mede de 0 a 1 e não anima.">
      <Bloco titulo="Indeterminado" descricao="Nesta foto o arco está numa posição qualquer: a captura fora da tela não mostra o movimento.">
        <Linha e={{ gap: espaco[8], alignItems: "center" }}>
          {[12, 16, 20, 24, 32].map((t) => <Celula key={t} legenda={`${t} px`}><Indicador tamanho={t} /></Celula>)}
        </Linha>
      </Bloco>
      <Bloco titulo="Cores">
        <Linha e={{ gap: espaco[8], alignItems: "center" }}>
          {CORES.map((c) => <Celula key={c} legenda={c}><Indicador tamanho={20} cor={c} /></Celula>)}
        </Linha>
      </Bloco>
      <Bloco titulo="Determinado">
        <Linha e={{ gap: espaco[8], alignItems: "center" }}>
          {[0.1, 0.25, 0.5, 0.75, 1].map((p) => <Celula key={p} legenda={`${Math.round(p * 100)}%`}><Indicador tamanho={32} progresso={p} cor="primary" traco={2.5} /></Celula>)}
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
