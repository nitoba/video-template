import { espaco } from "../../tema/tokens";
import { Linha } from "../../componentes/base/caixa";
import { PainelDoProduto, type PainelDoProdutoProps } from "../../componentes/midia/painel-do-produto";
import { CAPTURAS_DO_PRODUTO, URL_DO_PRODUTO } from "../../dados/midia";
import { definirSecao } from "../secao";
import { Celula, Pagina } from "../kit";
import { MoldeDoPainel } from "./71-painel-do-produto";

const base: PainelDoProdutoProps = { fase: "nunca-aberto", url: URL_DO_PRODUTO, capturas: CAPTURAS_DO_PRODUTO.slice(0, 2), totalDeCapturas: 6 };

const estados: { legenda: string; props: Partial<PainelDoProdutoProps> }[] = [
  { legenda: "nunca aberto", props: { fase: "nunca-aberto" } },
  { legenda: "abrindo", props: { fase: "abrindo" } },
  { legenda: "servidor fora", props: { fase: "servidor-fora" } },
  { legenda: "navegador ausente", props: { fase: "navegador-ausente" } },
  { legenda: "baixando o navegador (37%)", props: { fase: "baixando", progressoDoDownload: 0.37 } },
  { legenda: "navegador travou", props: { fase: "travou" } },
];

export default definirSecao({
  id: "72-painel-sem-pagina",
  titulo: "Painel sem página",
  grupo: "Mídia",
  ordem: 72,
  descricao: "O painel do produto quando não há página para mostrar.",
  largura: 1312,
  altura: 2320,
  Conteudo: () => (
    <Pagina titulo="Painel sem página" descricao="Os estados em que a página não está na tela: o produto nunca foi aberto, abrindo, o servidor não respondeu, o navegador de captura não está instalado (com o download) ou parou de responder. Cada um diz o que houve e oferece a ação, e a barra de endereço fica à vista.">
      <Linha e={{ gap: espaco[8], flexWrap: "wrap" }}>
        {estados.map((s) => (
          <Celula key={s.legenda} legenda={s.legenda}>
            <MoldeDoPainel>
              <PainelDoProduto {...base} {...s.props} />
            </MoldeDoPainel>
          </Celula>
        ))}
      </Linha>
    </Pagina>
  ),
});
