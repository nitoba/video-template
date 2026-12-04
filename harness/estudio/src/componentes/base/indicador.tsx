// Indicador de progresso em arco. O GPUIX não tem rotação nem keyframes, então o arco não gira: a cada quadro
// o caminho do SVG é regenerado com o ângulo novo. O ângulo é quantizado em 24 passos para o GPUIX reaproveitar a
// rasterização (são só 24 textos de SVG diferentes por cor).
import { cor as cores, type NomeCor } from "../../tema/tokens";
import { estilo } from "../../tema/estilo";
import { useConfiguracao } from "../../gpuix/configuracao";
import { useQuadro } from "../../gpuix/relogio";

const PASSOS = 24;
const FPS = 24;
/** Voltas por segundo do arco indeterminado. */
const VOLTAS_POR_SEGUNDO = 1.1;
/** Quanto do círculo o arco indeterminado cobre. */
const VARREDURA = 270;

const ponto = (graus: number, raio: number, centro: number) => {
  const r = ((graus - 90) * Math.PI) / 180;
  return `${+(centro + raio * Math.cos(r)).toFixed(2)} ${+(centro + raio * Math.sin(r)).toFixed(2)}`;
};

/** Caminho SVG de um arco de círculo. 0 graus é o topo; cresce no sentido horário. */
export function caminhoDoArco(inicio: number, varredura: number, raio = 9, centro = 12): string {
  const v = Math.max(0.1, Math.min(359.9, varredura));
  return `M ${ponto(inicio, raio, centro)} A ${raio} ${raio} 0 ${v > 180 ? 1 : 0} 1 ${ponto(inicio + v, raio, centro)}`;
}

export function svgDoArco(inicio: number, varredura: number, traco: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="${traco}" stroke-linecap="round"><path d="${caminhoDoArco(inicio, varredura)}"/></svg>`;
}

/** Ângulo de partida do arco indeterminado no quadro `quadro`, em graus, quantizado em passos de 15. */
export function anguloDoQuadro(quadro: number): number {
  const passoPorQuadro = (PASSOS * VOLTAS_POR_SEGUNDO) / FPS;
  return (Math.floor(quadro * passoPorQuadro) % PASSOS) * (360 / PASSOS);
}

export interface IndicadorProps {
  tamanho?: number;
  cor?: NomeCor;
  /** De 0 a 1: arco fixo, proporcional. Sem isso, o arco gira (indeterminado). */
  progresso?: number;
  traco?: number;
}

export function Indicador({ tamanho = 16, cor = "text", progresso, traco = 2 }: IndicadorProps) {
  const { movimentoReduzido } = useConfiguracao();
  const gira = progresso === undefined && !movimentoReduzido;
  const quadro = useQuadro(FPS, gira);
  const determinado = progresso !== undefined;
  const inicio = determinado ? 0 : anguloDoQuadro(quadro);
  const varredura = determinado ? Math.max(0, Math.min(1, progresso)) * 360 : VARREDURA;
  const arco = (
    <svg
      source={svgDoArco(inicio, varredura, traco)}
      aria-label={determinado ? `Progresso ${Math.round(progresso * 100)}%` : "Carregando"}
      testId="indicador"
      style={estilo({ width: tamanho, height: tamanho, color: cores[cor], flexShrink: 0, ...(determinado && { position: "absolute", top: 0, left: 0 }) }, "Indicador")}
    />
  );
  if (!determinado) return arco;
  // Medido: uma trilha apagada mostra onde o arco termina.
  return (
    <div style={estilo({ position: "relative", width: tamanho, height: tamanho, flexShrink: 0 }, "Indicador.medido")}>
      <svg source={svgDoArco(0, 359.9, traco)} style={estilo({ width: tamanho, height: tamanho, color: cores.borderHover, position: "absolute", top: 0, left: 0 }, "Indicador.trilha")} />
      {arco}
    </div>
  );
}
