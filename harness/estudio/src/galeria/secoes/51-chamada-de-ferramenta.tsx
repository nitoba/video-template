import { ChamadaDeFerramenta, GrupoDeFerramentas } from "../../componentes/chat/chamada-ferramenta";
import { Estado, QuadroDeChat } from "../../componentes/chat/quadro-da-galeria";
import { Coluna } from "../../componentes/base";
import {
  ENTRADA_DO_CONFERIR, FERRAMENTAS, PROGRESSO_DO_RENDER, PROGRESSO_DO_RENDER_PERCENTUAL, SAIDA_DO_CONFERIR, VETO_DO_BASH,
} from "../../dados/chat";
import { espaco } from "../../tema/tokens";
import { definirSecao } from "../secao";

const F = FERRAMENTAS;
const GRUPO = [F.renderOk, F.conferir, F.folhaOk, F.achado];

export default definirSecao({
  id: "chamada-de-ferramenta",
  titulo: "Chamada de ferramenta",
  grupo: "Chat",
  ordem: 51,
  descricao: "A linha de uma ferramenta, recolhida e aberta, e a linha do tempo de uma resposta.",
  largura: 1152,
  altura: 1472,
  Conteudo: () => (
    <QuadroDeChat
      titulo="Chamada de ferramenta"
      descricao="Uma linha recolhida por chamada: ícone, nome em mono, resumo dos argumentos e o estado à direita. Clicar abre entrada, progresso e saída. As chamadas de uma resposta se agrupam numa linha do tempo recolhível com a contagem e a duração. Vetada é âmbar (uma regra barrou, com motivo); falhou é vermelho (a ferramenta quebrou). Rodando é azul, a cor do agente trabalhando."
    >
      <Estado legenda="estados de dado (recolhidas)">
        <Coluna e={{ gap: espaco[2] }}>
          <ChamadaDeFerramenta ferramenta={F.render} />
          <ChamadaDeFerramenta ferramenta={F.conferir} />
          <ChamadaDeFerramenta ferramenta={F.bash} />
          <ChamadaDeFerramenta ferramenta={F.folha} />
        </Coluna>
      </Estado>
      <Estado legenda="interação: normal · hover · pressionado · foco (teclado) · aberta">
        <Coluna e={{ gap: espaco[2] }}>
          <ChamadaDeFerramenta ferramenta={F.conferir} testId="chamada-viva" entrada={ENTRADA_DO_CONFERIR} saida={SAIDA_DO_CONFERIR} />
          <ChamadaDeFerramenta ferramenta={F.conferir} forcar="hover" />
          <ChamadaDeFerramenta ferramenta={F.conferir} forcar="pressionado" />
          <ChamadaDeFerramenta ferramenta={F.conferir} forcar="foco" />
          <ChamadaDeFerramenta
            ferramenta={F.conferir}
            abertaInicial
            entrada={ENTRADA_DO_CONFERIR}
            saida={SAIDA_DO_CONFERIR}
            linkDoFeed={{ rotulo: "Ver conferência 33 no feed" }}
          />
        </Coluna>
      </Estado>
      <Estado legenda="abertas: rodando e vetada">
        <Coluna e={{ gap: espaco[2] }}>
          <ChamadaDeFerramenta ferramenta={F.render} abertaInicial progresso={{ linhas: PROGRESSO_DO_RENDER, percentual: PROGRESSO_DO_RENDER_PERCENTUAL }} />
          <ChamadaDeFerramenta ferramenta={F.bash} abertaInicial veto={VETO_DO_BASH} />
        </Coluna>
      </Estado>
      <Estado legenda="linha do tempo de uma resposta (recolhida e aberta)">
        <Coluna e={{ gap: espaco[2] }}>
          <GrupoDeFerramentas chamadas={GRUPO} duracao="2m 10s" />
          <GrupoDeFerramentas chamadas={GRUPO} duracao="2m 10s" abertoInicial />
        </Coluna>
      </Estado>
    </QuadroDeChat>
  ),
});
