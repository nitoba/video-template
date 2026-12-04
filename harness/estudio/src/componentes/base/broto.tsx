// Broto, o mascote: o rosto do pi. Só mostra estados reais do agente, uma pose por estado, e nunca fala.
// A arte vem de docs/harness/amostras/mascote/: uma sequência de quadros PNG por pose em frames/<pose>/ (30 quadros
// por segundo, em laço) e, sem ela, o PNG estático broto-<pose>.png. O GPUIX não anima vetor nem Lottie: a animação
// é a troca do `src` da imagem a cada quadro, por um relógio. Com movimento reduzido fica o PNG estático.
// Desligado nas Configurações, o avatar volta a ser o π no círculo verde.
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cor } from "../../tema/tokens";
import { estilo } from "../../tema/estilo";
import { useConfiguracao } from "../../gpuix/configuracao";
import { useQuadro } from "../../gpuix/relogio";
import { Texto } from "./texto";

/** Os sete estados do pi, na ordem do quadro de referência. */
export const POSES_DO_BROTO = ["ocioso", "pensando", "trabalhando", "espera", "comemorando", "falhou", "dormindo"] as const;
export type PoseDoBroto = (typeof POSES_DO_BROTO)[number];
/** 22 no avatar da mensagem, 28 no status do cabeçalho e no cartão de parada, 32 maior, 96 nos estados vazios. */
export type TamanhoDoBroto = 22 | 28 | 32 | 96;

const FPS = 30;
const DIR = new URL("../../../../../docs/harness/amostras/mascote/", import.meta.url);

const cacheDeQuadros = new Map<PoseDoBroto, string[]>();

/** Os quadros PNG da pose, em ordem, ou lista vazia se a pasta não existe ou tem menos de dois. */
export function quadrosDaPose(pose: PoseDoBroto, dir: URL = DIR): string[] {
  const usaCache = dir === DIR;
  const guardado = usaCache ? cacheDeQuadros.get(pose) : undefined;
  if (guardado) return guardado;
  const pasta = new URL(`frames/${pose}/`, dir);
  let quadros: string[] = [];
  if (existsSync(pasta)) {
    const arquivos = readdirSync(pasta).filter((f) => f.endsWith(".png")).sort();
    if (arquivos.length >= 2) quadros = arquivos.map((f) => fileURLToPath(new URL(f, pasta)));
  }
  if (usaCache) cacheDeQuadros.set(pose, quadros);
  return quadros;
}

export const pngEstatico = (pose: PoseDoBroto, dir: URL = DIR) => fileURLToPath(new URL(`broto-${pose}.png`, dir));

export interface BrotoProps {
  pose: PoseDoBroto;
  tamanho?: TamanhoDoBroto;
  /** `false` fixa o PNG estático (a galeria e os testes). Movimento reduzido também fixa. */
  animar?: boolean;
}

/** O π no círculo verde: o avatar com o Broto desligado. */
export function PiNoCirculo({ tamanho = 22 }: { tamanho?: number }) {
  return (
    <div
      testId="pi-no-circulo"
      style={estilo(
        {
          width: tamanho,
          height: tamanho,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: tamanho / 2,
          backgroundColor: cor.accentSubtle,
          borderWidth: 1,
          borderColor: cor.accentBorder,
        },
        "PiNoCirculo",
      )}
    >
      <Texto tipo="title" cor="accentText" fixo e={{ fontSize: Math.round(tamanho * 0.55), lineHeight: Math.round(tamanho * 0.7) }}>π</Texto>
    </div>
  );
}

export function Broto({ pose, tamanho = 28, animar = true }: BrotoProps) {
  const { movimentoReduzido, mostrarBroto } = useConfiguracao();
  const quadros = quadrosDaPose(pose);
  const anima = animar && !movimentoReduzido && mostrarBroto && quadros.length > 0;
  const quadro = useQuadro(FPS, anima);
  if (!mostrarBroto) return <PiNoCirculo tamanho={tamanho} />;
  const src = anima ? (quadros[quadro % quadros.length] as string) : pngEstatico(pose);
  return (
    <img
      src={src}
      alt={`Broto, ${pose}`}
      testId={`broto-${pose}`}
      objectFit="contain"
      style={estilo({ width: tamanho, height: tamanho, flexShrink: 0 }, `Broto(${pose})`)}
    />
  );
}
