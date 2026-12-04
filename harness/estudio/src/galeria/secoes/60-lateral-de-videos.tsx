import { espaco } from "../../tema/tokens";
import { Coluna, Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { LateralDeVideos, QuadroDeExemplo } from "../../componentes/moldura";
import { TITULO_MUITO_LONGO, VIDEOS_DA_LATERAL, VIDEOS_EM_ANDAMENTO, type VideoDaLista } from "../../dados/moldura";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

const LONGOS: VideoDaLista[] = [
  { legado: false, slug: "titulo-longo", titulo: TITULO_MUITO_LONGO, fase: "tratamento", pi: "trabalhando" },
  { legado: false, slug: "titulo-longo-espera", titulo: "Exportação de relatórios por propriedade e por safra, com assinatura", fase: "prova", pi: "espera" },
  ...VIDEOS_EM_ANDAMENTO.slice(2),
  { legado: true, slug: "validacao-atendimentos-com-copia-e-cola-entre-propriedades", titulo: "validacao-atendimentos-com-copia-e-cola-entre-propriedades" },
];

const ESTADOS: ReadonlyArray<readonly [string, string]> = [
  ["selecionado", "véu tint-selected + barra verde de 2 px; a fonte não muda de peso"],
  ["hover", "véu tint-hover, na hora"],
  ["foco (teclado)", "anel focus de 2 px"],
  ["espera você", "ponto âmbar à direita"],
  ["pi trabalhando", "indicador azul"],
  ["legado", "texto apagado e a tag legado; abre só para ler"],
  ["vazio", "sem vídeos: só o botão Novo vídeo e uma linha \"Crie o primeiro vídeo\""],
];

export default definirSecao({
  id: "lateral-de-videos",
  titulo: "Lateral de vídeos",
  grupo: "Moldura",
  ordem: 60,
  descricao: "A lista dos vídeos, aberta (248 px) e recolhida (56 px).",
  largura: 1224,
  altura: 1632,
  Conteudo: () => (
    <Pagina titulo="Lateral de vídeos" descricao="Lista dos vídeos, com a sua rolagem própria. Cada linha diz o título, a fase e se algo espera você (ponto âmbar) ou se o pi está trabalhando (indicador azul). O vídeo aberto fica selecionado com o véu e uma barra verde de 2 px. Legados ficam num grupo recolhível, apagados. Recolhida, vira uma coluna de 56 px com iniciais e os mesmos sinais. A lista é um <virtual-list>: 40 vídeos ou mais não pesam (veja a seção Moldura ao vivo).">
      <Bloco titulo="Aberta e recolhida, nos estados do quadro">
        <Linha e={{ gap: espaco[8], alignItems: "start" }}>
          <QuadroDeExemplo largura={248} altura={760}>
            <LateralDeVideos videos={VIDEOS_DA_LATERAL} selecionado="validacao-atendimentos-2" creditosDaVoz={3720} forcar={{ "reserva-de-horario": "hover", "alertas-por-email": "foco" }} prefixo="fixa" />
          </QuadroDeExemplo>
          <QuadroDeExemplo largura={56} altura={760}>
            <LateralDeVideos videos={VIDEOS_DA_LATERAL} selecionado="validacao-atendimentos-2" creditosDaVoz={3720} recolhida prefixo="fixa-recolhida" />
          </QuadroDeExemplo>
          <Coluna e={{ gap: 10, width: 300, paddingTop: espaco[1] }}>
            {ESTADOS.map(([nome, desc]) => (
              <Coluna key={nome} e={{ gap: 2 }}>
                <Texto tipo="mono" e={{ fontSize: 12 }}>{nome}</Texto>
                <Texto tipo="body" cor="textMuted" e={{ fontSize: 13, lineHeight: 19 }}>{desc}</Texto>
              </Coluna>
            ))}
          </Coluna>
        </Linha>
      </Bloco>

      <Bloco titulo="Vazia, sem resultado na busca e títulos longos" descricao="Título que não cabe corta numa linha, com reticências; o ponto e o indicador ficam à vista.">
        <Linha e={{ gap: espaco[8], alignItems: "start" }}>
          <Celula legenda="sem vídeos">
            <QuadroDeExemplo largura={248} altura={420}>
              <LateralDeVideos videos={[]} creditosDaVoz={0} prefixo="vazia" />
            </QuadroDeExemplo>
          </Celula>
          <Celula legenda="busca sem resultado">
            <QuadroDeExemplo largura={248} altura={420}>
              <LateralDeVideos videos={VIDEOS_DA_LATERAL} buscaInicial="zzz" creditosDaVoz={3720} prefixo="busca" />
            </QuadroDeExemplo>
          </Celula>
          <Celula legenda="busca que acha (reserva)">
            <QuadroDeExemplo largura={248} altura={420}>
              <LateralDeVideos videos={VIDEOS_DA_LATERAL} buscaInicial="reserva" creditosDaVoz={3720} prefixo="busca-acha" />
            </QuadroDeExemplo>
          </Celula>
          <Celula legenda="títulos longos">
            <QuadroDeExemplo largura={248} altura={420}>
              <LateralDeVideos videos={LONGOS} selecionado="titulo-longo" creditosDaVoz={12480} prefixo="longos" />
            </QuadroDeExemplo>
          </Celula>
        </Linha>
      </Bloco>

    </Pagina>
  ),
});
