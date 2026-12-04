// O Player ligado ao arquivo: decodifica o MP4 (ffmpeg), toca com o áudio (ffplay), busca por quadro exato e guarda o
// estado do modo comentar. Comentários são do feed: este componente avisa (`aoComentar`, `aoResolver`, `aoResponder`)
// e quem o usa guarda.
import { useEffect, useState } from "react";
import { ThreadDeComentario } from "./thread";
import { Player } from "./player";
import type { ControladorDoPlayer } from "./controlador-do-player";
import { usePlayerDeArquivo } from "./usar-player";
import { marcaNoQuadro, rotuloDoAlvo, type AchadoDoVideo, type ComentarioDoVideo, type MarcaDoVideo } from "./tipos";

export interface NovoComentario {
  quadro: number;
  x: number;
  y: number;
  texto: string;
}

export interface PlayerDeArquivoProps {
  caminho: string;
  marcas?: MarcaDoVideo[];
  comentarios?: ComentarioDoVideo[];
  achados?: AchadoDoVideo[];
  /** Toca o som pelo ffplay. Padrão: sim. */
  audio?: boolean;
  /** 0 a 100, o `-volume` do ffplay. */
  volume?: number;
  larguraDoQuadro?: number;
  /** Guarda o MD5 do quadro de cada seek (a verificação em janela). */
  medirBusca?: boolean;
  /** Entrega o controlador ao dono (a verificação lê as medidas dele). */
  aoCriarControlador?: (c: ControladorDoPlayer) => void;
  largura?: number | `${number}%`;
  semCartao?: boolean;
  compacto?: boolean;
  /** Só leitura: sem onde guardar um comentário, o botão Comentar fica desligado. */
  semComentar?: boolean;
  aoComentar?: (c: NovoComentario) => void;
  aoResponder?: (id: string, texto: string) => void;
  aoResolver?: (id: string) => void;
  aoReabrir?: (id: string) => void;
  aoExpandir?: () => void;
  testId?: string;
}

export function PlayerDeArquivo({ caminho, marcas = [], comentarios = [], achados = [], audio, volume, larguraDoQuadro, medirBusca, aoCriarControlador, largura, semCartao, compacto, semComentar, aoComentar, aoResponder, aoResolver, aoReabrir, aoExpandir, testId }: PlayerDeArquivoProps) {
  const { controlador, instantaneo, refDaImagem } = usePlayerDeArquivo(caminho, { audio, volume, larguraDoQuadro, medirBusca });
  useEffect(() => {
    aoCriarControlador?.(controlador);
  }, [controlador, aoCriarControlador]);
  const [modoComentar, setModoComentar] = useState(false);
  const [abertoId, setAbertoId] = useState<string | undefined>();
  const [novo, setNovo] = useState<{ x: number; y: number; quadro: number } | null>(null);
  const info = instantaneo.info;
  const dados = info ? { fps: info.fps, quadros: info.quadros } : null;
  const fps = info?.fps ?? 30;

  const aberto = comentarios.find((c) => c.id === abertoId);
  const fechar = () => {
    setAbertoId(undefined);
    setNovo(null);
  };

  let thread = null;
  if (aberto) {
    thread = (
      <ThreadDeComentario
        alvo={rotuloDoAlvo(aberto.alvo, aberto.quadro, marcaNoQuadro(marcas, aberto.quadro, fps))}
        mensagens={aberto.mensagens}
        resolvido={aberto.resolvido}
        onEnviar={(t) => aoResponder?.(aberto.id, t)}
        onResolver={() => aoResolver?.(aberto.id)}
        onReabrir={() => aoReabrir?.(aberto.id)}
      />
    );
  } else if (novo) {
    thread = (
      <ThreadDeComentario
        alvo={rotuloDoAlvo(undefined, novo.quadro, marcaNoQuadro(marcas, novo.quadro, fps))}
        mensagens={[]}
        onEnviar={(texto) => {
          aoComentar?.({ ...novo, texto });
          setNovo(null);
        }}
      />
    );
  }

  return (
    <Player
      testId={testId}
      largura={largura}
      semCartao={semCartao}
      compacto={compacto}
      estado={instantaneo.estado}
      dados={dados}
      fonte={controlador.quadro}
      refDaImagem={refDaImagem}
      proporcao={info ? info.largura / info.altura : 16 / 9}
      marcas={marcas}
      comentarios={comentarios}
      achados={achados}
      comentarioAbertoId={abertoId}
      pontoNovo={novo}
      modoComentar={modoComentar}
      semComentar={semComentar}
      erro={instantaneo.erro}
      mudo={instantaneo.mudo}
      thread={thread}
      // O ponto e a thread pertencem a um quadro: mexer no tempo fecha os dois.
      aoAlternar={() => {
        fechar();
        void controlador.alternar();
      }}
      aoAndar={(n) => {
        fechar();
        void controlador.andar(n);
      }}
      aoBuscar={(q) => {
        fechar();
        void controlador.buscar(q);
      }}
      aoAlternarComentar={() => {
        fechar();
        setModoComentar((m) => !m);
      }}
      aoClicarNaImagem={(p) => {
        controlador.pausar();
        setAbertoId(undefined);
        setNovo({ ...p, quadro: controlador.quadro.ler() });
        setModoComentar(false);
      }}
      aoAbrirComentario={(id) => {
        const c = comentarios.find((x) => x.id === id);
        if (!c) return;
        if (abertoId === id) return fechar();
        setNovo(null);
        setAbertoId(id);
        void controlador.buscar(c.quadro);
      }}
      aoAbrirAchado={(id) => {
        const a = achados.find((x) => x.id === id);
        if (a) void controlador.buscar(a.quadro);
      }}
      aoAlternarSom={() => void controlador.mudarSom({ mudo: !instantaneo.mudo })}
      aoExpandir={aoExpandir}
      aoFechar={fechar}
    />
  );
}
