import { Coluna } from "../../componentes/base/caixa";
import { Faixa } from "../../componentes/base/faixa";
import { espaco } from "../../tema/tokens";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

export default definirSecao({
  id: "faixa",
  titulo: "Faixa",
  grupo: "Primitivas",
  ordem: 110,
  descricao: "Aviso do app inteiro, no topo da janela.",
  largura: 1200,
  altura: 720,
  Conteudo: () => (
    <Pagina titulo="Faixa" descricao="Problema do app inteiro vai numa faixa no topo; problema de um item fica no próprio item. Quatro tons, cada um com fundo, texto e ícone. A ação tem verbo.">
      <Bloco titulo="Tons">
        <Coluna e={{ gap: espaco[4] }}>
          <Celula legenda="info"><Faixa tom="info" titulo="Prova em andamento.">O pi está renderizando a prova 31 (quadro 126 de 560).</Faixa></Celula>
          <Celula legenda="sucesso"><Faixa tom="sucesso" titulo="Tratamento aprovado.">A fase de telas começou.</Faixa></Celula>
          <Celula legenda="aviso com ação">
            <Faixa tom="aviso" titulo="O tratamento mudou desde que você aprovou." acao={{ rotulo: "Ver o antes e o depois", onClick: () => {} }} onFechar={() => {}}>
              Peça uma nova aprovação.
            </Faixa>
          </Celula>
          <Celula legenda="perigo: a ponte recusou uma ação (a frase dela, como veio, e o X)">
            <Faixa tom="perigo" titulo="Não deu para aprovar" onFechar={() => {}}>
              O pedido 31 não está pendente.
            </Faixa>
          </Celula>
          <Celula legenda="perigo com ação">
            <Faixa tom="perigo" titulo="O render terminou sem gerar out/x.mp4." acao={{ rotulo: "Tentar de novo", onClick: () => {} }}>
              Rode de novo ou veja o log.
            </Faixa>
          </Celula>
        </Coluna>
      </Bloco>
    </Pagina>
  ),
});
