import { espaco } from "../../tema/tokens";
import { Linha } from "../../componentes/base/caixa";
import { DetalheDoItem, PainelDeExemplo } from "../../componentes/moldura";
import { DETALHE_ANTIGO, DETALHE_ARQUIVO_AUSENTE, DETALHE_CARREGANDO, DETALHE_MUITOS_ACHADOS, DETALHE_RODANDO } from "../../dados/moldura";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

export default definirSecao({
  id: "detalhe-do-item-estados",
  titulo: "Detalhe do item · estados",
  grupo: "Moldura",
  ordem: 64,
  descricao: "Carregando, arquivo que sumiu, item antigo, revisão rodando e 20 achados.",
  largura: 1424,
  altura: 1648,
  Conteudo: () => (
    <Pagina titulo="Detalhe do item · estados" descricao="O que o painel mostra quando o item não está no caminho feliz. Cada problema fica no próprio item, com o que fazer, e nunca numa faixa do app. Com mais de oito achados a revisão agrupa por gravidade e recolhe os resolvidos.">
      <Bloco titulo="Sem o caminho feliz">
        <Linha e={{ gap: espaco[8], alignItems: "start" }}>
          <Celula legenda="carregando o item: esqueleto no layout final" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_CARREGANDO} /></PainelDeExemplo>
          </Celula>
          <Celula legenda="arquivo que sumiu do disco" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_ARQUIVO_AUSENTE} /></PainelDeExemplo>
          </Celula>
          <Celula legenda="item antigo: há um render mais novo" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_ANTIGO} /></PainelDeExemplo>
          </Celula>
        </Linha>
        <Linha e={{ gap: espaco[8], alignItems: "start" }}>
          <Celula legenda="revisão ainda rodando" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_RODANDO} /></PainelDeExemplo>
          </Celula>
          <Celula legenda="muitos achados (20): agrupados por gravidade, os resolvidos recolhidos" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_MUITOS_ACHADOS} /></PainelDeExemplo>
          </Celula>
          <Celula legenda="os mesmos 20, com a gravidade média aberta" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_MUITOS_ACHADOS} gruposAbertos={["media", "resolvidos"]} /></PainelDeExemplo>
          </Celula>
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
