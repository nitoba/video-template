import { CartaoDeParada, ParadaDecidida, ParadaVencida } from "../../componentes/chat/cartao-parada";
import { Estado, QuadroDeChat } from "../../componentes/chat/quadro-da-galeria";
import { PARADA_CONFIRMACAO, PARADA_CUSTO, PARADA_TRATAMENTO, PARADA_VENCIDA, PEDIDO_DE_MUDANCA } from "../../dados/chat";
import { definirSecao } from "../secao";

const T = PARADA_TRATAMENTO;
const arquivo = { caminho: T.arquivo, hash: T.hash };

export default definirSecao({
  id: "cartao-de-parada",
  titulo: "Cartão de parada",
  grupo: "Chat",
  ordem: 52,
  descricao: "O portão que o pi pede: aprovação de arquivo, custo e confirmação, nos estados pendente, enviando, decidido e vencido.",
  largura: 1152,
  altura: 2160,
  Conteudo: () => (
    <QuadroDeChat
      titulo="Cartão de parada"
      descricao="Aparece no chat quando o pi pede um portão. É o único lugar com ação principal enquanto espera você: aprovar fica em verde, pedir mudança é secundário. Mostra o que você vai aprovar (arquivo e hash, ou o custo), para aprovar só o que viu. Três tipos: aprovação de arquivo, confirmação e custo. Depois de decidido, encolhe para uma linha com quem e quando. Vencido só avisa."
    >
      <Estado legenda="aprovação de arquivo · pendente">
        <CartaoDeParada tipo="aprovacao" fase={T.fase} titulo={T.titulo} descricao={T.descricao} arquivo={arquivo} rotuloAprovar="Aprovar tratamento" animar={false} />
      </Estado>
      <Estado legenda="aprovação · pedindo mudança">
        <CartaoDeParada tipo="aprovacao" fase={T.fase} titulo={T.titulo} arquivo={arquivo} rotuloAprovar="Aprovar tratamento" estado="pedindoMudanca" pedido={PEDIDO_DE_MUDANCA} animar={false} />
      </Estado>
      <Estado legenda="custo · pendente">
        <CartaoDeParada tipo="custo" fase={PARADA_CUSTO.fase} titulo={PARADA_CUSTO.titulo} descricao={PARADA_CUSTO.descricao} numeros={PARADA_CUSTO.numeros} rotuloAprovar="Aprovar 1.240 créditos" animar={false} />
      </Estado>
      <Estado legenda="confirmação · pendente">
        <CartaoDeParada
          tipo="confirmacao"
          fase={PARADA_CONFIRMACAO.fase}
          titulo={PARADA_CONFIRMACAO.titulo}
          descricao={PARADA_CONFIRMACAO.descricao}
          acaoExtra={{ rotulo: "Abrir painel do produto", icone: "globe" }}
          rotuloAprovar="Estão no ar, pode capturar"
          animar={false}
        />
      </Estado>
      <Estado legenda="enviando">
        <CartaoDeParada tipo="aprovacao" fase={T.fase} titulo={T.titulo} arquivo={arquivo} rotuloAprovar="Aprovar tratamento" estado="enviando" animar={false} />
      </Estado>
      <Estado legenda="aprovado (encolhido)">
        <ParadaDecidida decisao="aprovado" texto="Tratamento aprovado por você" quando="14h40" pedido={6} />
      </Estado>
      <Estado legenda="mudança pedida (encolhido)">
        <ParadaDecidida decisao="mudanca" texto="Você pediu mudança no tratamento" quando="14h41" pedido={6} />
      </Estado>
      <Estado legenda="aprovado no terminal (encolhido)">
        <ParadaDecidida decisao="terminal" texto="Tratamento aprovado no terminal" quando="14h42" pedido={6} />
      </Estado>
      <Estado legenda="vencido · aviso">
        <ParadaVencida
          fase={PARADA_VENCIDA.fase}
          titulo={PARADA_VENCIDA.titulo}
          descricao={PARADA_VENCIDA.descricao}
          arquivo={PARADA_VENCIDA.arquivo}
          aprovado={PARADA_VENCIDA.aprovado}
          agora={PARADA_VENCIDA.agora}
        />
      </Estado>
    </QuadroDeChat>
  ),
});
