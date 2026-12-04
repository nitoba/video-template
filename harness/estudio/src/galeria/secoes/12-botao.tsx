import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Linha } from "../../componentes/base/caixa";
import { Botao, type FamiliaDeBotao } from "../../componentes/base/botao";
import type { NomeIcone } from "../../componentes/base/icone";
import { definirSecao } from "../secao";
import { Bloco, Celula, Matriz, NaoSeAplica, Pagina, type LinhaDaMatriz } from "../kit";

const FAMILIAS: ReadonlyArray<{ familia: FamiliaDeBotao; rotulo: string; descricao: string; texto: string; icone: NomeIcone; selecionavel: boolean }> = [
  { familia: "principal", rotulo: "Ação principal", descricao: "Uma por tela. Verde da marca.", texto: "Aprovar tratamento", icone: "check", selecionavel: false },
  { familia: "comBorda", rotulo: "Com borda", descricao: "Botão secundário, campo, cartão. Hover só na borda.", texto: "Pedir mudança", icone: "message-square", selecionavel: true },
  { familia: "semBorda", rotulo: "Sem borda", descricao: "Botão fantasma, linha de lista, item de menu. Véu translúcido.", texto: "Ver ferramentas", icone: "wrench", selecionavel: true },
  { familia: "perigo", rotulo: "Perigo", descricao: "Ações que apagam ou descartam. Nunca a principal.", texto: "Desfazer alteração", icone: "undo-2", selecionavel: false },
];

const COLUNAS = ["normal", "hover", "pressionado", "foco (teclado)", "desabilitado", "carregando", "selecionado"];

function Interativo() {
  const [cliques, setCliques] = useState(0);
  const [carregando, setCarregando] = useState(false);
  return (
    <Linha e={{ gap: espaco[3], alignItems: "center" }}>
      <Botao familia="principal" icone="check" onClick={() => setCliques((c) => c + 1)} dica="Aprova o tratamento" atalho="Ctrl Enter">{`Aprovar (${cliques})`}</Botao>
      <Botao familia="comBorda" carregando={carregando} icone="refresh-cw" onClick={() => { setCarregando(true); setTimeout(() => setCarregando(false), 1500); }}>Renderizar prova</Botao>
    </Linha>
  );
}

export default definirSecao({
  id: "botao",
  titulo: "Botão",
  grupo: "Primitivas",
  ordem: 30,
  descricao: "Quatro famílias, sete estados.",
  largura: 1856,
  altura: 864,
  Conteudo: () => {
    const linhas: LinhaDaMatriz[] = FAMILIAS.map((f) => ({
      rotulo: f.rotulo,
      descricao: f.descricao,
      celulas: [
        <Botao key="n" familia={f.familia} icone={f.icone}>{f.texto}</Botao>,
        <Botao key="h" familia={f.familia} icone={f.icone} forcar="hover">{f.texto}</Botao>,
        <Botao key="p" familia={f.familia} icone={f.icone} forcar="pressionado">{f.texto}</Botao>,
        <Botao key="f" familia={f.familia} icone={f.icone} forcar="foco">{f.texto}</Botao>,
        <Botao key="d" familia={f.familia} icone={f.icone} desabilitado>{f.texto}</Botao>,
        <Botao key="c" familia={f.familia} icone={f.icone} carregando>{f.texto}</Botao>,
        f.selecionavel ? <Botao key="s" familia={f.familia} icone={f.icone} selecionado>{f.texto}</Botao> : <NaoSeAplica key="s" />,
      ],
    }));
    return (
      <Pagina
        titulo="Regras de interação"
        descricao="Definidas uma vez; todo componente segue. O hover muda na hora (o GPUIX não tem transição no hover) e é sempre mais sutil que o selecionado. Peça com borda clareia só a borda no hover; peça sem borda ganha um véu translúcido. O anel de foco (2 px, cor focus) só aparece pelo teclado. Carregando mantém o tamanho exato: o rótulo some, o indicador fica no centro. Selecionar nunca muda o peso da fonte."
      >
        <Matriz colunas={COLUNAS} linhas={linhas} larguraDoRotulo={220} larguraDaColuna={218} />
        <Bloco titulo="Tamanhos, só ícone e dica">
          <Linha e={{ gap: espaco[6], alignItems: "center" }}>
            <Celula legenda="md · 36 px"><Botao familia="comBorda" icone="plus">Novo vídeo</Botao></Celula>
            <Celula legenda="sm · 28 px"><Botao familia="comBorda" tamanho="sm" icone="plus">Novo vídeo</Botao></Celula>
            <Celula legenda="só ícone"><Botao familia="semBorda" somenteIcone icone="settings" rotuloAcessivel="Configurações" dica="Configurações" /></Celula>
            <Celula legenda="só ícone · sm"><Botao familia="comBorda" tamanho="sm" somenteIcone icone="paperclip" rotuloAcessivel="Anexar" /></Celula>
            <Celula legenda="só ícone · selecionado"><Botao familia="semBorda" somenteIcone icone="panel-right" rotuloAcessivel="Painel" selecionado /></Celula>
          </Linha>
        </Bloco>
        <Bloco titulo="Ao vivo" descricao="Passe o mouse, aperte, use Tab. O carregando dura 1,5 s e não responde a clique.">
          <Interativo />
        </Bloco>
      </Pagina>
    );
  },
});
