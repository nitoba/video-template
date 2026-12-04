// Relógio de quadros para o que o GPUIX não anima sozinho (ele não tem rotação nem keyframes).
// O Indicador e o Broto regeneram a imagem a cada quadro por aqui.
import { useEffect, useState } from "react";

/** Número do quadro, crescendo `fps` vezes por segundo enquanto `ativo`. Parado, fica em 0. */
export function useQuadro(fps: number, ativo: boolean): number {
  const [quadro, setQuadro] = useState(0);
  useEffect(() => {
    if (!ativo) {
      setQuadro(0);
      return;
    }
    const id = setInterval(() => setQuadro((q) => q + 1), 1000 / fps);
    return () => clearInterval(id);
  }, [fps, ativo]);
  return quadro;
}
