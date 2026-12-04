// Tempo e quadro do player: formatos do desenho (docs/harness/referencias/player.png) e a conta de posição na linha
// do tempo. Funções puras, sem GPUIX, testadas em tempo.test.ts.

/** "00:04,20": minutos, segundos e centésimos, com vírgula. Sem tempo (sem render) mostra o molde `--:--,--`. */
export function formatarTempo(segundos: number | null): string {
  if (segundos === null || !Number.isFinite(segundos)) return "--:--,--";
  const centesimos = Math.max(0, Math.round(segundos * 100));
  const m = Math.floor(centesimos / 6000);
  const s = Math.floor((centesimos % 6000) / 100);
  const c = centesimos % 100;
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${dois(m)}:${dois(s)},${dois(c)}`;
}

/** "q126": o número do quadro, como no desenho. */
export const formatarQuadro = (quadro: number): string => `q${quadro}`;

/** Tempo, em segundos, em que o quadro `quadro` começa. */
export const tempoDoQuadro = (quadro: number, fps: number): number => quadro / fps;

/** O quadro que está na tela no instante `segundos`, preso a [0, quadros - 1]. */
export function quadroDoTempo(segundos: number, fps: number, quadros: number): number {
  return Math.min(Math.max(0, Math.floor(segundos * fps + 1e-6)), Math.max(0, quadros - 1));
}

/** Posição (0 a 1) de um quadro ao longo da linha do tempo. O fim da linha é o quadro `quadros`, não o último. */
export const fracaoDoQuadro = (quadro: number, quadros: number): number => (quadros <= 0 ? 0 : Math.min(1, Math.max(0, quadro / quadros)));

/** O quadro sob um ponto da linha do tempo: `x` e `inicio` em px da janela, `largura` em px. */
export function quadroDoPonto(x: number, inicio: number, largura: number, quadros: number): number {
  if (largura <= 0 || quadros <= 0) return 0;
  const f = Math.min(1, Math.max(0, (x - inicio) / largura));
  return Math.min(quadros - 1, Math.floor(f * quadros));
}

/** Soma `passo` quadros a um quadro, preso ao vídeo. */
export const andarNosQuadros = (quadro: number, passo: number, quadros: number): number => Math.min(Math.max(0, quadro + passo), Math.max(0, quadros - 1));

/** Ponto de um clique dentro da imagem, em 0 a 1 de cada eixo (o comentário preso guarda isto). */
export function pontoNaImagem(x: number, y: number, caixa: { x: number; y: number; w: number; h: number }): { x: number; y: number } | null {
  if (caixa.w <= 0 || caixa.h <= 0) return null;
  const px = (x - caixa.x) / caixa.w;
  const py = (y - caixa.y) / caixa.h;
  if (px < 0 || px > 1 || py < 0 || py > 1) return null;
  return { x: px, y: py };
}
