// Preferências que mudam o jeito de desenhar: movimento reduzido e Broto ligado ou desligado.
// O GPUIX não expõe `prefers-reduced-motion`, então a leitura é nossa: a variável ESTUDIO_MOVIMENTO_REDUZIDO (1 ou 0)
// manda; sem ela, no GNOME vale a chave `enable-animations` do gsettings.
import { spawnSync } from "node:child_process";
import { createContext, useContext, type ReactNode } from "react";

export interface Configuracao {
  /** Tudo que anima vira corte seco: o Indicador e o Broto param, o Interruptor não desliza. */
  movimentoReduzido: boolean;
  /** Configurações, "Mostrar o Broto". Desligado, o avatar volta a ser o π no círculo verde. */
  mostrarBroto: boolean;
}

export function detectaMovimentoReduzido(
  env: Record<string, string | undefined> = process.env,
  lerGsettings: () => string | null = () => {
    try {
      const r = spawnSync("gsettings", ["get", "org.gnome.desktop.interface", "enable-animations"], { encoding: "utf8", timeout: 500 });
      return r.status === 0 ? r.stdout.trim() : null;
    } catch {
      return null;
    }
  },
): boolean {
  const manual = env.ESTUDIO_MOVIMENTO_REDUZIDO;
  if (manual === "1" || manual === "true") return true;
  if (manual === "0" || manual === "false") return false;
  return lerGsettings() === "false";
}

export const configuracaoPadrao: Configuracao = { movimentoReduzido: false, mostrarBroto: true };
const Contexto = createContext<Configuracao>(configuracaoPadrao);

export function ProvedorDeConfiguracao({ valor, children }: { valor: Configuracao; children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
export const useConfiguracao = () => useContext(Contexto);
