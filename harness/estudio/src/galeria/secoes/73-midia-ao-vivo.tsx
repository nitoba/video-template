import { DemoAoVivo } from "../../componentes/midia/demo-ao-vivo";
import { definirSecao } from "../secao";
import { Pagina } from "../kit";

export default definirSecao({
  id: "73-midia-ao-vivo",
  titulo: "Mídia ao vivo",
  grupo: "Mídia",
  ordem: 73,
  descricao: "O player tocando o render e o painel do produto transmitindo um site local.",
  largura: 1248,
  altura: 480,
  Conteudo: () => (
    <Pagina titulo="Mídia ao vivo" descricao="A demonstração de verdade: o player decodifica out/prova-direcao.mp4 (ffmpeg, 30 quadros por segundo, com o som pelo ffplay), busca por quadro exato e comenta no ponto; o painel do produto transmite um site local pelo Chrome do Remotion, encaminha clique e texto e barra as escritas no modo captura. Só abre processos depois do clique em Iniciar. Para uma janela só dela: bun src/componentes/midia/demo.tsx.">
      <DemoAoVivo />
    </Pagina>
  ),
});
