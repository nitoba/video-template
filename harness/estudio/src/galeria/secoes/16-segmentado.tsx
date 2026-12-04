import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Segmentado } from "../../componentes/base/segmentado";
import { Linha } from "../../componentes/base/caixa";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

function AoVivo() {
  const [v, setV] = useState("video");
  return (
    <Segmentado
      testId="segmentado-vivo"
      valor={v}
      onMudar={setV}
      opcoes={[
        { valor: "video", rotulo: "Vídeo", icone: "film" },
        { valor: "produto", rotulo: "Produto", icone: "globe" },
      ]}
    />
  );
}

export default definirSecao({
  id: "segmentado",
  titulo: "Segmentado",
  grupo: "Primitivas",
  ordem: 70,
  descricao: "Troca entre poucas visões do mesmo conteúdo.",
  largura: 1200,
  altura: 400,
  Conteudo: () => (
    <Pagina titulo="Segmentado" descricao="Uma opção ativa, sempre. Selecionar muda cor e fundo, nunca o peso da fonte. Cada opção é um botão (Tab e Enter).">
      <Bloco titulo="Variações">
        <Linha e={{ gap: espaco[8], flexWrap: "wrap", alignItems: "center" }}>
          <Celula legenda="md · 32 px">
            <Segmentado valor="todos" opcoes={[{ valor: "todos", rotulo: "Todos" }, { valor: "abertos", rotulo: "Abertos" }, { valor: "resolvidos", rotulo: "Resolvidos" }]} />
          </Celula>
          <Celula legenda="sm · 24 px">
            <Segmentado tamanho="sm" valor="abertos" opcoes={[{ valor: "todos", rotulo: "Todos" }, { valor: "abertos", rotulo: "Abertos" }, { valor: "resolvidos", rotulo: "Resolvidos" }]} />
          </Celula>
          <Celula legenda="com ícone e opção desabilitada">
            <Segmentado valor="video" opcoes={[{ valor: "video", rotulo: "Vídeo", icone: "film" }, { valor: "produto", rotulo: "Produto", icone: "globe", desabilitado: true }]} />
          </Celula>
        </Linha>
      </Bloco>
      <Bloco titulo="Ao vivo"><AoVivo /></Bloco>
    </Pagina>
  ),
});
