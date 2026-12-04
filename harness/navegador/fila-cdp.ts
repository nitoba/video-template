// Fila serial de chamadas CDP. O Bun.WebView aceita UM `cdp()` em voo por view e lança `ERR_INVALID_STATE` na hora
// se chega o segundo (medido: 6 de 6; com a fila, 50 chamadas disparadas juntas, 0 falhas). O `Page.screencastFrameAck`
// usa o mesmo espaço, então tudo que fala CDP com a view passa por aqui.

export type ChamadaCdp = (metodo: string, params?: Record<string, unknown>) => Promise<unknown>;

export interface FilaCdp {
  <T = unknown>(metodo: string, params?: Record<string, unknown>): Promise<T>;
  /** Quantas chamadas esperam ou estão em voo. */
  pendentes: () => number;
}

/** Uma chamada que falha não trava a fila: a seguinte roda do mesmo jeito. */
export function criarFilaCdp(chamar: ChamadaCdp): FilaCdp {
  let cauda: Promise<unknown> = Promise.resolve();
  let pendentes = 0;
  const fila = (<T>(metodo: string, params?: Record<string, unknown>): Promise<T> => {
    pendentes++;
    const r = cauda.then(() => chamar(metodo, params)) as Promise<T>;
    cauda = r.then(
      () => void pendentes--,
      () => void pendentes--,
    );
    return r;
  }) as FilaCdp;
  fila.pendentes = () => pendentes;
  return fila;
}
