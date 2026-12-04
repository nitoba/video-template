import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Select, type ItemDeSelect } from "../../componentes/base/select";
import { Linha } from "../../componentes/base/caixa";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

const MODELOS: ItemDeSelect[] = [
  { valor: "opus", rotulo: "Opus 5.5" },
  { valor: "sonnet", rotulo: "Sonnet 5.5" },
  { valor: "haiku", rotulo: "Haiku 5", desabilitado: true },
  { valor: "fable", rotulo: "Fable" },
];
const MARCAS: ItemDeSelect[] = [
  { valor: "agrotrace", rotulo: "Agrotrace", icone: "sprout" },
  { valor: "ibs", rotulo: "IBS", icone: "building-2" },
];

function AoVivo() {
  const [modelo, setModelo] = useState("opus");
  return <Select rotulo="Modelo" itens={MODELOS} valor={modelo} onMudar={setModelo} testId="select-vivo" />;
}

export default definirSecao({
  id: "select",
  titulo: "Select",
  grupo: "Primitivas",
  ordem: 50,
  descricao: "Lista de uma escolha, sobre o Select do GPUIX.",
  largura: 1200,
  altura: 784,
  Conteudo: () => (
    <Pagina titulo="Select" descricao="Teclado completo (setas, Enter, Escape) e a camada ancorada vêm do GPUIX: ela abre acima de qualquer lista virtual. O conteúdo tem fundo opaco, porque o GPUIX deixa ver o que está atrás de uma camada translúcida.">
      <Bloco titulo="Estados do gatilho">
        <Linha e={{ gap: espaco[6], flexWrap: "wrap" }}>
          <Celula legenda="vazio (placeholder)"><Select itens={MODELOS} /></Celula>
          <Celula legenda="com valor"><Select itens={MODELOS} valor="opus" /></Celula>
          <Celula legenda="hover"><Select itens={MODELOS} valor="opus" forcar="hover" /></Celula>
          <Celula legenda="foco"><Select itens={MODELOS} valor="opus" forcar="foco" /></Celula>
          <Celula legenda="desabilitado"><Select itens={MODELOS} valor="opus" desabilitado /></Celula>
        </Linha>
      </Bloco>
      <Bloco titulo="Aberto" descricao="Item realçado, selecionado (check verde) e desabilitado.">
        <Linha e={{ gap: espaco[8], height: 200 }}>
          <Celula legenda="aberto"><Select itens={MODELOS} valor="opus" abertoInicial /></Celula>
          <Celula legenda="com ícones"><Select itens={MARCAS} valor="agrotrace" largura={200} /></Celula>
        </Linha>
      </Bloco>
      <Bloco titulo="Ao vivo">
        <AoVivo />
      </Bloco>
    </Pagina>
  ),
});
