import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Coluna, Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { DetalheDoItem, PainelDeExemplo } from "../../componentes/moldura";
import { DETALHE_CONFERENCIA, DETALHE_FOLHA, DETALHE_REVISAO, DETALHE_TELA, DETALHE_TRATAMENTO } from "../../dados/moldura";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

/** A revisão com o clique nos achados funcionando: o selecionado é o que o player mostra. */
function RevisaoAoVivo() {
  const [aberto, setAberto] = useState("a-126");
  const dados = {
    ...DETALHE_REVISAO,
    situacao: { tipo: "pronto" as const, conteudo: { ...(DETALHE_REVISAO.situacao.tipo === "pronto" && DETALHE_REVISAO.situacao.conteudo.tipo === "revisao" ? DETALHE_REVISAO.situacao.conteudo : { tipo: "revisao" as const, achados: [] }), selecionado: aberto } },
  };
  return (
    <Coluna e={{ gap: espaco[2] }}>
      <PainelDeExemplo>
        <DetalheDoItem dados={dados} onAchado={setAberto} />
      </PainelDeExemplo>
      <Texto tipo="mono" cor="textMuted" e={{ fontSize: 11 }}>{`achado aberto no player: ${aberto}`}</Texto>
    </Coluna>
  );
}

export default definirSecao({
  id: "detalhe-do-item",
  titulo: "Detalhe do item",
  grupo: "Moldura",
  ordem: 63,
  descricao: "O item aberto no painel de 420 px: revisão, conferência, folha, tratamento e tela.",
  largura: 1424,
  altura: 1888,
  Conteudo: () => (
    <Pagina titulo="Detalhe do item" descricao="Substitui só a lista do feed e mantém o player em cima (painel de 420 px). Clicar num achado leva o vídeo ao quadro sem trocar de tela; texto e diferença abrem grandes num diálogo. O corpo muda com o tipo do item; o cabeçalho (Feed, título, linha mono) é o mesmo.">
      <Bloco titulo="Revisão" descricao="Veredito no alto, contagem por gravidade e um cartão por achado: quadro, gravidade, lugar, texto e situação (aberto, entregue ao pi, resolvido na prova). O achado que o player mostra tem o contorno verde; o que não deu para conferir vem sem quadro.">
        <Linha e={{ gap: espaco[8], alignItems: "start" }}>
          <Celula legenda="revisão · refazer, ao vivo (clique num achado)" largura={420}>
            <RevisaoAoVivo />
          </Celula>
        </Linha>
      </Bloco>

      <Bloco titulo="Os outros tipos">
        <Linha e={{ gap: espaco[8], alignItems: "start" }}>
          <Celula legenda="conferência: cada achado com a resposta do pi" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_CONFERENCIA} /></PainelDeExemplo>
          </Celula>
          <Celula legenda="folha de quadros: grade com o timecode de cada quadro" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_FOLHA} /></PainelDeExemplo>
          </Celula>
          <Celula legenda="tratamento: o texto aprovado, com hash e quem aprovou" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_TRATAMENTO} /></PainelDeExemplo>
          </Celula>
        </Linha>
        <Linha e={{ gap: espaco[8], alignItems: "start" }}>
          <Celula legenda="tela capturada: a imagem e o que foi abreviado" largura={420}>
            <PainelDeExemplo><DetalheDoItem dados={DETALHE_TELA} /></PainelDeExemplo>
          </Celula>
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
