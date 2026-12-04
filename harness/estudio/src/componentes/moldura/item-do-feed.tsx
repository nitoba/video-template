// Item do feed (docs/harness/referencias/item_feed.png). Tudo o que uma sessão publica (tratamento, tela, folha, prova,
// render, conferência, revisão) entra no feed do painel, do mais novo para o mais antigo. A miniatura é o próprio
// artefato; sem imagem vale o ícone do tipo. Um ponto verde marca o que você ainda não abriu; comentários abertos viram
// contagem; a revisão mostra o veredito (entregar em verde, refazer em âmbar). Selecionado é o item aberto no player.
import type { ReactNode } from "react";
import { Button } from "@gpuix/react/button";
import { cor, espaco, raio } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo, type Estilo } from "../../tema/estilo";
import type { ItemDoFeedDados } from "../../dados/moldura";
import { Caixa, Coluna, Linha } from "../base/caixa";
import { Icone } from "../base/icone";
import { ICONE_DO_TIPO, linhaDoTipo, metaDoItem, textoDosAchados } from "./logica";
import { ListaVirtual, Miniatura, Selo, TextoPx, useImagemQueAbre } from "./pecas";

const anel = { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento } as const;
const LARGURA_DA_MINIATURA = 112;
const ALTURA_DA_MINIATURA = 63;

export interface ItemDoFeedProps {
  item: ItemDoFeedDados;
  /** Aberto no player. */
  selecionado?: boolean;
  onAbrir?: (id: string) => void;
  /** Desenha hover ou foco sem mouse nem teclado (galeria e testes). */
  forcar?: "hover" | "foco";
  /** Fixa o estado de falha da miniatura. Sem ele vale a conferência do arquivo no disco. */
  miniaturaFalhou?: boolean;
}

function estiloDoCartao(selecionado: boolean, forcar?: "hover" | "foco"): Estilo {
  return {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: espaco[3],
    width: "100%",
    // 9 px mais a borda de 1 px: o desenho mede 10 de margem com a borda por dentro.
    padding: 9,
    backgroundColor: selecionado ? cor.tintSelected : forcar === "hover" ? cor.tintHover : cor.surface,
    borderWidth: 1,
    borderColor: selecionado ? cor.accentBorder : cor.border,
    borderStyle: "solid",
    borderRadius: raio.lg,
    cursor: "pointer",
    ...(forcar === "foco" && anel),
    ...(forcar === undefined && { hover: { backgroundColor: selecionado ? cor.tintSelected : cor.tintHover }, active: { backgroundColor: cor.tintPressed }, focusVisible: anel }),
  };
}

export function ItemDoFeed({ item, selecionado = false, onAbrir, forcar, miniaturaFalhou }: ItemDoFeedProps) {
  const imagem = useImagemQueAbre(item.miniatura);
  const falhou = miniaturaFalhou ?? (item.miniatura !== undefined && !imagem.abre);
  const abrir = () => onAbrir?.(item.id);
  const icone = ICONE_DO_TIPO[item.tipo];
  const texto = <TextoDoItem item={item} />;

  if (!falhou) {
    return (
      <Button onClick={abrir} testId={`feed-item-${item.id}`} aria-selected={selecionado} style={estilo(estiloDoCartao(selecionado, forcar), "ItemDoFeed")}>
        <Miniatura src={item.miniatura} largura={LARGURA_DA_MINIATURA} altura={ALTURA_DA_MINIATURA} icone={icone} />
        {texto}
      </Button>
    );
  }
  // Com a miniatura quebrada o quadro leva o botão "Tentar de novo": um Button dentro de outro não é válido, então o
  // cartão vira um `div` e o clique de abrir fica no texto.
  return (
    <Linha e={{ ...estiloDoCartao(selecionado, forcar), flexDirection: "row" }} nome="ItemDoFeed.falhou" testId={`feed-item-${item.id}`}>
      <Miniatura src={item.miniatura} largura={LARGURA_DA_MINIATURA} altura={ALTURA_DA_MINIATURA} icone={icone} falhou onTentarDeNovo={imagem.tentarDeNovo} />
      <Button
        onClick={abrir}
        testId={`feed-item-abrir-${item.id}`}
        style={estilo({ display: "flex", flexDirection: "row", flexGrow: 1, minWidth: 0, alignItems: "center", borderRadius: raio.md, cursor: "pointer", focusVisible: anel }, "ItemDoFeed.abrir")}
      >
        {texto}
      </Button>
    </Linha>
  );
}

function TextoDoItem({ item }: { item: ItemDoFeedDados }) {
  const temEtiqueta = item.veredito !== undefined || item.achados !== undefined;
  return (
    <Coluna e={{ flexGrow: 1, flexShrink: 1, minWidth: 0, gap: espaco[1] }} nome="ItemDoFeed.texto">
      <Linha e={{ alignItems: "center", gap: 6, height: 14 }}>
        <Icone nome={ICONE_DO_TIPO[item.tipo]} tamanho={12} cor="textPlaceholder" />
        <Caixa e={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
          <TextoPx tamanho={12} linha={14} cor="textPlaceholder" truncar fixo>{linhaDoTipo(item)}</TextoPx>
        </Caixa>
        {item.novo && <Caixa e={{ width: 7, height: 7, flexShrink: 0, borderRadius: 4, backgroundColor: cor.primary }} nome="ItemDoFeed.novo" testId="feed-item-novo" />}
      </Linha>
      <TextoPx tamanho={14} linha={17} peso={500} truncar fixo>{item.titulo}</TextoPx>
      <Linha e={{ alignItems: "center", gap: espaco[2], height: temEtiqueta ? 17 : 15 }} nome="ItemDoFeed.meta">
        <Caixa e={{ flexGrow: 1, flexShrink: 1, minWidth: 0 }}>
          <TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" truncar fixo>{metaDoItem(item)}</TextoPx>
        </Caixa>
        {item.comentarios !== undefined && item.comentarios > 0 && (
          <Linha e={{ alignItems: "center", gap: 4, flexShrink: 0 }} nome="ItemDoFeed.comentarios">
            <Icone nome="message-circle" tamanho={12} cor="warnText" />
            <TextoPx tamanho={11} linha={15} familia="mono" cor="warnText" fixo>{String(item.comentarios)}</TextoPx>
          </Linha>
        )}
        {item.veredito && <Selo tom={item.veredito === "entregar" ? "sucesso" : "aviso"}>{item.veredito}</Selo>}
        {item.achados && <Selo tom="neutro">{textoDosAchados(item.achados)}</Selo>}
      </Linha>
    </Coluna>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Feed vazio e lista

/** O feed sem nada publicado: um quadro de borda fina com o que vai aparecer ali. */
export function FeedVazio() {
  return (
    <Coluna
      e={{ width: "100%", alignItems: "center", gap: 6, paddingTop: espaco[6], paddingBottom: espaco[6], paddingLeft: espaco[4], paddingRight: espaco[4], borderWidth: 1, borderColor: cor.divider, borderRadius: raio.lg }}
      nome="FeedVazio"
      testId="feed-vazio"
    >
      <Icone nome="inbox" tamanho={20} cor="textPlaceholder" />
      <TextoPx tamanho={14} linha={17} peso={500} cor="textMuted" fixo>Nada publicado ainda</TextoPx>
      <TextoPx tamanho={13} linha={19} cor="textPlaceholder" alinhar="center" e={{ width: 320 }}>O tratamento, as telas e os renders aparecem aqui conforme o pi publica.</TextoPx>
    </Coluna>
  );
}

export interface FeedListaProps {
  itens: readonly ItemDoFeedDados[];
  selecionado?: string;
  onAbrir?: (id: string) => void;
  forcar?: { id: string; estado: "hover" | "foco" };
  /** O filtro "Todos" do desenho, à direita do título. */
  filtro?: ReactNode;
}

/** O cabeçalho "Feed · 9 itens" e a lista virtual dos itens (a rolagem é da lista; o painel não rola por cima). */
export function FeedLista({ itens, selecionado, onAbrir, forcar, filtro }: FeedListaProps) {
  return (
    <Coluna e={{ height: "100%", minHeight: 0, gap: espaco[3] }} nome="FeedLista">
      <Linha e={{ alignItems: "center", justifyContent: "space-between", flexShrink: 0, height: 20, paddingLeft: espaco[3], paddingRight: espaco[3] }}>
        <TextoPx tamanho={13} linha={16} peso={500} fixo>{itens.length === 0 ? "Feed · vazio" : `Feed · ${itens.length} ${itens.length === 1 ? "item" : "itens"}`}</TextoPx>
        {filtro}
      </Linha>
      {itens.length === 0 ? (
        <Caixa e={{ paddingLeft: espaco[3], paddingRight: espaco[3] }}>
          <FeedVazio />
        </Caixa>
      ) : (
        <ListaVirtual alturaEstimada={91} paddingHorizontal={espaco[3]} testId="feed-lista">
          {itens.map((item) => (
            <Caixa key={item.id} e={{ paddingBottom: espaco[2] }} nome="FeedLista.linha">
              <ItemDoFeed item={item} selecionado={item.id === selecionado} forcar={forcar?.id === item.id ? forcar.estado : undefined} onAbrir={onAbrir} />
            </Caixa>
          ))}
        </ListaVirtual>
      )}
    </Coluna>
  );
}
