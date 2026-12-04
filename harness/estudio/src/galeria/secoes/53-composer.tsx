import { useState } from "react";
import { Composer, alturaDoMenu, ESPACO_ENTRE_MENU_E_CAIXA, type ItemDoMenuDoComposer } from "../../componentes/chat/composer";
import { Estado, QuadroDeChat } from "../../componentes/chat/quadro-da-galeria";
import { Caixa, Coluna, Texto } from "../../componentes/base";
import {
  MODELO_DO_PI, MODELOS, TEXTO_DO_COMPOSER, TEXTO_DO_COMPOSER_TRABALHANDO, TEXTO_NA_FILA, USO_DO_CONTEXTO,
} from "../../dados/chat";
import type { ItemDeMenu } from "../../componentes/base";
import { itensDoMenuDeComandos } from "../../estado/comandos-do-composer";
import { itensDeArquivos } from "../../componentes/chat/arquivos-do-menu";
import { arquivosDoRoteiro } from "../../dados/telas";
import { espaco } from "../../tema/tokens";
import { definirSecao } from "../secao";

// Os comandos do registro, como no vídeo em que todos valem: fase prova (revisar), uma parada esperando você (aprovar) e uma meta possível.
const comandos: readonly ItemDoMenuDoComposer[] = itensDoMenuDeComandos({
  slug: "exemplo", fase: "prova", pedidoPendente: 1, meta: { id: "proximo_portao", rotulo: "Até o próximo portão", detalhe: "", condicao: { tipo: "proximo_portao" } },
  comandos: { aprovar: async () => ({ ok: true }), pedirRevisao() {}, definirMeta() {} }, mostrarEstado() {},
});
// O menu "Meta": uma condição vale, a outra já foi cumprida (o motivo aparece no lugar do apoio) e os comentários de um item esperam.
const metas: readonly ItemDeMenu[] = [
  { id: "proximo_portao", rotulo: "Até o próximo portão", detalhe: "o pi segue sozinho e para na próxima aprovação", icone: "check" },
  { id: "conferencia_limpa", rotulo: "Até a conferência ficar limpa", detalhe: "A conferência já está limpa.", icone: "circle", desabilitado: true },
  { id: "comentarios_resolvidos:prova-31", rotulo: "Até resolver os comentários de prova-31", detalhe: "2 comentários abertos", icone: "circle" },
];
const arquivos: readonly ItemDoMenuDoComposer[] = itensDeArquivos(arquivosDoRoteiro("validacao-atendimentos-2"));
const base = { modelo: MODELO_DO_PI, modelos: MODELOS, contexto: USO_DO_CONTEXTO, comandos, arquivos, metas } as const;

/** O menu flutua acima da caixa; na foto reservamos o lugar dele para a legenda não ficar embaixo. */
const ComMenuAberto = ({ itens, children }: { itens: number; children: React.ReactNode }) => (
  <Caixa e={{ paddingTop: alturaDoMenu(itens) + ESPACO_ENTRE_MENU_E_CAIXA }}>{children}</Caixa>
);

function AoVivo() {
  const [enviado, setEnviado] = useState<string[]>([]);
  const [fila, setFila] = useState<string | null>(null);
  const [trabalhando, setTrabalhando] = useState(false);
  return (
    <Coluna e={{ gap: espaco[3] }}>
      <Composer
        {...base}
        piTrabalhando={trabalhando}
        fila={fila ?? undefined}
        onRemoverDaFila={() => setFila(null)}
        onEnviar={(t) => (setEnviado((e) => [...e, t]), setTrabalhando(true))}
        onEnfileirar={setFila}
        onParar={() => setTrabalhando(false)}
        testId="composer-vivo"
      />
      <Coluna e={{ gap: 2 }} testId="composer-eco">
        <Texto tipo="small" cor="textMuted">Enter envia e o pi passa a trabalhar; escreva de novo para enfileirar; o quadrado para.</Texto>
        <Texto tipo="mono" cor="textMuted">{enviado.length === 0 ? "nada enviado" : `enviado: ${enviado.at(-1)}`}</Texto>
      </Coluna>
    </Coluna>
  );
}

export default definirSecao({
  id: "composer",
  titulo: "Composer",
  grupo: "Chat",
  ordem: 53,
  descricao: "A caixa de escrever: de 1 a 8 linhas, com modelo, anexo, contexto e enviar.",
  largura: 1152,
  altura: 2320,
  Conteudo: () => (
    <QuadroDeChat
      titulo="Composer"
      descricao="A caixa onde você fala com o pi. Cresce de 1 a 8 linhas. Embaixo: o modelo (troca por sessão), anexar, quanto do contexto já foi usado e enviar. Enviar só fica verde com texto e sem parada esperando você (a parada tem a ação principal). / abre os comandos, @ abre arquivos do vídeo. Com o pi trabalhando, enviar vira parar, e o que você escrever entra como próxima mensagem."
    >
      <Estado legenda="vazio">
        <Composer {...base} />
      </Estado>
      <Estado legenda="foco (teclado)">
        <Composer {...base} forcarFoco />
      </Estado>
      <Estado legenda="com texto">
        <Composer {...base} valorInicial={TEXTO_DO_COMPOSER} />
      </Estado>
      <Estado legenda="com texto e uma parada esperando você">
        <Composer {...base} valorInicial={TEXTO_DO_COMPOSER} paradaPendente />
      </Estado>
      <Estado legenda="oito linhas (o máximo; depois rola dentro)">
        <Composer {...base} valorInicial={Array.from({ length: 9 }, (_, i) => `Linha ${i + 1} do pedido: renderiza a prova e confere o marco ${i + 1}.`).join("\n")} />
      </Estado>
      <Estado legenda="comandos /">
        <ComMenuAberto itens={comandos.length}>
          <Composer {...base} valorInicial="/" />
        </ComMenuAberto>
      </Estado>
      <Estado legenda="arquivos @">
        <ComMenuAberto itens={arquivos.length}>
          <Composer {...base} valorInicial="Olha o @t" />
        </ComMenuAberto>
      </Estado>
      <Estado legenda="comando que não vale agora (/aprovar sem parada): o motivo fica embaixo do texto">
        <Composer {...base} comandos={comandos.filter((c) => c.id !== "aprovar")} valorInicial="/aprovar" aviso="Não há parada esperando você." />
      </Estado>
      <Estado legenda="menu Meta (✓ é a meta em vigor; o motivo de cada opção que não vale)">
        <Caixa e={{ paddingTop: 3 * 48 + 2 * 1 + 8 + 4 }}>
          <Composer {...base} metaAbertaInicial />
        </Caixa>
      </Estado>
      <Estado legenda="pi trabalhando">
        <Composer {...base} piTrabalhando fila={TEXTO_NA_FILA} valorInicial={TEXTO_DO_COMPOSER_TRABALHANDO} />
      </Estado>
      <Estado legenda="vídeo legado (desabilitado)">
        <Composer {...base} desabilitado="Vídeo legado: só leitura. Crie um vídeo novo para trabalhar com o pi." />
      </Estado>
      <Estado legenda="ao vivo (clique e digite; / e @ abrem os menus)">
        <ComMenuAberto itens={comandos.length}>
          <AoVivo />
        </ComMenuAberto>
      </Estado>
    </QuadroDeChat>
  ),
});
