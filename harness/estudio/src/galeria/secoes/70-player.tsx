import { espaco } from "../../tema/tokens";
import { Coluna, Linha } from "../../componentes/base/caixa";
import { Player } from "../../componentes/midia/player";
import { ThreadDeComentario } from "../../componentes/midia/thread";
import { quadroFixo } from "../../componentes/midia/fonte-de-quadro";
import { rotuloDoAlvo, marcaNoQuadro } from "../../componentes/midia/tipos";
import { ACHADOS_DA_PROVA, COMENTARIOS_DA_PROVA, MARCAS_DA_PROVA, QUADROS_DA_PROVA } from "../../dados/midia";
import { definirSecao } from "../secao";
import { Celula, Pagina } from "../kit";

const DADOS = { fps: 30, quadros: 560 };
const comum = { dados: DADOS, marcas: MARCAS_DA_PROVA, comentarios: COMENTARIOS_DA_PROVA, achados: ACHADOS_DA_PROVA } as const;
const c1 = COMENTARIOS_DA_PROVA[0]!;

export default definirSecao({
  id: "70-player",
  titulo: "Player",
  grupo: "Mídia",
  ordem: 70,
  descricao: "O render aberto no feed, quadro a quadro.",
  largura: 1248,
  altura: 2340,
  Conteudo: () => (
    <Pagina titulo="Player" descricao="Mostra o render aberto no feed, quadro a quadro. Timecode em mono com segundos e quadro. A linha do tempo traz os marcos (traços), os comentários (pontos âmbar) e os achados da conferência (pontos vermelhos). C liga o modo comentar: o clique na imagem prende um comentário naquele ponto e o core diz qual JSX desenhou ali.">
      <Linha e={{ gap: espaco[8], flexWrap: "wrap" }}>
        <Coluna e={{ gap: espaco[8] }}>
          <Celula legenda="pausado" largura={544}>
            <Player {...comum} estado="pausado" fonte={quadroFixo(126)} src={QUADROS_DA_PROVA.q126} />
          </Celula>
          <Celula legenda="tocando" largura={544}>
            <Player {...comum} estado="tocando" fonte={quadroFixo(324)} src={QUADROS_DA_PROVA.q324} />
          </Celula>
          <Celula legenda="carregando o quadro (seek)" largura={544}>
            <Player {...comum} estado="buscando" fonte={quadroFixo(336)} src={QUADROS_DA_PROVA.q324} />
          </Celula>
          <Celula legenda="modo comentar (C)" largura={544}>
            <Player {...comum} estado="pausado" fonte={quadroFixo(126)} src={QUADROS_DA_PROVA.q126} modoComentar />
          </Celula>
        </Coluna>
        <Coluna e={{ gap: espaco[8] }}>
          <Celula legenda="comentário preso no ponto, com a resposta na mesma conversa" largura={544}>
            <Player
              {...comum}
              estado="pausado"
              fonte={quadroFixo(126)}
              src={QUADROS_DA_PROVA.q126}
              comentarioAbertoId="c1"
              thread={<ThreadDeComentario alvo={rotuloDoAlvo(c1.alvo, c1.quadro, marcaNoQuadro(MARCAS_DA_PROVA, c1.quadro, 30))} mensagens={[...c1.mensagens, { id: "m-resposta", autor: "voce", hora: "15h02", texto: "E a fonte do card também, por favor." }]} />}
            />
          </Celula>
          <Celula legenda="só leitura: render do portão, sem item do feed para comentar" largura={544}>
            <Player {...comum} estado="pausado" fonte={quadroFixo(126)} src={QUADROS_DA_PROVA.q126} semComentar />
          </Celula>
          <Celula legenda="sem render" largura={544}>
            <Player {...comum} dados={null} estado="sem-render" fonte={quadroFixo(0)} />
          </Celula>
          <Celula legenda="erro ao ler o vídeo" largura={544}>
            <Player
              {...comum}
              dados={null}
              estado="erro"
              fonte={quadroFixo(0)}
              erro={{ titulo: "Não deu para ler out/validacao.mp4", detalhe: "O ffmpeg parou no quadro 212 (arquivo cortado). Renderize de novo." }}
            />
          </Celula>
        </Coluna>
      </Linha>
    </Pagina>
  ),
});
