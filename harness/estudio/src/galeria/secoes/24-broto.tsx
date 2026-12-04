import { espaco } from "../../tema/tokens";
import { Broto, POSES_DO_BROTO, PiNoCirculo, type TamanhoDoBroto } from "../../componentes/base/broto";
import { Caixa, Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { cor } from "../../tema/tokens";
import { definirSecao } from "../secao";
import { Bloco, Pagina } from "../kit";

const QUANDO: Record<(typeof POSES_DO_BROTO)[number], string> = {
  ocioso: "pronto, sem turno rodando; mensagem concluída",
  pensando: "o modelo está respondendo e ainda não chamou ferramenta",
  trabalhando: "uma ferramenta está rodando (render, captura, folha...)",
  espera: "há uma parada esperando você",
  comemorando: "logo depois de uma aprovação ou da entrega (3 s, depois volta a ocioso)",
  falhou: "erro do modelo, do adaptador ou de uma ferramenta",
  dormindo: "sem sessão do pi aberta, ou app no primeiro uso",
};
const TAMANHOS: ReadonlyArray<readonly [TamanhoDoBroto, string]> = [[96, "96 · vazio"], [32, "32"], [28, "28 · status"], [22, "22 · avatar"]];

export default definirSecao({
  id: "broto",
  titulo: "Broto",
  grupo: "Primitivas",
  ordem: 150,
  descricao: "O rosto do pi: sete poses, quatro tamanhos.",
  largura: 1400,
  altura: 1168,
  Conteudo: () => (
    <Pagina titulo="Broto" descricao="O rosto do pi. Só mostra o estado real do agente, nunca decora e nunca fala. Uma pose por estado, quatro tamanhos. Em movimento toca a sequência de quadros de docs/harness/amostras/mascote/frames/<pose>/; com movimento reduzido (ou sem os quadros) vale o PNG estático. Aqui, o PNG estático.">
      <Caixa nome="Broto.tabela">
        <Linha e={{ alignItems: "center", paddingBottom: espaco[3], borderBottomWidth: 1, borderColor: cor.divider }}>
          <Texto tipo="mono" cor="textMuted" e={{ width: 160 }}>estado</Texto>
          {TAMANHOS.map(([, rotulo]) => <Texto key={rotulo} tipo="mono" cor="textMuted" e={{ width: rotulo.startsWith("96") ? 140 : 100 }}>{rotulo}</Texto>)}
          <Texto tipo="mono" cor="textMuted">quando</Texto>
        </Linha>
        {POSES_DO_BROTO.map((pose) => (
          <Linha key={pose} e={{ alignItems: "center", paddingTop: espaco[3], paddingBottom: espaco[3], borderBottomWidth: 1, borderColor: cor.divider }}>
            <Texto tipo="mono" e={{ width: 160 }}>{pose}</Texto>
            {TAMANHOS.map(([t, rotulo]) => (
              <Caixa key={rotulo} e={{ width: t === 96 ? 140 : 100 }}>
                <Broto pose={pose} tamanho={t} animar={false} />
              </Caixa>
            ))}
            <Texto tipo="body" cor="textMuted">{QUANDO[pose]}</Texto>
          </Linha>
        ))}
      </Caixa>
      <Bloco titulo="Desligado nas Configurações">
        <Linha e={{ alignItems: "center", gap: espaco[3] }}>
          <PiNoCirculo tamanho={22} />
          <Texto tipo="body" cor="textMuted">Broto desligado: o avatar volta a ser o π; o status do cabeçalho vira só texto.</Texto>
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
