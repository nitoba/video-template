import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Interruptor } from "../../componentes/base/interruptor";
import { Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

function AoVivo() {
  const [a, setA] = useState(true);
  return (
    <Linha e={{ alignItems: "center", gap: espaco[3] }}>
      <Interruptor ligado={a} onMudar={setA} rotuloAcessivel="Mostrar o Broto" testId="interruptor-vivo" />
      <Texto>Mostrar o Broto</Texto>
      <Texto tipo="small" cor="textMuted">{a ? "ligado" : "desligado"}</Texto>
    </Linha>
  );
}

export default definirSecao({
  id: "interruptor",
  titulo: "Interruptor",
  grupo: "Primitivas",
  ordem: 60,
  descricao: "Liga e desliga; salva sozinho.",
  largura: 1200,
  altura: 384,
  Conteudo: () => (
    <Pagina titulo="Interruptor" descricao="Enter e Espaço pelo teclado. A bolinha desliza em 120 ms (posição, ease-out); com redução de movimento ela salta. Configurações salvam sozinhas: sem botão Salvar.">
      <Bloco titulo="Estados">
        <Linha e={{ gap: espaco[8], flexWrap: "wrap" }}>
          <Celula legenda="desligado"><Interruptor ligado={false} rotuloAcessivel="Exemplo" /></Celula>
          <Celula legenda="ligado"><Interruptor ligado rotuloAcessivel="Exemplo" /></Celula>
          <Celula legenda="hover desligado"><Interruptor ligado={false} forcar="hover" rotuloAcessivel="Exemplo" /></Celula>
          <Celula legenda="hover ligado"><Interruptor ligado forcar="hover" rotuloAcessivel="Exemplo" /></Celula>
          <Celula legenda="foco (teclado)"><Interruptor ligado forcar="foco" rotuloAcessivel="Exemplo" /></Celula>
          <Celula legenda="desabilitado"><Interruptor ligado desabilitado rotuloAcessivel="Exemplo" /></Celula>
          <Celula legenda="desabilitado desligado"><Interruptor ligado={false} desabilitado rotuloAcessivel="Exemplo" /></Celula>
        </Linha>
      </Bloco>
      <Bloco titulo="Ao vivo"><AoVivo /></Bloco>
    </Pagina>
  ),
});
