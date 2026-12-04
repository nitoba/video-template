import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Chip, Tag, type TomDaTag } from "../../componentes/base/tag";
import { Linha } from "../../componentes/base/caixa";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

const TONS: ReadonlyArray<readonly [TomDaTag, string]> = [
  ["neutro", "legado"],
  ["acento", "aprovado"],
  ["sucesso", "pronto"],
  ["aviso", "espera você"],
  ["perigo", "falhou"],
  ["info", "trabalhando"],
];

function AoVivo() {
  const [filtros, setFiltros] = useState(["Todos"]);
  const alterna = (f: string) => setFiltros((a) => (a.includes(f) ? a.filter((x) => x !== f) : [...a, f]));
  return (
    <Linha e={{ gap: espaco[2] }}>
      {["Todos", "Abertos", "Resolvidos"].map((f) => (
        <Chip key={f} selecionado={filtros.includes(f)} onClick={() => alterna(f)} testId={`chip-${f}`}>{f}</Chip>
      ))}
    </Linha>
  );
}

export default definirSecao({
  id: "tag-chip",
  titulo: "Tag e Chip",
  grupo: "Primitivas",
  ordem: 120,
  descricao: "Rótulo de estado e filtro.",
  largura: 1200,
  altura: 560,
  Conteudo: () => (
    <Pagina titulo="Tag e Chip" descricao="Raio 4. Tag só informa; Chip é um botão (filtro, selecionável, removível). A cor é papel de estado: acento é aprovado ou atual, aviso é parada, perigo é falha, info é o agente trabalhando.">
      <Bloco titulo="Tag">
        <Linha e={{ gap: espaco[4], flexWrap: "wrap" }}>
          {TONS.map(([tom, texto]) => <Celula key={tom} legenda={tom}><Tag tom={tom}>{texto}</Tag></Celula>)}
          <Celula legenda="com ícone"><Tag tom="aviso" icone="hand">espera você</Tag></Celula>
          <Celula legenda="mono (id, hash)"><Tag mono>5e1b09c4</Tag></Celula>
          <Celula legenda="2 achados · 1 aberto"><Tag tom="aviso">2 achados · 1 aberto</Tag></Celula>
        </Linha>
      </Bloco>
      <Bloco titulo="Chip · estados">
        <Linha e={{ gap: espaco[5], flexWrap: "wrap", alignItems: "center" }}>
          <Celula legenda="normal"><Chip>Abertos</Chip></Celula>
          <Celula legenda="hover"><Chip forcar="hover">Abertos</Chip></Celula>
          <Celula legenda="foco"><Chip forcar="foco">Abertos</Chip></Celula>
          <Celula legenda="selecionado"><Chip selecionado>Abertos</Chip></Celula>
          <Celula legenda="desabilitado"><Chip desabilitado>Abertos</Chip></Celula>
          <Celula legenda="com ícone"><Chip icone="film">Vídeo</Chip></Celula>
          <Celula legenda="removível"><Chip selecionado onRemover={() => {}}>agrotrace</Chip></Celula>
        </Linha>
      </Bloco>
      <Bloco titulo="Ao vivo"><AoVivo /></Bloco>
    </Pagina>
  ),
});
