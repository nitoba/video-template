// O player do feed (docs/harness/referencias/player.png): a imagem do render, a linha do tempo com marcos, comentários
// e achados, os controles e os estados (pausado, tocando, buscando, modo comentar, comentário preso, sem render, erro).
// O componente só desenha: quem decodifica é o ControladorDoPlayer (usar-player.ts) ou, nas fotos da galeria, um JPEG
// fixo em `src`. Teclado com o player em foco: Espaço toca/pausa, ← e → andam um quadro, C comenta, Esc cancela
// o modo comentar (ou fecha o comentário aberto). O GPUIX não entrega Shift nas teclas: não há passo de um segundo.
import { useState, type ReactNode, type Ref } from "react";
import { Button } from "@gpuix/react/button";
import type { ImgInstance } from "@gpuix/react";
import { cor, espaco, raio, type NomeCor } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo, type Cor } from "../../tema/estilo";
import { Botao } from "../base/botao";
import { Coluna, Linha } from "../base/caixa";
import { Icone } from "../base/icone";
import { Indicador } from "../base/indicador";
import { Texto } from "../base/texto";
import { Tooltip } from "../base/tooltip";
import { useQuadroAtual, type FonteDeQuadro } from "./fonte-de-quadro";
import { useLimites } from "./usar-limites";
import { LinhaDoTempo } from "./linha-do-tempo";
import { formatarQuadro, formatarTempo, pontoNaImagem } from "./tempo";
import type { AchadoDoVideo, ComentarioDoVideo, DadosDoVideo, ErroDoPlayer, EstadoDoPlayer, MarcaDoVideo } from "./tipos";

export interface PlayerProps {
  estado: EstadoDoPlayer;
  /** Sem dados (sem render, erro) o tempo mostra `--:--,--` e a linha do tempo fica parada. */
  dados: DadosDoVideo | null;
  fonte: FonteDeQuadro;
  /** Imagem fixa (a galeria). Ao vivo, use `refDaImagem` e pinte com `setImagePixels`. */
  src?: string;
  refDaImagem?: Ref<ImgInstance>;
  /** Largura dividida pela altura do vídeo. Padrão 16/9. */
  proporcao?: number;
  marcas?: MarcaDoVideo[];
  comentarios?: ComentarioDoVideo[];
  achados?: AchadoDoVideo[];
  /** O comentário aberto: o ponto aparece na imagem e o âmbar da linha do tempo ganha anel. */
  comentarioAbertoId?: string;
  /** Ponto de um comentário que ainda não existe (acabou de clicar na imagem). */
  pontoNovo?: { x: number; y: number } | null;
  modoComentar?: boolean;
  /** Sem onde guardar um comentário (o render ainda não virou um item do feed): o botão fica desligado e o C não faz nada. */
  semComentar?: boolean;
  erro?: ErroDoPlayer | null;
  mudo?: boolean;
  /** A thread do comentário aberto, abaixo do player. */
  thread?: ReactNode;
  largura?: number | `${number}%`;
  /** Sem o cartão em volta (borda, fundo e margem): o player dentro de um painel que já é a superfície. */
  semCartao?: boolean;
  /** Controles curtos: o botão Comentar fica só com o ícone e a tecla (painel de 420 px). */
  compacto?: boolean;
  aoAlternar?: () => void;
  aoAndar?: (quadros: number) => void;
  aoBuscar?: (quadro: number) => void;
  aoAlternarComentar?: () => void;
  aoClicarNaImagem?: (ponto: { x: number; y: number }) => void;
  aoAbrirComentario?: (id: string) => void;
  aoAbrirAchado?: (id: string) => void;
  aoAlternarSom?: () => void;
  aoExpandir?: () => void;
  /** Esc com um comentário aberto (ou um ponto novo) e fora do modo comentar. */
  aoFechar?: () => void;
  testId?: string;
}

const DIAMETRO_DO_PONTO = 22;

function Leitura({ dados, fonte }: { dados: DadosDoVideo | null; fonte: FonteDeQuadro }) {
  const quadro = useQuadroAtual(fonte);
  return (
    <Linha e={{ alignItems: "center", gap: espaco[3] }}>
      <Texto tipo="timecode" fixo e={{ minWidth: 150 }}>
        {dados ? `${formatarTempo(quadro / dados.fps)} / ${formatarTempo(dados.quadros / dados.fps)}` : `${formatarTempo(null)} / ${formatarTempo(null)}`}
      </Texto>
      {dados && <Texto tipo="mono" cor="textMuted" fixo>{formatarQuadro(quadro)}</Texto>}
    </Linha>
  );
}

/** O visual do "Comentar" do player: apagado (texto e ícone em `textDisabled`, cursor de proibido) quando o item não aceita comentário. */
export function visualDoBotaoComentar(ativo: boolean, desabilitado: boolean): { texto: NomeCor; atalho: NomeCor; fundo: Cor; cursor: "pointer" | "not-allowed" } {
  if (desabilitado) return { texto: "textDisabled", atalho: "textDisabled", fundo: "transparent", cursor: "not-allowed" };
  return { texto: ativo ? "warnText" : "textMuted", atalho: ativo ? "warnText" : "textPlaceholder", fundo: ativo ? cor.warnBg : "transparent", cursor: "pointer" };
}

function BotaoComentar({ ativo, desabilitado, aoClicar, compacto }: { ativo: boolean; desabilitado: boolean; aoClicar?: () => void; compacto?: boolean }) {
  const v = visualDoBotaoComentar(ativo, desabilitado);
  return (
    <Tooltip texto="Comentar no quadro" atalho="C">
      <Button
        testId="player-comentar"
        onClick={desabilitado ? undefined : aoClicar}
        style={estilo(
          {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: espaco[2],
            height: 28,
            paddingLeft: espaco[2],
            paddingRight: espaco[2],
            borderRadius: raio.md,
            backgroundColor: v.fundo,
            color: cor[v.texto],
            cursor: v.cursor,
            ...(!ativo && !desabilitado && { hover: { backgroundColor: cor.tintHover, color: cor.text }, active: { backgroundColor: cor.tintPressed } }),
            focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento },
          },
          "BotaoComentar",
        )}
      >
        <Icone nome="message-square-plus" tamanho={14} cor={v.texto} />
        {!compacto && <Texto tipo="body" cor="herdar" fixo e={{ fontSize: 13, lineHeight: 16 }}>Comentar</Texto>}
        <Texto tipo="mono" cor={v.atalho} fixo e={{ fontSize: 11 }}>C</Texto>
      </Button>
    </Tooltip>
  );
}

function Mensagem({ icone, titulo, texto, tom }: { icone: "film" | "circle-alert"; titulo: string; texto?: string; tom: "neutro" | "perigo" }) {
  return (
    <Coluna e={{ alignItems: "center", gap: espaco[2], maxWidth: 360, padding: espaco[4] }} nome="Player.mensagem">
      <Icone nome={icone} tamanho={24} cor={tom === "perigo" ? "dangerStrong" : "textMuted"} />
      <Texto tipo="heading" cor={tom === "perigo" ? "dangerText" : "textMuted"} alinhar="center">{titulo}</Texto>
      {texto && <Texto tipo="body" cor="textMuted" alinhar="center" e={{ fontSize: 13, lineHeight: 18 }}>{texto}</Texto>}
    </Coluna>
  );
}

export function Player({
  estado,
  dados,
  fonte,
  src,
  refDaImagem,
  proporcao = 16 / 9,
  marcas = [],
  comentarios = [],
  achados = [],
  comentarioAbertoId,
  pontoNovo,
  modoComentar = false,
  semComentar = false,
  erro,
  mudo = false,
  thread,
  largura = "100%",
  semCartao = false,
  compacto = false,
  aoAlternar,
  aoAndar,
  aoBuscar,
  aoAlternarComentar,
  aoClicarNaImagem,
  aoAbrirComentario,
  aoAbrirAchado,
  aoAlternarSom,
  aoExpandir,
  aoFechar,
  testId = "player",
}: PlayerProps) {
  const [caixa, setCaixa] = useState({ w: 0, h: 0 });
  const limites = useLimites();
  const semArquivo = estado === "sem-render" || estado === "erro";
  const tocando = estado === "tocando";
  const aberto = comentarios.find((c) => c.id === comentarioAbertoId);
  const pino = aberto && aberto.x !== undefined ? { x: aberto.x, y: aberto.y, rotulo: String(aberto.numero) } : pontoNovo ? { ...pontoNovo, rotulo: "+" } : null;

  const aoTeclar = (e: { key?: string; preventDefault: () => void }) => {
    const k = (e.key ?? "").toLowerCase();
    if (k === " " || k === "space") aoAlternar?.();
    else if (k === "left") aoAndar?.(-1);
    else if (k === "right") aoAndar?.(1);
    else if (k === "c" && !semArquivo && !semComentar) aoAlternarComentar?.();
    else if (k === "escape" && modoComentar) aoAlternarComentar?.();
    else if (k === "escape" && (aberto || pontoNovo)) aoFechar?.();
    else return;
    e.preventDefault();
  };

  const aoClicarNoQuadro = (e: { x?: number; y?: number }) => {
    if (semArquivo) return;
    if (modoComentar) {
      const lim = limites.ler();
      const p = lim ? pontoNaImagem(e.x ?? -1, e.y ?? -1, lim) : null;
      if (p) aoClicarNaImagem?.(p);
    } else {
      aoAlternar?.();
    }
  };

  return (
    <Coluna e={{ width: largura, gap: espaco[2] }} nome="Player">
      <div
        testId={testId}
        tabIndex={0}
        onKeyDown={aoTeclar}
        style={estilo(
          {
            display: "flex",
            flexDirection: "column",
            gap: espaco[3],
            ...(semCartao ? {} : { padding: espaco[3], backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg }),
            focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento },
          },
          "Player",
        )}
      >
        <div
          testId="player-imagem"
          ref={limites.ref}
          onLayout={(e) => setCaixa({ w: e.width ?? 0, h: e.height ?? 0 })}
          onClick={aoClicarNoQuadro}
          style={estilo(
            {
              position: "relative",
              width: "100%",
              aspectRatio: proporcao,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: cor.fill1,
              borderRadius: raio.md,
              cursor: semArquivo ? "default" : modoComentar ? "crosshair" : "pointer",
            },
            "Player.imagem",
          )}
        >
          {estado === "sem-render" && <Mensagem icone="film" tom="neutro" titulo="Nenhum render ainda" texto="Quando o pi renderizar a prova, ela abre aqui." />}
          {estado === "erro" && <Mensagem icone="circle-alert" tom="perigo" titulo={erro?.titulo ?? "Não deu para ler o vídeo"} texto={erro?.detalhe} />}
          {!semArquivo && (
            <img
              ref={refDaImagem}
              src={src}
              alt="Quadro do vídeo"
              objectFit="fill"
              style={estilo({ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", borderRadius: raio.md }, "Player.quadro")}
            />
          )}
          {estado === "buscando" && (
            <>
              <div style={estilo({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: cor.ground, opacity: 0.45, borderRadius: raio.md }, "Player.veu")} />
              <div testId="player-carregando" style={estilo({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", alignItems: "center", justifyContent: "center" }, "Player.carregando")}>
                <Indicador tamanho={24} cor="text" />
              </div>
            </>
          )}
          {modoComentar && (
            <>
              <div style={estilo({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderWidth: 2, borderColor: cor.warnStrong, borderRadius: raio.md, pointerEvents: "none" }, "Player.moldura-comentar")} />
              <div
                testId="player-dica-comentar"
                style={estilo(
                  { position: "absolute", top: espaco[2], left: espaco[2], display: "flex", flexDirection: "row", alignItems: "center", gap: espaco[2], height: 28, paddingLeft: espaco[2], paddingRight: espaco[3], backgroundColor: cor.overlay, borderRadius: raio.md, pointerEvents: "none" },
                  "Player.dica",
                )}
              >
                <Icone nome="crosshair" tamanho={14} cor="warnStrong" />
                <Texto tipo="small" fixo>Clique na imagem para comentar • Esc cancela</Texto>
              </div>
            </>
          )}
          {pino && caixa.w > 0 && (
            <div
              testId="player-ponto"
              style={estilo(
                {
                  position: "absolute",
                  left: pino.x * caixa.w - DIAMETRO_DO_PONTO / 2,
                  top: pino.y * caixa.h - DIAMETRO_DO_PONTO / 2,
                  width: DIAMETRO_DO_PONTO,
                  height: DIAMETRO_DO_PONTO,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: DIAMETRO_DO_PONTO / 2,
                  backgroundColor: cor.warnStrong,
                  borderWidth: 2,
                  borderColor: cor.ground,
                  pointerEvents: "none",
                },
                "Player.ponto",
              )}
            >
              <Texto tipo="mono" cor="ground" fixo e={{ fontSize: 12, lineHeight: 14, fontWeight: 500 }}>{pino.rotulo}</Texto>
            </div>
          )}
        </div>

        <LinhaDoTempo
          dados={semArquivo ? null : dados}
          fonte={fonte}
          marcas={marcas}
          comentarios={semArquivo ? [] : comentarios}
          achados={semArquivo ? [] : achados}
          comentarioAbertoId={comentarioAbertoId}
          aoBuscar={aoBuscar}
          aoAbrirComentario={aoAbrirComentario}
          aoAbrirAchado={aoAbrirAchado}
        />

        <Linha e={{ alignItems: "center", justifyContent: "space-between" }} nome="Player.controles">
          <Linha e={{ alignItems: "center", gap: espaco[1] }}>
            <Botao familia="semBorda" tamanho="sm" somenteIcone icone={tocando ? "pause" : "play"} rotuloAcessivel={tocando ? "Pausar" : "Tocar"} dica={tocando ? "Pausar" : "Tocar"} atalho="Espaço" desabilitado={semArquivo} onClick={aoAlternar} testId="player-tocar" />
            <Botao familia="semBorda" tamanho="sm" somenteIcone icone="skip-back" rotuloAcessivel="Quadro anterior" dica="Quadro anterior" atalho="←" desabilitado={semArquivo} onClick={() => aoAndar?.(-1)} testId="player-quadro-anterior" />
            <Botao familia="semBorda" tamanho="sm" somenteIcone icone="skip-forward" rotuloAcessivel="Próximo quadro" dica="Próximo quadro" atalho="→" desabilitado={semArquivo} onClick={() => aoAndar?.(1)} testId="player-proximo-quadro" />
            <div style={estilo({ paddingLeft: espaco[2] }, "Player.leitura")} testId="player-leitura">
              <Leitura dados={semArquivo ? null : dados} fonte={fonte} />
            </div>
          </Linha>
          <Linha e={{ alignItems: "center", gap: espaco[1] }}>
            <BotaoComentar ativo={modoComentar} desabilitado={semArquivo || semComentar} aoClicar={aoAlternarComentar} compacto={compacto} />
            <Botao familia="semBorda" tamanho="sm" somenteIcone icone={mudo ? "volume-x" : "volume-2"} rotuloAcessivel={mudo ? "Ativar o som" : "Silenciar"} dica={mudo ? "Ativar o som" : "Silenciar"} desabilitado={semArquivo} onClick={aoAlternarSom} testId="player-som" />
            <Botao familia="semBorda" tamanho="sm" somenteIcone icone="maximize-2" rotuloAcessivel="Expandir" dica="Expandir" onClick={aoExpandir} testId="player-expandir" />
          </Linha>
        </Linha>
      </div>
      {thread}
    </Coluna>
  );
}
