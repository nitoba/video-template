// Lateral de vídeos (docs/harness/referencias/lateral.png). Aberta tem 248 px: marca e recolher, "Novo vídeo", busca,
// a lista (grupo "Em andamento" e o grupo "Legados (só leitura)", recolhível) e o rodapé com o gasto de voz.
// Recolhida tem 56 px: iniciais e o ponto de estado. A lista é sempre uma <virtual-list>: com 40 vídeos ou mais é ela
// que segura a partida e a rolagem. Cada linha é um Button (tab stop e teclado); hover e foco são nativos.
import { createContext, useContext, useMemo, useState } from "react";
import { Button } from "@gpuix/react/button";
import { fileURLToPath } from "node:url";
import { cor, espaco, layout, raio } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo, type Estilo } from "../../tema/estilo";
import type { VideoAtivo, VideoDaLista } from "../../dados/moldura";
import { Botao } from "../base/botao";
import { Caixa, Coluna, Linha } from "../base/caixa";
import { Icone } from "../base/icone";
import { Indicador } from "../base/indicador";
import { Tooltip } from "../base/tooltip";
import { dolares, iniciais, linhasDaLateral, subtituloDoVideo, videosDaColuna, type LinhaDaLateral } from "./logica";
import { ListaVirtual, Ponto, Selo, TextoPx } from "./pecas";

const WORDMARK = fileURLToPath(new URL("../../../../../docs/harness/agrotrace-wordmark.png", import.meta.url));

/** Altura da linha de um vídeo na lista aberta (44) mais os 2 px entre as linhas. */
const ALTURA_DA_LINHA = 46;
const anelDaLista = { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: 1 } as const;

export type EstadoForcadoDaLinha = "hover" | "foco";

export interface LateralDeVideosProps {
  videos: readonly VideoDaLista[];
  /** O slug do vídeo aberto. */
  selecionado?: string;
  recolhida?: boolean;
  onAlternar?: () => void;
  onSelecionar?: (slug: string) => void;
  onNovoVideo?: () => void;
  onConfiguracoes?: () => void;
  /** Créditos de voz gastos em todos os vídeos (só informação, sem limite). */
  gastoDaVoz: number;
  /** O texto da busca ao abrir. */
  buscaInicial?: string;
  /** O grupo de legados começa aberto (padrão) ou recolhido. */
  legadosAbertos?: boolean;
  /** Desenha hover ou foco em linhas sem mouse nem teclado, por slug (galeria e testes). */
  forcar?: Readonly<Record<string, EstadoForcadoDaLinha>>;
  /** Prefixo dos `testId` (`lateral` por padrão). Muda quando a mesma tela mostra duas laterais. */
  prefixo?: string;
}

const Prefixo = createContext("lateral");
const useTid = () => {
  const p = useContext(Prefixo);
  return (nome: string) => `${p}-${nome}`;
};

export function LateralDeVideos(props: LateralDeVideosProps) {
  return <Prefixo.Provider value={props.prefixo ?? "lateral"}>{props.recolhida ? <LateralRecolhida {...props} /> : <LateralAberta {...props} />}</Prefixo.Provider>;
}

// ---------------------------------------------------------------------------------------------------------------
// Aberta

function LateralAberta({ videos, selecionado, onAlternar, onSelecionar, onNovoVideo, onConfiguracoes, gastoDaVoz, buscaInicial = "", legadosAbertos: abertosDeInicio = true, forcar }: LateralDeVideosProps) {
  const t = useTid();
  const [busca, setBusca] = useState(buscaInicial);
  const [legadosAbertos, setLegadosAbertos] = useState(abertosDeInicio);
  const linhas = useMemo(() => linhasDaLateral(videos, busca, legadosAbertos), [videos, busca, legadosAbertos]);
  const semVideos = videos.length === 0;
  return (
    <Coluna e={{ width: layout.lateral, height: "100%", flexShrink: 0, backgroundColor: cor.surface, borderRightWidth: 1, borderColor: cor.border }} nome="LateralDeVideos">
      <Linha e={{ height: layout.topo, flexShrink: 0, alignItems: "center", justifyContent: "space-between", paddingLeft: 14, paddingRight: espaco[2], borderBottomWidth: 1, borderColor: cor.divider }} nome="LateralDeVideos.topo">
        <Linha e={{ alignItems: "center", gap: espaco[2] }}>
          <img src={WORDMARK} alt="Agrotrace" objectFit="contain" style={estilo({ width: 86, height: 16 }, "LateralDeVideos.marca")} />
          <TextoPx tamanho={13} linha={15} cor="textMuted" fixo>Estúdio</TextoPx>
        </Linha>
        <Botao familia="semBorda" tamanho="sm" somenteIcone icone="panel-left-close" rotuloAcessivel="Recolher a lateral" dica="Recolher a lateral" onClick={onAlternar} testId={t("recolher")} />
      </Linha>

      <Coluna e={{ flexShrink: 0, gap: espaco[2], paddingTop: espaco[3], paddingBottom: espaco[2], paddingLeft: 10, paddingRight: 10 }} nome="LateralDeVideos.acoes">
        <BotaoNovoVideo onClick={onNovoVideo} />
        {!semVideos && <CampoDeBusca valor={busca} onMudar={setBusca} />}
      </Coluna>

      <ListaVirtual alturaEstimada={ALTURA_DA_LINHA} padding={espaco[2]} paddingHorizontal={10} testId={t("lista")}>
        {linhas.map((l) => (
          <ItemDaLista key={chaveDaLinha(l)} linha={l} selecionado={selecionado} forcar={forcar} onSelecionar={onSelecionar} onAlternarLegados={() => setLegadosAbertos((a) => !a)} />
        ))}
      </ListaVirtual>

      <Linha e={{ height: 48, flexShrink: 0, alignItems: "center", justifyContent: "space-between", paddingLeft: 14, paddingRight: 14, borderTopWidth: 1, borderColor: cor.divider }} nome="LateralDeVideos.rodape">
        <TextoPx tamanho={12} linha={14} cor="textPlaceholder" fixo>{`Voz: ${dolares(gastoDaVoz)} gastos`}</TextoPx>
        <Botao familia="semBorda" tamanho="sm" somenteIcone icone="settings" rotuloAcessivel="Configurações" dica="Configurações" onClick={onConfiguracoes} testId={t("configuracoes")} />
      </Linha>
    </Coluna>
  );
}

const chaveDaLinha = (l: LinhaDaLateral): string => (l.tipo === "video" ? `v:${l.video.slug}` : l.tipo === "grupo" ? `g:${l.id}` : l.tipo);

function ItemDaLista({ linha, selecionado, forcar, onSelecionar, onAlternarLegados }: { linha: LinhaDaLateral; selecionado?: string; forcar?: LateralDeVideosProps["forcar"]; onSelecionar?: (slug: string) => void; onAlternarLegados: () => void }) {
  const t = useTid();
  switch (linha.tipo) {
    case "grupo":
      return (
        <Caixa e={{ height: 14, marginBottom: 2 }} nome="LateralDeVideos.grupo">
          <TextoPx tamanho={12} linha={14} cor="textPlaceholder" fixo>{linha.rotulo}</TextoPx>
        </Caixa>
      );
    case "legados":
      return <GrupoDeLegados total={linha.total} aberto={linha.aberto} onAlternar={onAlternarLegados} />;
    case "video":
      return (
        <Caixa e={{ paddingBottom: 2 }} nome="LateralDeVideos.linha">
          <LinhaDoVideo video={linha.video} selecionado={linha.video.slug === selecionado} forcar={forcar?.[linha.video.slug]} onSelecionar={onSelecionar} />
        </Caixa>
      );
    case "vazio":
      return (
        <Coluna e={{ paddingTop: espaco[2], paddingBottom: espaco[2], paddingLeft: 2, gap: 2 }} nome="LateralDeVideos.vazio">
          <TextoPx tamanho={13} linha={18} cor="textMuted" fixo>Nenhum vídeo ainda</TextoPx>
        </Coluna>
      );
    case "semResultado":
      return (
        <Coluna e={{ paddingTop: espaco[2], paddingBottom: espaco[2], paddingLeft: 2, gap: 2 }} nome="LateralDeVideos.semResultado" testId={t("sem-resultado")}>
          <TextoPx tamanho={13} linha={18} cor="textMuted" truncar fixo e={{ width: 208 }}>{`Nenhum vídeo com “${linha.busca}”`}</TextoPx>
          <TextoPx tamanho={12} linha={16} cor="textPlaceholder" fixo>Busque pelo título ou pelo nome da pasta.</TextoPx>
        </Coluna>
      );
  }
}

function LinhaDoVideo({ video, selecionado, forcar, onSelecionar }: { video: VideoDaLista; selecionado: boolean; forcar?: EstadoForcadoDaLinha; onSelecionar?: (slug: string) => void }) {
  const t = useTid();
  const legado = video.legado;
  const ilegivel = "ilegivel" in video;
  const corDoTitulo = legado ? "textDisabled" : "text";
  const corDaFase = legado ? "textDisabled" : ilegivel ? "dangerText" : "textPlaceholder";
  const espera = !video.legado && !ilegivel && video.pi === "espera";
  const trabalhando = !video.legado && !ilegivel && video.pi === "trabalhando";
  const veu = selecionado ? cor.tintSelected : cor.tintHover;
  const base: Estilo = {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: espaco[2],
    position: "relative",
    width: "100%",
    height: 44,
    paddingLeft: espaco[2],
    paddingRight: espaco[2],
    borderRadius: raio.md,
    backgroundColor: selecionado ? cor.tintSelected : forcar === "hover" ? cor.tintHover : "transparent",
    cursor: "pointer",
    ...(forcar === "foco" && anelDaLista),
    ...(forcar === undefined && { hover: { backgroundColor: veu }, active: { backgroundColor: cor.tintPressed }, focusVisible: anelDaLista }),
  };
  return (
    <Button onClick={() => onSelecionar?.(video.slug)} testId={t(`video-${video.slug}`)} aria-selected={selecionado} style={estilo(base, "LateralDeVideos.video")}>
      {selecionado && <Caixa e={{ position: "absolute", left: 0, top: 8, width: 2, height: 20, borderRadius: 1, backgroundColor: cor.primary }} nome="LateralDeVideos.marca" />}
      <Coluna e={{ flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 1 }}>
        <TextoPx tamanho={13} linha={15} peso={500} cor={corDoTitulo} truncar fixo>{video.titulo}</TextoPx>
        <TextoPx tamanho={12} linha={14} cor={corDaFase} truncar fixo>{video.legado ? "sem histórico" : "ilegivel" in video ? "histórico ilegível" : subtituloDoVideo(video)}</TextoPx>
      </Coluna>
      {video.legado && <Selo tom="apagado" variante="legado">legado</Selo>}
      {espera && <Ponto tom="aviso" />}
      {trabalhando && <Indicador tamanho={12} cor="infoStrong" traco={2.5} />}
    </Button>
  );
}

function GrupoDeLegados({ total, aberto, onAlternar }: { total: number; aberto: boolean; onAlternar: () => void }) {
  const t = useTid();
  return (
    <Caixa e={{ paddingBottom: 2 }} nome="LateralDeVideos.legados">
      <Button
        onClick={onAlternar}
        testId={t("legados")}
        aria-expanded={aberto}
        style={estilo(
          {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            width: "100%",
            height: 30,
            paddingTop: espaco[3],
            paddingBottom: espaco[1],
            paddingLeft: espaco[2],
            paddingRight: espaco[2],
            borderRadius: raio.md,
            cursor: "pointer",
            hover: { backgroundColor: cor.tintHover },
            focusVisible: anelDaLista,
          },
          "LateralDeVideos.legados.botao",
        )}
      >
        <Icone nome={aberto ? "chevron-down" : "chevron-right"} tamanho={13} cor="textPlaceholder" />
        <TextoPx tamanho={12} linha={14} cor="textPlaceholder" fixo>{`Legados (só leitura) · ${total}`}</TextoPx>
      </Button>
    </Caixa>
  );
}

function BotaoNovoVideo({ onClick }: { onClick?: () => void }) {
  const t = useTid();
  return (
    <Button
      onClick={() => onClick?.()}
      testId={t("novo-video")}
      style={estilo(
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: espaco[2],
          width: "100%",
          height: 32,
          paddingLeft: 10,
          paddingRight: 10,
          backgroundColor: cor.surface,
          borderWidth: 1,
          borderColor: cor.border,
          borderRadius: raio.md,
          cursor: "pointer",
          hover: { borderColor: cor.borderHover },
          active: { backgroundColor: cor.tintPressed },
          focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento },
        },
        "LateralDeVideos.novo",
      )}
    >
      <Icone nome="plus" tamanho={15} cor="text" />
      <Caixa e={{ flexGrow: 1, minWidth: 0 }}>
        <TextoPx tamanho={13} linha={15} peso={500} fixo>Novo vídeo</TextoPx>
      </Caixa>
      <TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" fixo>Ctrl N</TextoPx>
    </Button>
  );
}

const temaDoCampo = { caret: cor.focus, text: cor.text, textFaint: cor.textPlaceholder, textMuted: cor.textMuted } as const;

function CampoDeBusca({ valor, onMudar }: { valor: string; onMudar: (v: string) => void }) {
  const t = useTid();
  const [focado, setFocado] = useState(false);
  return (
    <Linha
      e={{ alignItems: "center", gap: espaco[2], height: 32, paddingLeft: 10, paddingRight: valor === "" ? 10 : 2, backgroundColor: cor.fill1, borderWidth: 1, borderColor: focado ? cor.focus : "transparent", borderRadius: raio.md, cursor: "text" }}
      nome="LateralDeVideos.busca"
    >
      <Icone nome="search" tamanho={14} cor="textPlaceholder" />
      <input
        testId={t("busca")}
        value={valor}
        placeholder="Buscar ou comando"
        theme={temaDoCampo}
        onFocus={() => setFocado(true)}
        onBlur={() => setFocado(false)}
        onChange={(e) => onMudar(e.value ?? "")}
        style={estilo({ flexGrow: 1, minWidth: 0, fontFamily: "Rubik", fontSize: 13, lineHeight: 16, fontWeight: 400, color: cor.text }, "LateralDeVideos.busca.input")}
      />
      {valor === "" ? (
        <TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" fixo>Ctrl K</TextoPx>
      ) : (
        <Botao familia="semBorda" tamanho="sm" somenteIcone icone="x" rotuloAcessivel="Limpar a busca" onClick={() => onMudar("")} testId={t("busca-limpar")} />
      )}
    </Linha>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Recolhida

function LateralRecolhida({ videos, selecionado, onAlternar, onSelecionar, onNovoVideo, forcar }: LateralDeVideosProps) {
  const t = useTid();
  const lista = useMemo(() => videosDaColuna(videos), [videos]);
  return (
    <Coluna e={{ width: layout.lateralRecolhida, height: "100%", flexShrink: 0, alignItems: "center", gap: 6, paddingTop: espaco[2], backgroundColor: cor.surface, borderRightWidth: 1, borderColor: cor.border }} nome="LateralDeVideos.recolhida">
      <Botao familia="semBorda" tamanho="sm" somenteIcone icone="panel-left-open" rotuloAcessivel="Abrir a lateral" dica="Abrir a lateral" onClick={onAlternar} testId={t("abrir")} />
      <Botao familia="semBorda" tamanho="sm" somenteIcone icone="plus" rotuloAcessivel="Novo vídeo" dica="Novo vídeo" atalho="Ctrl N" onClick={onNovoVideo} />
      <Botao familia="semBorda" tamanho="sm" somenteIcone icone="search" rotuloAcessivel="Buscar ou comando" dica="Buscar ou comando" atalho="Ctrl K" />
      <Caixa e={{ width: 24, height: 1, flexShrink: 0, marginTop: 0, marginBottom: 0, backgroundColor: cor.divider }} nome="LateralDeVideos.divisor" />
      <ListaVirtual alturaEstimada={42} testId={t("lista-recolhida")}>
        {lista.map((v) => (
          <Linha key={v.slug} e={{ justifyContent: "center", paddingBottom: 6 }} nome="LateralDeVideos.recolhida.linha">
            <SiglaDoVideo video={v} selecionado={v.slug === selecionado} forcar={forcar?.[v.slug]} onSelecionar={onSelecionar} />
          </Linha>
        ))}
      </ListaVirtual>
    </Coluna>
  );
}

function SiglaDoVideo({ video, selecionado, forcar, onSelecionar }: { video: VideoAtivo; selecionado: boolean; forcar?: EstadoForcadoDaLinha; onSelecionar?: (slug: string) => void }) {
  const t = useTid();
  const fundo = selecionado ? cor.tintSelected : forcar === "hover" ? cor.fill2 : cor.fill1;
  return (
    <Tooltip texto={video.titulo} lado="right">
      <Button
        onClick={() => onSelecionar?.(video.slug)}
        testId={t(`sigla-${video.slug}`)}
        aria-label={video.titulo}
        aria-selected={selecionado}
        style={estilo(
          {
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
            width: 36,
            height: 36,
            borderRadius: raio.md,
            backgroundColor: fundo,
            cursor: "pointer",
            ...(forcar === "foco" && anelDaLista),
            ...(forcar === undefined && { hover: { backgroundColor: selecionado ? cor.tintSelected : cor.fill2 }, focusVisible: anelDaLista }),
          },
          "LateralDeVideos.sigla",
        )}
      >
        <TextoPx tamanho={13} linha={20} familia="display" peso={600} fixo>{iniciais(video.titulo)}</TextoPx>
        {video.pi === "espera" && <Sinal tom="aviso" />}
        {video.pi === "trabalhando" && <Sinal tom="info" />}
      </Button>
    </Tooltip>
  );
}

function Sinal({ tom }: { tom: "aviso" | "info" }) {
  return (
    <Caixa e={{ position: "absolute", top: 3, right: 2 }} nome="LateralDeVideos.sinal">
      <Ponto tom={tom} tamanho={7} />
    </Caixa>
  );
}

