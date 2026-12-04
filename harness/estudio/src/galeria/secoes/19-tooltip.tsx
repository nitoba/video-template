import { espaco } from "../../tema/tokens";
import { Botao } from "../../componentes/base/botao";
import { Tooltip } from "../../componentes/base/tooltip";
import { Linha } from "../../componentes/base/caixa";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

export default definirSecao({
  id: "tooltip",
  titulo: "Tooltip",
  grupo: "Primitivas",
  ordem: 100,
  descricao: "Nome da ação, no hover e no foco.",
  largura: 1200,
  altura: 400,
  Conteudo: () => (
    <Pagina titulo="Tooltip" descricao="Aparece em 350 ms no hover e no foco por teclado, some em 120 ms. Todo botão só de ícone leva um. Superfície opaca, borda de 1 px, a sombra shadow.">
      <Bloco titulo="Lados">
        <Linha e={{ gap: espaco[12], paddingTop: espaco[12], paddingBottom: espaco[12], paddingLeft: espaco[12] }}>
          <Celula legenda="top">
            <Tooltip texto="Anexar arquivo" abertoInicial lado="top"><Botao familia="semBorda" somenteIcone icone="paperclip" rotuloAcessivel="Anexar" /></Tooltip>
          </Celula>
          <Celula legenda="bottom com atalho">
            <Tooltip texto="Buscar ou comando" atalho="Ctrl K" abertoInicial lado="bottom"><Botao familia="semBorda" somenteIcone icone="search" rotuloAcessivel="Buscar" /></Tooltip>
          </Celula>
          <Celula legenda="botão com dica">
            <Botao familia="comBorda" somenteIcone icone="panel-right" rotuloAcessivel="Painel" dica="Painel do vídeo" testId="botao-com-dica" />
          </Celula>
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
