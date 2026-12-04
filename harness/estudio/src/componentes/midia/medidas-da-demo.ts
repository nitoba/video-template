// Com ESTUDIO_MEDIDAS=<arquivo>, a demonstração grava ali, a cada 250 ms, o que o player e o painel estão fazendo:
// quadros pintados, descartados, atraso, deslocamento do áudio, o MD5 do último seek, os cliques que chegaram à
// página, as escritas que chegaram ao servidor. É o que `verificar-janela.ts` lê para provar a janela de verdade.
import { writeFileSync } from "node:fs";
import type { ControladorDoPainel } from "./controlador-do-painel";
import type { ControladorDoPlayer } from "./controlador-do-player";
import type { SiteDeTeste } from "./site-de-teste";

export const fontesDeMedida: { player: ControladorDoPlayer | null; painel: ControladorDoPainel | null; site: SiteDeTeste | null } = { player: null, painel: null, site: null };

const PAGINA = `(() => { const c = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  return Object.assign(window.__estado(), { alvos: { salvar: c('#salvar'), campo: c('#campo'), area: c('#area') } }); })()`;

let ligado = false;

export function gravarMedidasSePedido(arquivo = process.env.ESTUDIO_MEDIDAS): void {
  if (!arquivo || ligado) return;
  ligado = true;
  let pagina: unknown = null;
  let emVoo = false;
  setInterval(() => {
    const { player, painel, site } = fontesDeMedida;
    const nav = painel?.navegador;
    if (nav && !emVoo) {
      emVoo = true;
      nav.avaliar(PAGINA).then((p) => (pagina = p), () => (pagina = null)).finally(() => (emVoo = false));
    }
    const est = player?.estatistica;
    const snap = {
      t: Date.now(),
      player: player && {
        estado: player.ler().estado,
        quadro: player.quadro.ler(),
        comAudio: player.ler().comAudio,
        pintados: player.medidas.quadrosPintados,
        exibidosNaReproducao: est?.exibidos ?? 0,
        descartados: est?.descartados ?? 0,
        atrasados: est?.atrasados ?? 0,
        atrasoMaxMs: est && est.atrasoMs.length ? Math.max(...est.atrasoMs) : 0,
        ultimoSeekMs: player.medidas.ultimoSeekMs,
        offsetDoAudioMs: player.medidas.ultimoOffsetDoAudioMs,
        md5DoUltimoSeek: player.medidas.md5DoUltimoSeek,
        quadroDoUltimoSeek: player.medidas.quadroDoUltimoSeek,
      },
      painel: painel && { ...painel.ler(), capturas: painel.ler().capturas.length, pagina },
      servidor: site?.contagem,
    };
    try {
      writeFileSync(arquivo, JSON.stringify(snap));
    } catch {}
  }, 250);
}
