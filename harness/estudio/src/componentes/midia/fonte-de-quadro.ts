// De onde o player lê o quadro atual. Tocando, o quadro muda 30 vezes por segundo, e o player inteiro não pode
// redesenhar a cada um: só a linha do tempo e a leitura do tempo assinam a fonte (useQuadroAtual). Estático (a galeria,
// os testes) é `quadroFixo`.
import { useSyncExternalStore } from "react";

export interface FonteDeQuadro {
  ler: () => number;
  assinar: (aoMudar: () => void) => () => void;
}

export const quadroFixo = (quadro: number): FonteDeQuadro => ({ ler: () => quadro, assinar: () => () => {} });

/** Fonte mutável: o controlador do player escreve, o componente lê. */
export class RelogioDeQuadro implements FonteDeQuadro {
  private valor = 0;
  private ouvintes = new Set<() => void>();

  ler = (): number => this.valor;

  assinar = (aoMudar: () => void): (() => void) => {
    this.ouvintes.add(aoMudar);
    return () => this.ouvintes.delete(aoMudar);
  };

  definir(quadro: number): void {
    if (quadro === this.valor) return;
    this.valor = quadro;
    for (const o of this.ouvintes) o();
  }
}

export const useQuadroAtual = (fonte: FonteDeQuadro): number => useSyncExternalStore(fonte.assinar, fonte.ler);
