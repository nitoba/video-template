import { useState } from "react";
import { Mensagem } from "../../componentes/chat/mensagem";
import { Estado, QuadroDeChat } from "../../componentes/chat/quadro-da-galeria";
import {
  CODIGO_DO_RENDER, ERRO_DO_MODELO, MODELO_DO_PI, TEXTO_COM_CODIGO, TEXTO_DA_RESPOSTA, TEXTO_DA_RESPOSTA_PARADA,
  TEXTO_DA_RESPOSTA_PARCIAL, TEXTO_DO_PEDIDO, TEXTO_DO_PEDIDO_EDITADO,
} from "../../dados/chat";
import { Caixa, Coluna, Texto } from "../../componentes/base";
import { espaco } from "../../tema/tokens";
import { definirSecao } from "../secao";

function AoVivo() {
  const [editando, setEditando] = useState(false);
  const [reenviado, setReenviado] = useState("");
  const [rascunho, setRascunho] = useState(TEXTO_DO_PEDIDO);
  return (
    <Coluna e={{ gap: espaco[2] }}>
      <Mensagem
        autor="voce"
        hora="14h30"
        conteudo={TEXTO_DO_PEDIDO}
        editando={editando}
        rascunho={rascunho}
        onRascunho={setRascunho}
        onEditar={() => setEditando(true)}
        onCancelar={() => (setRascunho(TEXTO_DO_PEDIDO), setEditando(false))}
        onReenviar={() => (setReenviado(rascunho), setEditando(false))}
        testId="mensagem-viva"
      />
      <Mensagem autor="pi" modelo={MODELO_DO_PI} hora="14h31" tokens="2.140 tokens" conteudo={TEXTO_DA_RESPOSTA} testId="mensagem-viva-pi" animar={false} />
      <Caixa testId="mensagem-eco"><Texto tipo="mono" cor="textMuted">{reenviado === "" ? "nada reenviado" : `reenviado: ${reenviado}`}</Texto></Caixa>
    </Coluna>
  );
}

export default definirSecao({
  id: "mensagem",
  titulo: "Mensagem",
  grupo: "Chat",
  ordem: 50,
  descricao: "A mensagem do chat: sua, e do pi em cada estado.",
  largura: 1152,
  altura: 1952,
  Conteudo: () => (
    <QuadroDeChat
      titulo="Mensagem"
      descricao="Texto corrido, sem balão: o autor marca quem fala. Suas mensagens ganham uma faixa fill-1 discreta, as do pi ficam no chão da coluna. Ações (copiar, editar, reenviar) aparecem no hover, sem mudar o layout. Enquanto o pi escreve, um cursor de bloco fecha o texto; o texto chega na cor final, sem azul de streaming."
    >
      <Estado legenda="sua mensagem">
        <Mensagem autor="voce" hora="14h30" conteudo={TEXTO_DO_PEDIDO} />
      </Estado>
      <Estado legenda="sua mensagem · hover">
        <Mensagem autor="voce" hora="14h30" conteudo={TEXTO_DO_PEDIDO} forcarHover />
      </Estado>
      <Estado legenda="sua mensagem · editando">
        <Mensagem autor="voce" hora="14h30" conteudo={TEXTO_DO_PEDIDO} editando rascunho={TEXTO_DO_PEDIDO_EDITADO} />
      </Estado>
      <Estado legenda="pi · escrevendo">
        <Mensagem autor="pi" modelo={MODELO_DO_PI} hora="agora" estado="escrevendo" conteudo={TEXTO_DA_RESPOSTA_PARCIAL} animar={false} />
      </Estado>
      <Estado legenda="pi · concluída · hover">
        <Mensagem autor="pi" modelo={MODELO_DO_PI} hora="14h31" tokens="2.140 tokens" conteudo={TEXTO_DA_RESPOSTA} forcarHover animar={false} />
      </Estado>
      <Estado legenda="pi · erro">
        <Mensagem autor="pi" modelo={MODELO_DO_PI} hora="14h31" estado="erro" conteudo="Vou renderizar a prova agora." erro={ERRO_DO_MODELO} animar={false} />
      </Estado>
      <Estado legenda="pi · parada por você">
        <Mensagem autor="pi" modelo={MODELO_DO_PI} hora="14h32" estado="parada" conteudo={TEXTO_DA_RESPOSTA_PARADA} paradaAs="14h32" animar={false} />
      </Estado>
      <Estado legenda="pi · com bloco de código">
        <Mensagem
          autor="pi"
          modelo={MODELO_DO_PI}
          hora="14h33"
          tokens="980 tokens"
          conteudo={[{ tipo: "texto", texto: TEXTO_COM_CODIGO }, { tipo: "codigo", linguagem: "bash", codigo: CODIGO_DO_RENDER }]}
          animar={false}
        />
      </Estado>
      <Estado legenda="ao vivo (passe o mouse; o lápis edita)">
        <AoVivo />
      </Estado>
    </QuadroDeChat>
  ),
});
