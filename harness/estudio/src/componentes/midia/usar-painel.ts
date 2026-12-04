// A ponte do ControladorDoPainel para o React: liga os quadros JPEG ao <img> por `setImage` e fecha o navegador
// (Browser.close, com o perfil guardado) ao desmontar.
import { useEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from "react";
import type { ImgInstance } from "@gpuix/react";
import { ControladorDoPainel, type InstantaneoDoPainel, type OpcoesDoPainel } from "./controlador-do-painel";
import { registrarPainel } from "./registro-do-painel";

export interface PainelDeNavegador {
  controlador: ControladorDoPainel;
  instantaneo: InstantaneoDoPainel;
  refDaImagem: RefObject<ImgInstance | null>;
}

/** `abrirAoMontar` falso deixa o painel em "nunca aberto" até alguém chamar `controlador.abrir()`. */
export function usePainelDeNavegador(opcoes: Omit<OpcoesDoPainel, "pintar"> & { abrirAoMontar?: boolean }): PainelDeNavegador {
  const refDaImagem = useRef<ImgInstance | null>(null);
  const { url, perfil, chrome, pastaDeCapturas, respiroDaCapturaMs, abrirAoMontar = false } = opcoes;
  const controlador = useMemo(
    () => new ControladorDoPainel({ url, perfil, chrome, pastaDeCapturas, respiroDaCapturaMs, pintar: (jpeg) => refDaImagem.current?.setImage(jpeg) }),
    [url, perfil, chrome, pastaDeCapturas, respiroDaCapturaMs],
  );
  useEffect(() => registrarPainel(controlador), [controlador]); // a ponte expõe este navegador ao pi (tela_capturar)
  useEffect(() => {
    if (abrirAoMontar) void controlador.abrir();
    return () => void controlador.fechar();
  }, [controlador, abrirAoMontar]);
  const instantaneo = useSyncExternalStore(controlador.assinar, controlador.ler);
  return { controlador, instantaneo, refDaImagem };
}
