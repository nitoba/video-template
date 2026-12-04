import { cor, espaco, raio } from "../../tema/tokens";
import { Caixa, Coluna, Linha } from "../../componentes/base/caixa";
import { PainelDoProduto, type PainelDoProdutoProps } from "../../componentes/midia/painel-do-produto";
import { BLOQUEIO_DE_EXEMPLO, CAPTURAS_DO_PRODUTO, PAGINA_DO_PRODUTO, URL_DO_PRODUTO } from "../../dados/midia";
import { definirSecao } from "../secao";
import { Celula, Pagina } from "../kit";

/** A coluna do painel direito do app: 560 px de largura útil, num fundo de superfície. */
export const MoldeDoPainel = ({ children }: { children: React.ReactNode }) => (
  <Caixa e={{ width: 584, padding: espaco[3], backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg }} nome="MoldeDoPainel">
    {children}
  </Caixa>
);

const aoVivo: PainelDoProdutoProps = {
  fase: "ao-vivo",
  url: URL_DO_PRODUTO,
  src: PAGINA_DO_PRODUTO,
  qps: 60,
  capturas: CAPTURAS_DO_PRODUTO,
  totalDeCapturas: 6,
  bloqueio: BLOQUEIO_DE_EXEMPLO,
};

export default definirSecao({
  id: "71-painel-do-produto",
  titulo: "Painel do produto",
  grupo: "Mídia",
  ordem: 71,
  descricao: "A página do produto ao vivo, com o modo captura.",
  largura: 1312,
  altura: 1760,
  Conteudo: () => (
    <Pagina titulo="Painel do produto" descricao="O navegador do pi, transmitido como imagem. Barra de endereço, selo do modo captura (escritas bloqueadas, com a linha do último bloqueio), a página ao vivo e as miniaturas das telas capturadas. A página aceita só clique e texto. A captura sai em escala 2; o véu pede que ninguém clique enquanto o pi captura.">
      <Linha e={{ gap: espaco[8], flexWrap: "wrap" }}>
        <Celula legenda="ao vivo, modo captura">
          <MoldeDoPainel>
            <PainelDoProduto {...aoVivo} />
          </MoldeDoPainel>
        </Celula>
        <Coluna e={{ gap: espaco[8] }}>
          <Celula legenda="capturando (véu)">
            <MoldeDoPainel>
              <PainelDoProduto {...aoVivo} capturando={{ atual: 3, total: 6 }} />
            </MoldeDoPainel>
          </Celula>
        </Coluna>
      </Linha>
      <Linha e={{ gap: espaco[8], flexWrap: "wrap" }}>
        <Celula legenda="login com 2FA">
          <MoldeDoPainel>
            <PainelDoProduto {...aoVivo} src={undefined} bloqueio={null} pedeCodigo capturas={[]} totalDeCapturas={6} />
          </MoldeDoPainel>
        </Celula>
        <Celula legenda="modo captura desligado (escritas liberadas)">
          <MoldeDoPainel>
            <PainelDoProduto {...aoVivo} modoCaptura={false} />
          </MoldeDoPainel>
        </Celula>
      </Linha>
    </Pagina>
  ),
});
