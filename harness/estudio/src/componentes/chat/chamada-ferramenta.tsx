// Chamada de ferramenta no chat (docs/harness/referencias/ferramenta.png). Uma linha recolhida por chamada: chevron,
// ícone, nome em mono, resumo dos argumentos e o estado à direita. Clicar abre entrada, progresso e saída. As chamadas
// de uma resposta se agrupam numa linha do tempo recolhível (`GrupoDeFerramentas`) com a contagem e a duração.
// Cores de estado: rodando é azul (o agente trabalhando), concluída é verde, vetada é âmbar (uma regra barrou, com
// motivo), falhou é vermelho (a ferramenta quebrou).
import { useState, type ReactNode } from "react";
import { Button } from "@gpuix/react/button";
import { cor, espaco, raio, type NomeCor } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo } from "../../tema/estilo";
import type { DadosDaFerramenta, StatusDeFerramenta } from "../../dados/chat";
import { Caixa, Coluna, Icone, Indicador, Linha, Texto } from "../base";

export type EstadoForcadoDaLinha = "hover" | "pressionado" | "foco";

export interface BlocoDeProgresso {
  linhas: readonly string[];
  /** De 0 a 1. */
  percentual: number;
}

export interface VetoDaChamada {
  /** Por que a regra barrou, em frase. */
  motivo: string;
  /** Quem barrou: `extensao_pi`, `portao`... */
  camada: string;
  /** O número do veto no histórico. */
  veto: number;
}

export interface ChamadaDeFerramentaProps {
  ferramenta: DadosDaFerramenta;
  /** Controlada: `aberta` e `onAlternar`. Sem `aberta`, o componente guarda o estado e começa em `abertaInicial`. */
  aberta?: boolean;
  abertaInicial?: boolean;
  onAlternar?: (aberta: boolean) => void;
  /** Desenha um estado da linha sem mouse nem teclado (galeria e testes). */
  forcar?: EstadoForcadoDaLinha;
  /** O que foi passado à ferramenta, em uma linha de mono. */
  entrada?: string;
  /** O que ela devolveu, uma linha por item. */
  saida?: readonly string[];
  progresso?: BlocoDeProgresso;
  veto?: VetoDaChamada;
  /** Link para o item do feed que a chamada publicou ("Ver conferência 33 no feed"). */
  linkDoFeed?: { rotulo: string; onAbrir?: () => void };
  testId?: string;
}

const ALTURA_DA_LINHA = 34;

interface VisualDoStatus {
  icone: string | null;
  corDoIcone: NomeCor;
  corDoTexto: NomeCor;
}
const VISUAL_DO_STATUS: Record<StatusDeFerramenta, VisualDoStatus> = {
  rodando: { icone: null, corDoIcone: "infoStrong", corDoTexto: "infoText" },
  concluida: { icone: "check", corDoIcone: "successStrong", corDoTexto: "successText" },
  vetada: { icone: "shield-alert", corDoIcone: "warnStrong", corDoTexto: "warnText" },
  falhou: { icone: "circle-x", corDoIcone: "dangerStrong", corDoTexto: "dangerText" },
};
const TEXTO_DO_STATUS: Record<StatusDeFerramenta, string | null> = { rodando: null, concluida: null, vetada: "barrada", falhou: "falhou" };

/** O estado à direita da linha: ícone e a duração (rodando, concluída) ou a palavra (vetada, falhou). */
export function EstadoDaChamada({ status, duracao }: { status: StatusDeFerramenta; duracao?: string }) {
  const v = VISUAL_DO_STATUS[status];
  const texto = TEXTO_DO_STATUS[status] ?? duracao ?? "";
  return (
    <Linha e={{ alignItems: "center", gap: 6, flexShrink: 0 }} nome={`EstadoDaChamada(${status})`} testId={`estado-${status}`}>
      {v.icone === null ? <Indicador tamanho={14} cor={v.corDoIcone} traco={2} /> : <Icone nome={v.icone} tamanho={14} cor={v.corDoIcone} />}
      <Texto tipo="mono" cor={v.corDoTexto} fixo>{texto}</Texto>
    </Linha>
  );
}

const anel = { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: -anelDeFoco.largura } as const;

/** O estilo de uma linha (chamada ou cabeçalho de grupo) em cada estado forçado. Nativo (hover, active, foco) quando não há `forcar`. */
function estiloDaLinha(forcar: EstadoForcadoDaLinha | undefined) {
  const base = {
    display: "flex" as const,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: espaco[2],
    height: ALTURA_DA_LINHA,
    paddingLeft: 10,
    paddingRight: 11,
    borderRadius: raio.lg,
    cursor: "pointer" as const,
  };
  if (forcar === "hover") return { ...base, backgroundColor: cor.tintHover };
  if (forcar === "pressionado") return { ...base, backgroundColor: cor.tintPressed };
  if (forcar === "foco") return { ...base, ...anel };
  return { ...base, hover: { backgroundColor: cor.tintHover }, active: { backgroundColor: cor.tintPressed }, focusVisible: anel };
}

function useAberta(aberta: boolean | undefined, inicial: boolean | undefined, onAlternar?: (a: boolean) => void) {
  const [interna, setInterna] = useState(inicial ?? false);
  const atual = aberta ?? interna;
  return {
    aberta: atual,
    alternar: () => {
      if (aberta === undefined) setInterna(!atual);
      onAlternar?.(!atual);
    },
  };
}

function Chevron({ aberta }: { aberta: boolean }) {
  return <Icone nome={aberta ? "chevron-down" : "chevron-right"} tamanho={14} cor="textPlaceholder" />;
}

// ---------------------------------------------------------------------------------------------------------------

/** Um rótulo ("Entrada", "Saída", "Progresso") e o bloco embaixo. */
function Secao({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <Coluna e={{ gap: 3 }} nome={`Secao(${rotulo})`}>
      <Texto tipo="small" cor="textMuted" fixo e={{ fontWeight: 500 }}>{rotulo}</Texto>
      {children}
    </Coluna>
  );
}

const bloco = {
  display: "flex" as const,
  flexDirection: "column" as const,
  paddingTop: 7,
  paddingBottom: 7,
  paddingLeft: 10,
  paddingRight: 10,
  backgroundColor: cor.surface,
  borderWidth: 1,
  borderColor: cor.divider,
  borderStyle: "solid" as const,
  borderRadius: raio.md,
};

function BlocoDeLinhas({ linhas }: { linhas: readonly string[] }) {
  return (
    <div style={estilo(bloco, "ChamadaDeFerramenta.bloco")}>
      {linhas.map((l, i) => (
        <Texto key={i} tipo="mono" e={{ lineHeight: 20 }}>{l}</Texto>
      ))}
    </div>
  );
}

function BarraDeProgresso({ percentual }: { percentual: number }) {
  return (
    <Caixa e={{ height: 4, borderRadius: 2, backgroundColor: cor.fill2 }} nome="ChamadaDeFerramenta.trilha" testId="progresso">
      <Caixa e={{ height: 4, borderRadius: 2, width: `${Math.round(Math.max(0, Math.min(1, percentual)) * 100)}%`, backgroundColor: cor.infoStrong }} nome="ChamadaDeFerramenta.barra" />
    </Caixa>
  );
}

function LinkDoFeed({ rotulo, onAbrir }: { rotulo: string; onAbrir?: () => void }) {
  return (
    <Linha e={{ paddingLeft: 2 }}>
      <Button
        onClick={onAbrir}
        testId="link-do-feed"
        style={estilo(
          { display: "flex", flexDirection: "row", alignItems: "center", gap: 6, height: 16, color: cor.accentText, cursor: "pointer", hover: { color: cor.focus } },
          "ChamadaDeFerramenta.link",
        )}
      >
        <Icone nome="arrow-up-right" tamanho={12} cor="accentText" />
        <Texto tipo="small" cor="herdar" fixo e={{ fontSize: 13 }}>{rotulo}</Texto>
      </Button>
    </Linha>
  );
}

function Corpo({ p }: { p: ChamadaDeFerramentaProps }) {
  const { entrada, saida, progresso, veto, linkDoFeed } = p;
  return (
    <Coluna e={{ gap: espaco[2], paddingTop: 10, paddingBottom: espaco[3], paddingLeft: 40, paddingRight: espaco[3] }} nome="ChamadaDeFerramenta.corpo">
      {entrada !== undefined && (
        <Secao rotulo="Entrada">
          <div style={estilo({ ...bloco, flexDirection: "row", gap: espaco[3] }, "ChamadaDeFerramenta.entrada")}>
            <Texto tipo="mono" cor="textMuted" e={{ lineHeight: 20 }}>{"{ }"}</Texto>
            <Texto tipo="mono" e={{ lineHeight: 20, flexGrow: 1, minWidth: 0 }}>{entrada}</Texto>
          </div>
        </Secao>
      )}
      {progresso && (
        <Secao rotulo="Progresso">
          <BlocoDeLinhas linhas={progresso.linhas} />
          <Caixa e={{ paddingTop: 6 }}>
            <BarraDeProgresso percentual={progresso.percentual} />
          </Caixa>
        </Secao>
      )}
      {saida && (
        <Secao rotulo="Saída">
          <BlocoDeLinhas linhas={saida} />
        </Secao>
      )}
      {veto && (
        <>
          <Caixa e={{ paddingTop: 10, paddingBottom: 10, paddingLeft: espaco[3], paddingRight: espaco[3], backgroundColor: cor.warnBg, borderRadius: raio.md }} nome="ChamadaDeFerramenta.motivo" testId="veto-motivo">
            <Texto tipo="body" cor="warnText" e={{ fontSize: 13, lineHeight: 20 }}>{veto.motivo}</Texto>
          </Caixa>
          <Texto tipo="mono" cor="textPlaceholder" e={{ paddingLeft: 2 }}>{`camada: ${veto.camada} · registrado como veto ${veto.veto}`}</Texto>
        </>
      )}
      {linkDoFeed && <LinkDoFeed rotulo={linkDoFeed.rotulo} onAbrir={linkDoFeed.onAbrir} />}
    </Coluna>
  );
}

export function ChamadaDeFerramenta(p: ChamadaDeFerramentaProps) {
  const { ferramenta: f } = p;
  const { aberta, alternar } = useAberta(p.aberta, p.abertaInicial, p.onAlternar);
  const comCorpo = p.entrada !== undefined || p.saida !== undefined || p.progresso !== undefined || p.veto !== undefined || p.linkDoFeed !== undefined;
  return (
    <div
      style={estilo({ display: "flex", flexDirection: "column", borderRadius: raio.lg, backgroundColor: aberta ? cor.tintSelected : "transparent" }, `ChamadaDeFerramenta(${f.status})`)}
    >
      <Button onClick={alternar} aria-expanded={aberta} testId={p.testId ?? `chamada-${f.rotulo}`} style={estilo(estiloDaLinha(p.forcar), "ChamadaDeFerramenta.linha")}>
        <Chevron aberta={aberta} />
        <Icone nome={f.icone} tamanho={16} cor="textMuted" />
        <Texto tipo="timecode" fixo>{f.rotulo}</Texto>
        <Texto tipo="mono" cor="textPlaceholder" truncar e={{ flexGrow: 1, flexShrink: 1, minWidth: 0, marginLeft: 4 }}>{f.args}</Texto>
        <EstadoDaChamada status={f.status} duracao={f.duracao} />
      </Button>
      {aberta && comCorpo && <Corpo p={p} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------

export interface GrupoDeFerramentasProps {
  /** As chamadas da resposta, em ordem. */
  chamadas: readonly DadosDaFerramenta[];
  /** A duração da resposta toda: "2m 10s". */
  duracao: string;
  aberto?: boolean;
  abertoInicial?: boolean;
  onAlternar?: (aberto: boolean) => void;
  forcar?: EstadoForcadoDaLinha;
  testId?: string;
}

/** Os nomes das ferramentas sem repetir, na ordem, para o resumo da linha recolhida. */
const nomesSemRepetir = (chamadas: readonly DadosDaFerramenta[]) => [...new Set(chamadas.map((c) => c.rotulo))];

/** A linha do tempo de uma resposta: "4 ferramentas • render, conferir...". Aberta, lista as chamadas, cada uma recolhida. */
export function GrupoDeFerramentas(p: GrupoDeFerramentasProps) {
  const { aberta, alternar } = useAberta(p.aberto, p.abertoInicial, p.onAlternar);
  const n = p.chamadas.length;
  const contagem = `${n} ${n === 1 ? "ferramenta" : "ferramentas"}`;
  return (
    <div
      style={estilo({ display: "flex", flexDirection: "column", borderWidth: 1, borderColor: cor.border, borderStyle: "solid", borderRadius: raio.lg }, "GrupoDeFerramentas")}
      testId={p.testId}
    >
      <Button onClick={alternar} aria-expanded={aberta} testId="grupo-de-ferramentas" style={estilo(estiloDaLinha(p.forcar), "GrupoDeFerramentas.cabecalho")}>
        <Chevron aberta={aberta} />
        <Texto tipo="body" cor="textMuted" truncar fixo e={{ flexGrow: 1, flexShrink: 1, minWidth: 0, fontSize: 13, lineHeight: 16 }}>
          {aberta ? contagem : `${contagem} • ${nomesSemRepetir(p.chamadas).join(", ")}`}
        </Texto>
        <Texto tipo="mono" cor="textPlaceholder" fixo>{p.duracao}</Texto>
      </Button>
      {aberta && (
        <Coluna e={{ gap: espaco[1], padding: 6, paddingTop: 0 }} nome="GrupoDeFerramentas.chamadas">
          {p.chamadas.map((c, i) => (
            <ChamadaDeFerramenta key={`${c.rotulo}-${i}`} ferramenta={c} />
          ))}
        </Coluna>
      )}
    </div>
  );
}
