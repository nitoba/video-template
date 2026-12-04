// Os limites de um elemento na janela, lidos NO MOMENTO do clique. O `onLayout` do GPUIX só avisa quando o tamanho
// muda: mover sem redimensionar (a galeria rolando, um selo que aparece e empurra a página para baixo) não avisa, e
// o ponto do clique saía errado (medido: clicar no centro do painel caiu em y=542 de 900). O renderer sabe onde o
// elemento foi pintado por último.
import { useCallback, useRef } from "react";
import { useGpuix } from "@gpuix/react";
import type { PublicInstance } from "@gpuix/react";

export interface Limites {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function useLimites() {
  const { renderer } = useGpuix();
  const ref = useRef<PublicInstance | null>(null);
  const ler = useCallback((): Limites | null => {
    const id = ref.current?.id;
    if (id === undefined) return null;
    const b = renderer?.getElementBounds?.(id);
    return b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null;
  }, [renderer]);
  return { ref, ler };
}
