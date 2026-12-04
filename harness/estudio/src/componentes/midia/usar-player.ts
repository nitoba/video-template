// A ponte do ControladorDoPlayer para o React: abre o arquivo, liga os quadros ao <img> por `setImagePixels` e fecha
// o ffmpeg e o ffplay ao desmontar.
import { useEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from "react";
import type { ImgInstance } from "@gpuix/react";
import { ControladorDoPlayer, type Instantaneo, type OpcoesDoControlador } from "./controlador-do-player";

export interface PlayerDeArquivo {
  controlador: ControladorDoPlayer;
  instantaneo: Instantaneo;
  refDaImagem: RefObject<ImgInstance | null>;
}

export function usePlayerDeArquivo(caminho: string, opcoes: Omit<OpcoesDoControlador, "caminho" | "pintar"> = {}): PlayerDeArquivo {
  const refDaImagem = useRef<ImgInstance | null>(null);
  const { audio, volume, larguraDoQuadro, veuAposMs, medirBusca } = opcoes;
  const controlador = useMemo(
    () =>
      new ControladorDoPlayer({
        caminho,
        audio,
        volume,
        larguraDoQuadro,
        veuAposMs,
        medirBusca,
        pintar: (pixels, largura, altura) => refDaImagem.current?.setImagePixels(largura, altura, pixels, { format: "bgra" }),
      }),
    [caminho, audio, volume, larguraDoQuadro, veuAposMs, medirBusca],
  );
  useEffect(() => {
    void controlador.abrir();
    return () => controlador.fechar();
  }, [controlador]);
  const instantaneo = useSyncExternalStore(controlador.assinar, controlador.ler);
  return { controlador, instantaneo, refDaImagem };
}
