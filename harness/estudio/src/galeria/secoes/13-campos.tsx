import { useState } from "react";
import { espaco } from "../../tema/tokens";
import { Coluna, Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { AreaTexto, CampoTexto } from "../../componentes/base/campo";
import { Botao } from "../../componentes/base/botao";
import { definirSecao } from "../secao";
import { Bloco, Celula, Grade, Pagina } from "../kit";

function AoVivo() {
  const [texto, setTexto] = useState("");
  const [enviado, setEnviado] = useState("");
  return (
    <Linha e={{ gap: espaco[6] }}>
      <CampoTexto rotulo="Título do vídeo" placeholder="Validação de atendimentos" valor={texto} onMudar={setTexto} onEnviar={setEnviado} ajuda="Só o título é obrigatório. Enter envia." largura={320} testId="campo-vivo" />
      <Coluna e={{ gap: espaco[1], width: 320 }} testId="eco-enviado">
        <Texto tipo="small" cor="textMuted">Enviado (Enter)</Texto>
        <Texto>{enviado === "" ? "nada ainda" : `enviado: ${enviado}`}</Texto>
      </Coluna>
    </Linha>
  );
}

export default definirSecao({
  id: "campos",
  titulo: "Campo de texto",
  grupo: "Primitivas",
  ordem: 40,
  descricao: "CampoTexto e AreaTexto: moldura nossa, edição nativa do GPUIX.",
  largura: 1360,
  altura: 1008,
  Conteudo: () => (
    <Pagina titulo="Campo de texto" descricao="O <input> e o <textarea> do GPUIX trazem caret, seleção, IME e clipboard; a moldura é nossa. Borda de 1 px, no hover só a borda clareia, no foco ela vira a cor focus. Erro diz o que aconteceu e o que fazer. O <input> não tem padding próprio: ele fica na moldura.">
      <Bloco titulo="CampoTexto · estados">
        <Grade gap={espaco[6]}>
          <Celula legenda="normal" largura={250}><CampoTexto placeholder="Escreva para o pi…" valor="" /></Celula>
          <Celula legenda="hover" largura={250}><CampoTexto placeholder="Escreva para o pi…" valor="" forcar="hover" /></Celula>
          <Celula legenda="foco" largura={250}><CampoTexto placeholder="Escreva para o pi…" valor="" forcar="foco" /></Celula>
          <Celula legenda="preenchido" largura={250}><CampoTexto valor="Validação de atendimentos" /></Celula>
          <Celula legenda="erro" largura={250}><CampoTexto valor="validacao" erro="Esse slug já existe. Escolha outro." /></Celula>
          <Celula legenda="desabilitado" largura={250}><CampoTexto valor="agrotrace" desabilitado /></Celula>
          <Celula legenda="com ícone" largura={250}><CampoTexto icone="search" placeholder="Buscar ou comando" valor="" /></Celula>
          <Celula legenda="mono (caminho, id)" largura={250}><CampoTexto mono valor="src/videos/validacao" /></Celula>
          <Celula legenda="com rótulo e ajuda" largura={250}><CampoTexto rotulo="Marca" valor="agrotrace" ajuda="Vem de src/brands." /></Celula>
          <Celula legenda="com ação no fim" largura={250}><CampoTexto placeholder="Slug" valor="" fim={<Botao familia="semBorda" tamanho="sm" somenteIcone icone="refresh-cw" rotuloAcessivel="Gerar" />} /></Celula>
        </Grade>
      </Bloco>
      <Bloco titulo="AreaTexto · estados" descricao="Cresce de `linhasMin` a `linhasMax` (o composer vai de 1 a 8) e rola dentro de si.">
        <Grade gap={espaco[6]}>
          <Celula legenda="normal" largura={320}><AreaTexto placeholder="Escreva para o pi. / para comandos, @ para arquivos" valor="" linhasMin={3} /></Celula>
          <Celula legenda="foco" largura={320}><AreaTexto valor={"Rodei o conferir e achei dois pontos.\nO salto em 10,8 s é o corte seco planejado."} forcar="foco" linhasMin={3} /></Celula>
          <Celula legenda="erro" largura={320}><AreaTexto valor="" placeholder="Descreva a mudança" erro="Diga o que mudar antes de pedir." linhasMin={3} /></Celula>
          <Celula legenda="desabilitado" largura={320}><AreaTexto valor="O pi está respondendo." desabilitado linhasMin={3} /></Celula>
        </Grade>
      </Bloco>
      <Bloco titulo="Ao vivo" descricao="Clique e digite (acentos, IME e colar funcionam: é o editor nativo).">
        <AoVivo />
      </Bloco>
    </Pagina>
  ),
});
