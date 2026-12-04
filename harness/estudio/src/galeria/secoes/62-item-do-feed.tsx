import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Coluna, Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { FeedLista, FeedVazio, ItemDoFeed, QuadroDeExemplo } from "../../componentes/moldura";
import {
  AMOSTRA_QUE_NAO_EXISTE,
  FEED_DO_VIDEO,
  ITEM_CONFERENCIA,
  ITEM_FOLHA,
  ITEM_PROVA,
  ITEM_PROVA_COMENTADA,
  ITEM_REVISAO_ENTREGAR,
  ITEM_REVISAO_REFAZER,
  ITEM_TELA,
  ITEM_TITULO_LONGO,
  ITEM_TRATAMENTO,
  muitosItens,
  type ItemDoFeedDados,
} from "../../dados/moldura";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

const LARGURA = 480;
const MUITOS = muitosItens(60);
const SEM_IMAGEM: ItemDoFeedDados = { ...ITEM_PROVA, id: "prova-sem-imagem", miniatura: AMOSTRA_QUE_NAO_EXISTE, novo: false };

function AoVivo() {
  const [aberto, setAberto] = useState<string | undefined>(MUITOS[2]?.id);
  return (
    <Coluna e={{ gap: espaco[2] }}>
      <QuadroDeExemplo largura={420} altura={560}>
        <FeedLista itens={MUITOS} selecionado={aberto} onAbrir={setAberto} />
      </QuadroDeExemplo>
      <Texto tipo="mono" cor="textMuted" e={{ fontSize: 11 }}>{`aberto: ${aberto ?? "nenhum"}`}</Texto>
    </Coluna>
  );
}

const Exemplo = ({ legenda, ...resto }: { legenda: string } & React.ComponentProps<typeof ItemDoFeed>) => (
  <Celula legenda={legenda} largura={LARGURA}>
    <ItemDoFeed {...resto} />
  </Celula>
);

export default definirSecao({
  id: "item-do-feed",
  titulo: "Item do feed",
  grupo: "Moldura",
  ordem: 62,
  descricao: "Um artefato publicado pelo pi, com miniatura, tipo, título e sinais.",
  largura: 1392,
  altura: 2048,
  Conteudo: () => (
    <Pagina titulo="Item do feed" descricao="Tudo que uma sessão publica (tratamento, tela, folha, prova, render, conferência, revisão) entra no feed do painel lateral, do mais novo para o mais antigo. A miniatura é o próprio artefato. Quem publicou recebe os comentários. Um ponto verde marca o que você ainda não abriu; os comentários abertos aparecem como contagem. Revisão mostra o veredito: entregar em verde, refazer em âmbar.">
      <Linha e={{ gap: espaco[8], alignItems: "start" }}>
        <Bloco titulo="Estados e tipos" largura={LARGURA}>
          <Coluna e={{ gap: espaco[3] }}>
            <Exemplo legenda="prova · nova, não aberta" item={ITEM_PROVA} />
            <Exemplo legenda="hover" item={{ ...ITEM_PROVA, novo: false }} forcar="hover" />
            <Exemplo legenda="selecionado (aberto no player) · com comentários" item={ITEM_PROVA_COMENTADA} selecionado />
            <Exemplo legenda="foco (teclado)" item={ITEM_FOLHA} forcar="foco" />
            <Exemplo legenda="revisão · refazer" item={ITEM_REVISAO_REFAZER} />
            <Exemplo legenda="conferência" item={ITEM_CONFERENCIA} />
            <Exemplo legenda="tratamento" item={ITEM_TRATAMENTO} />
            <Exemplo legenda="revisão · entregar" item={{ ...ITEM_REVISAO_ENTREGAR, achados: undefined }} />
            <Exemplo legenda="tela capturada" item={ITEM_TELA} />
          </Coluna>
        </Bloco>

        <Coluna e={{ gap: espaco[8] }}>
          <Bloco titulo="Quando falha ou não cabe" largura={LARGURA}>
            <Coluna e={{ gap: espaco[3] }}>
              <Exemplo legenda="miniatura que não abriu: quadro com a falha e Tentar de novo" item={SEM_IMAGEM} />
              <Exemplo legenda="título longo corta numa linha" item={ITEM_TITULO_LONGO} />
            </Coluna>
          </Bloco>
          <Bloco titulo="Feed vazio" largura={LARGURA}>
            <FeedVazio />
          </Bloco>
        </Coluna>
      </Linha>

      <Bloco titulo="Lista virtual" descricao="O feed de um vídeo longo: 60 itens, só os que cabem na janela estão na árvore. O cabeçalho conta os itens.">
        <Linha e={{ gap: espaco[8], alignItems: "start" }}>
          <Celula legenda="FeedLista · 60 itens">
            <AoVivo />
          </Celula>
          <Celula legenda="FeedLista · 9 itens do vídeo">
            <QuadroDeExemplo largura={420} altura={560}>
              <FeedLista itens={FEED_DO_VIDEO} selecionado="prova-31" />
            </QuadroDeExemplo>
          </Celula>
          <Celula legenda="FeedLista · vazio">
            <QuadroDeExemplo largura={420} altura={200}>
              <FeedLista itens={[]} />
            </QuadroDeExemplo>
          </Celula>
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
