import { espaco } from "../../tema/tokens";
import { Botao } from "../../componentes/base/botao";
import { Menu, type ItemDeMenu } from "../../componentes/base/menu";
import { Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { useState } from "react";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

const ITENS: ItemDeMenu[] = [
  { id: "abrir", rotulo: "Abrir tratamento.md", icone: "file-text", atalho: "Ctrl O" },
  { id: "copiar", rotulo: "Copiar caminho", icone: "copy" },
  { id: "pasta", rotulo: "Mostrar na pasta", icone: "folder-open", desabilitado: true },
  { id: "apagar", rotulo: "Descartar versão", icone: "trash-2", perigo: true, separador: true },
];

/** Com `detalhe` o item ganha uma segunda linha; no item desabilitado ela é o motivo. */
const ITENS_COM_DETALHE: ItemDeMenu[] = [
  { id: "portao", rotulo: "Até o próximo portão", icone: "check", detalhe: "o pi segue sozinho e para na próxima aprovação" },
  { id: "conferencia", rotulo: "Até a conferência ficar limpa", icone: "circle", desabilitado: true, detalhe: "A conferência já está limpa." },
];

function AoVivo() {
  const [ultimo, setUltimo] = useState("nenhuma");
  const itens = ITENS.map((i) => ({ ...i, onSelecionar: () => setUltimo(i.rotulo) }));
  return (
    <Linha e={{ alignItems: "center", gap: espaco[4] }}>
      <Menu itens={itens} gatilho={({ alternar }) => <Botao familia="comBorda" icone="ellipsis" somenteIcone rotuloAcessivel="Mais ações" onClick={alternar} testId="menu-gatilho" />} />
      <Texto tipo="small" cor="textMuted">{`última ação: ${ultimo}`}</Texto>
    </Linha>
  );
}

export default definirSecao({
  id: "menu",
  titulo: "Menu",
  grupo: "Primitivas",
  ordem: 90,
  descricao: "Menu de ações numa camada ancorada.",
  largura: 1200,
  altura: 820,
  Conteudo: () => (
    <Pagina titulo="Menu" descricao="A camada ancorada do GPUIX pinta acima de listas virtuais e entra na pilha de Escape (fecha só a de cima). Fundo opaco, borda de 1 px, raio 8 e a sombra shadow. O hover muda na hora. Setas movem, Enter aciona.">
      <Bloco titulo="Aberto">
        <Linha e={{ height: 232, gap: espaco[8] }}>
          <Celula legenda="abre para baixo, alinhado ao início">
            <Menu abertoInicial itens={ITENS} gatilho={({ alternar }) => <Botao familia="comBorda" icone="ellipsis" onClick={alternar}>Ações</Botao>} />
          </Celula>
        </Linha>
      </Bloco>
      <Bloco titulo="Com apoio (o motivo de um item desabilitado)">
        <Linha e={{ height: 140, gap: espaco[8] }}>
          <Celula legenda="duas linhas por item">
            <Menu abertoInicial largura={320} itens={ITENS_COM_DETALHE} gatilho={({ alternar }) => <Botao familia="semBorda" tamanho="sm" icone="target" onClick={alternar}>Meta</Botao>} />
          </Celula>
        </Linha>
      </Bloco>
      <Bloco titulo="Ao vivo"><AoVivo /></Bloco>
    </Pagina>
  ),
});
