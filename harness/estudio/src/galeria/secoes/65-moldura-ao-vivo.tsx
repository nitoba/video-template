import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Coluna, Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { FeedLista, LateralDeVideos, QuadroDeExemplo } from "../../componentes/moldura";
import { muitosItens, muitosVideos } from "../../dados/moldura";
import { definirSecao } from "../secao";
import { Bloco, Pagina } from "../kit";

const VIDEOS = muitosVideos(48, 12);
const ITENS = muitosItens(60);

/** A lateral de verdade: seleção, busca, grupo de legados e o botão de recolher funcionando. */
function LateralAoVivo() {
  const [selecionado, setSelecionado] = useState<string | undefined>(VIDEOS[0]?.slug);
  const [recolhida, setRecolhida] = useState(false);
  return (
    <Coluna e={{ gap: espaco[2] }}>
      <QuadroDeExemplo largura={recolhida ? 56 : 248} altura={560}>
        <LateralDeVideos videos={VIDEOS} selecionado={selecionado} onSelecionar={setSelecionado} recolhida={recolhida} onAlternar={() => setRecolhida((r) => !r)} creditosDaVoz={3720} prefixo="viva" />
      </QuadroDeExemplo>
      <Texto tipo="mono" cor="textMuted" e={{ fontSize: 11 }}>{`vídeo aberto: ${selecionado ?? "nenhum"}`}</Texto>
    </Coluna>
  );
}

function FeedAoVivo() {
  const [aberto, setAberto] = useState<string | undefined>(ITENS[2]?.id);
  return (
    <Coluna e={{ gap: espaco[2] }}>
      <QuadroDeExemplo largura={420} altura={560}>
        <FeedLista itens={ITENS} selecionado={aberto} onAbrir={setAberto} />
      </QuadroDeExemplo>
      <Texto tipo="mono" cor="textMuted" e={{ fontSize: 11 }}>{`item aberto: ${aberto ?? "nenhum"}`}</Texto>
    </Coluna>
  );
}

export default definirSecao({
  id: "moldura-ao-vivo",
  titulo: "Moldura ao vivo",
  grupo: "Moldura",
  ordem: 65,
  descricao: "A lateral e o feed com 48 e 60 itens, para provar hover, seleção e rolagem.",
  largura: 1000,
  altura: 832,
  Conteudo: () => (
    <Pagina titulo="Moldura ao vivo" descricao="A lateral (48 vídeos em andamento e 12 legados) e o feed (60 itens), irmãos, cada um com a sua rolagem: só as linhas perto da janela existem na árvore. Passe o mouse, clique, role e recolha a lateral.">
      <Bloco titulo="Lateral e feed">
        <Linha e={{ gap: espaco[8], alignItems: "start" }}>
          <LateralAoVivo />
          <FeedAoVivo />
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
