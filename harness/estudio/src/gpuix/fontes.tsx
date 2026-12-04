// Fontes: um TTF estático por peso (o GPUIX ignora o eixo de peso das variáveis). Licenças OFL em src/fontes/.
import { readFileSync } from "node:fs";
import { useEffect } from "react";
import { useGpuixRequired } from "@gpuix/react";

const DIR = new URL("../fontes/", import.meta.url);

/** Arquivo, família e peso de cada TTF que o Estúdio registra. */
export const ARQUIVOS_DE_FONTE = [
  { arquivo: "Saira-400.ttf", familia: "Saira", peso: 400 },
  { arquivo: "Saira-500.ttf", familia: "Saira", peso: 500 },
  { arquivo: "Saira-600.ttf", familia: "Saira", peso: 600 },
  { arquivo: "Saira-700.ttf", familia: "Saira", peso: 700 },
  { arquivo: "Rubik-400.ttf", familia: "Rubik", peso: 400 },
  { arquivo: "Rubik-500.ttf", familia: "Rubik", peso: 500 },
  { arquivo: "Rubik-600.ttf", familia: "Rubik", peso: 600 },
  { arquivo: "JetBrainsMono-400.ttf", familia: "JetBrains Mono", peso: 400 },
  { arquivo: "JetBrainsMono-500.ttf", familia: "JetBrains Mono", peso: 500 },
] as const;

export const caminhoDaFonte = (arquivo: string) => new URL(arquivo, DIR);

/** Registra as fontes na janela. O texto que já pediu a família repinta sozinho quando ela chega. */
export function Fontes() {
  const renderer = useGpuixRequired();
  useEffect(() => {
    for (const f of ARQUIVOS_DE_FONTE) {
      try {
        renderer.registerFont?.(readFileSync(caminhoDaFonte(f.arquivo)));
      } catch (e) {
        console.error(`Estúdio: a fonte ${f.arquivo} não carregou:`, e instanceof Error ? e.message : e);
      }
    }
  }, [renderer]);
  return null;
}
