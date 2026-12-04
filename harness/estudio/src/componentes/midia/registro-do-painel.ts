// O painel do produto que está de pé agora. A ponte do Estúdio expõe o navegador dele ao pi (ponte/servidor-do-navegador.ts):
// quem monta o painel (usar-painel.ts) se registra aqui, e a ponte consulta na hora de cada pedido.
import type { ControladorDoPainel } from "./controlador-do-painel";

let atual: ControladorDoPainel | null = null;

/** Registra o controlador e devolve quem o desfaz (o `useEffect` o usa como limpeza). */
export function registrarPainel(c: ControladorDoPainel): () => void {
  atual = c;
  return () => {
    if (atual === c) atual = null;
  };
}

export const painelRegistrado = (): ControladorDoPainel | null => atual;
