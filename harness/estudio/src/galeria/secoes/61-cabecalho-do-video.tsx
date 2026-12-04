import { espaco } from "../../tema/tokens";
import { Coluna } from "../../componentes/base/caixa";
import { CabecalhoDoVideo, ResumoDaFase } from "../../componentes/moldura";
import {
  CABECALHO_ESPERA,
  CABECALHO_LEGADO,
  CABECALHO_PARADO,
  CABECALHO_PRONTO,
  CABECALHO_SEM_VOZ,
  CABECALHO_TRABALHANDO,
  CABECALHO_VENCIDO,
  FASES,
  RESUMOS_DAS_FASES,
  type CabecalhoDados,
} from "../../dados/moldura";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

const LARGURA = 1240;

const COM_REVISAO: CabecalhoDados = { ...CABECALHO_PRONTO, fase: "prova", titulo: "Validação de atendimentos 2" };
const TITULO_LONGO: CabecalhoDados = {
  ...CABECALHO_TRABALHANDO,
  titulo: "Validação de atendimentos com cópia e cola entre propriedades da mesma fazenda, segunda rodada",
};
const FASE_3 = FASES[3];

const Exemplo = ({ legenda, dados, ...resto }: { legenda: string; dados: CabecalhoDados } & Omit<React.ComponentProps<typeof CabecalhoDoVideo>, "dados">) => (
  <Celula legenda={legenda} largura={LARGURA}>
    <CabecalhoDoVideo dados={dados} animar={false} {...resto} />
  </Celula>
);

export default definirSecao({
  id: "cabecalho-do-video",
  titulo: "Cabeçalho do vídeo",
  grupo: "Moldura",
  ordem: 61,
  descricao: "Título, marca, status do pi, custo e a trilha das oito fases.",
  largura: 1368,
  altura: 2400,
  Conteudo: () => (
    <Pagina titulo="Cabeçalho do vídeo" descricao="Fica no topo da área do vídeo, por cima do chat e do painel: título, marca e as oito fases numa trilha. Fase feita é um traço neutro com check, a atual é verde, a que espera você é âmbar com a mão, a futura é apagada. Clicar numa fase mostra o que aconteceu nela. À direita, o custo do vídeo e uma ação secundária: pedir revisão, que só existe nas fases prova e completo (o painel do produto é uma aba do painel do vídeo).">
      <Bloco titulo="Estados">
        <Coluna e={{ gap: espaco[6] }}>
          <Exemplo legenda="fase atual (2 material): sem Pedir revisão, que só existe em prova e completo" dados={CABECALHO_PRONTO} />
          <Exemplo legenda="parada esperando você" dados={CABECALHO_ESPERA} />
          <Exemplo legenda="pi trabalhando" dados={CABECALHO_TRABALHANDO} />
          <Exemplo legenda="com aviso de aprovação vencida" dados={CABECALHO_VENCIDO} />
          <Exemplo legenda="vídeo legado" dados={CABECALHO_LEGADO} />
        </Coluna>
      </Bloco>

      <Bloco titulo="Outras situações">
        <Coluna e={{ gap: espaco[6] }}>
          <Exemplo legenda="prova pronta: Pedir revisão aparece" dados={COM_REVISAO} />
          <Exemplo legenda="pi parado (caiu ou parou com erro)" dados={CABECALHO_PARADO} />
          <Exemplo legenda="vídeo sem voz: a fase 6 é pulada" dados={CABECALHO_SEM_VOZ} />
          <Exemplo legenda="título longo corta numa linha; o resto fica à vista" dados={TITULO_LONGO} />
        </Coluna>
      </Bloco>

      <Bloco titulo="Fase na trilha" descricao="Hover mostra um véu; foco (teclado), o anel; clicada abre o resumo da fase num popover (camada ancorada, fecha com Escape ou clicando fora).">
        <Coluna e={{ gap: espaco[4] }}>
          <Celula legenda="hover em 3 tratamento" largura={LARGURA}>
            <CabecalhoDoVideo dados={CABECALHO_ESPERA} animar={false} forcarFase={{ fase: "tratamento", estado: "hover" }} />
          </Celula>
          <Celula legenda="foco (teclado) em 4 telas" largura={LARGURA}>
            <CabecalhoDoVideo dados={CABECALHO_ESPERA} animar={false} forcarFase={{ fase: "telas", estado: "foco" }} />
          </Celula>
          <Celula legenda="popover aberto na fase 3" largura={LARGURA}>
            <Coluna e={{ height: 190 }}>
              <CabecalhoDoVideo dados={CABECALHO_ESPERA} animar={false} faseAbertaInicial="tratamento" resumos={RESUMOS_DAS_FASES} />
            </Coluna>
          </Celula>
          <Celula legenda="o cartão do popover, fora da trilha">
            {FASE_3 && <ResumoDaFase fase={FASE_3} situacao="feita" resumo={RESUMOS_DAS_FASES.tratamento} />}
          </Celula>
        </Coluna>
      </Bloco>
    </Pagina>
  ),
});
