import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Botao } from "../../componentes/base/botao";
import { CartaoDeDialogo, Dialogo } from "../../componentes/base/dialogo";
import { CampoTexto } from "../../componentes/base/campo";
import { Linha } from "../../componentes/base/caixa";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

function AoVivo() {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Botao familia="comBorda" icone="plus" onClick={() => setAberto(true)} testId="abrir-dialogo">Abrir o diálogo de novo vídeo</Botao>
      <Dialogo
        aberto={aberto}
        onMudar={setAberto}
        titulo="Novo vídeo"
        descricao="Só o título é obrigatório. O resto nasce com os padrões do template."
        acoes={
          <>
            <Botao familia="comBorda" onClick={() => setAberto(false)}>Cancelar</Botao>
            <Botao familia="principal" icone="plus" onClick={() => setAberto(false)}>Criar vídeo</Botao>
          </>
        }
      >
        <CampoTexto rotulo="Título" placeholder="Validação de atendimentos" valor="" />
      </Dialogo>
    </>
  );
}

export default definirSecao({
  id: "dialogo",
  titulo: "Diálogo",
  grupo: "Primitivas",
  ordem: 80,
  descricao: "Modal sobre o Dialog do GPUIX.",
  largura: 1200,
  altura: 640,
  Conteudo: () => (
    <Pagina titulo="Diálogo" descricao="Camada de janela inteira, foco preso dentro, Escape e clique no fundo fecham. Raio 12, borda de 1 px e a sombra shadow-strong; o fundo é o overlay (alfa fixo, sem desfoque). O botão diz o que faz, com verbo.">
      <Bloco titulo="A superfície" descricao="Aqui sem a camada (CartaoDeDialogo), para a galeria não ficar coberta. A ação principal fica por último, à direita.">
        <Linha e={{ gap: espaco[8], flexWrap: "wrap" }}>
          <Celula legenda="confirmação">
            <CartaoDeDialogo
              titulo="Aprovar o tratamento?"
              descricao="O tratamento v2 fica travado e a fase de telas começa. Mudar depois pede nova aprovação."
              acoes={<><Botao familia="comBorda">Voltar</Botao><Botao familia="principal" icone="check">Aprovar tratamento</Botao></>}
            />
          </Celula>
          <Celula legenda="perigo">
            <CartaoDeDialogo
              largura={420}
              titulo="Desfazer a alteração?"
              descricao="O pi mexeu em src/kit/. Desfazer descarta o que ele escreveu."
              acoes={<><Botao familia="comBorda">Manter</Botao><Botao familia="perigo" icone="undo-2">Desfazer alteração</Botao></>}
            />
          </Celula>
        </Linha>
      </Bloco>
      <Bloco titulo="Ao vivo" descricao="Abre a camada de verdade: Tab fica dentro, Escape fecha e o foco volta ao botão.">
        <AoVivo />
      </Bloco>
    </Pagina>
  ),
});
