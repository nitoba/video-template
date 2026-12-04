// Cabeçalho do vídeo (docs/harness/referencias/cabecalho.png). No topo da área do vídeo, por cima do chat e do painel:
// título, marca, o status do pi (Broto 28 e o que ele faz), o custo e "Pedir revisão" (só em prova e completo), e a
// trilha das oito fases. Fase feita tem check, a atual é verde, a que espera você é âmbar com a mão, a futura é apagada.
// Clicar numa fase abre o resumo dela num popover. O aviso de aprovação vencida só avisa: nada é bloqueado.
import { useRef, useState } from "react";
import { Button } from "@gpuix/react/button";
import { DismissableLayer } from "@gpuix/react";
import { FloatingLayer } from "@gpuix/react/floating";
import { cor, espaco, raio, sombra, type NomeCor } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo, type Cor } from "../../tema/estilo";
import { FASES, RESUMOS_DAS_FASES, type CabecalhoDados, type EstadoDoPi, type FaseId, type ResumoDeFase } from "../../dados/moldura";
import { Botao } from "../base/botao";
import { Broto, type PoseDoBroto } from "../base/broto";
import { Caixa, Coluna, Linha } from "../base/caixa";
import { Icone, type NomeIcone } from "../base/icone";
import { custoDoVideo, linhasDoResumo, podePedirRevisao, situacaoDasFases, textoDoStatus, type SituacaoDaFase } from "./logica";
import { Acao, Selo, TextoPx } from "./pecas";

const POSE_DO_PI: Record<EstadoDoPi, PoseDoBroto> = { pronto: "ocioso", espera: "espera", trabalhando: "trabalhando", parado: "falhou" };
const COR_DO_STATUS: Record<EstadoDoPi, NomeCor> = { pronto: "textMuted", espera: "warnText", trabalhando: "infoText", parado: "dangerText" };

const ESTILO_DA_FASE: Record<SituacaoDaFase, { traco: Cor; texto: NomeCor; icone?: NomeIcone; peso: number }> = {
  feita: { traco: cor.fill2, texto: "textMuted", icone: "check", peso: 400 },
  atual: { traco: cor.primary, texto: "accentText", icone: "circle-dot", peso: 500 },
  espera: { traco: cor.warnStrong, texto: "warnText", icone: "hand", peso: 500 },
  futura: { traco: cor.fill1, texto: "textDisabled", peso: 400 },
  pulada: { traco: cor.fill1, texto: "textDisabled", icone: "minus", peso: 400 },
};

const anel = { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento } as const;

export interface CabecalhoDoVideoProps {
  dados: CabecalhoDados;
  /** Resumo de cada fase para o popover. Sem ele valem os exemplos; passe `{}` para o texto de "sem registro". */
  resumos?: Partial<Record<FaseId, ResumoDeFase>>;
  onPedirRevisao?: () => void;
  onVerDiferenca?: () => void;
  /** Abre já com o popover desta fase (galeria e testes). */
  faseAbertaInicial?: FaseId;
  /** Desenha hover ou foco numa fase sem mouse nem teclado. */
  forcarFase?: { fase: FaseId; estado: "hover" | "foco" };
  /** `false` fixa o Broto no PNG (galeria e testes). */
  animar?: boolean;
}

export function CabecalhoDoVideo({ dados, resumos = RESUMOS_DAS_FASES, onPedirRevisao, onVerDiferenca, faseAbertaInicial, forcarFase, animar }: CabecalhoDoVideoProps) {
  const [aberta, setAberta] = useState<FaseId | undefined>(faseAbertaInicial);
  const fechouEm = useRef(0);
  const situacoes = situacaoDasFases(dados);
  const fechar = () => {
    fechouEm.current = Date.now();
    setAberta(undefined);
  };
  // O clique no gatilho cai "fora" do popover e fecha antes do onClick dele: sem a guarda, ele reabriria na hora.
  const alternar = (fase: FaseId) => {
    if (aberta === fase) fechar();
    else if (Date.now() - fechouEm.current > 200) setAberta(fase);
  };
  return (
    <Coluna
      e={{ gap: espaco[3], paddingTop: 14, paddingBottom: 14, paddingLeft: espaco[5], paddingRight: espaco[5], backgroundColor: cor.surface, borderBottomWidth: 1, borderColor: cor.border }}
      nome="CabecalhoDoVideo"
      testId="cabecalho-do-video"
    >
      <LinhaDoTitulo dados={dados} animar={animar} onPedirRevisao={onPedirRevisao} />
      {dados.semTrilha !== true && <Linha e={{ gap: espaco[1] }} nome="CabecalhoDoVideo.trilha">
        {FASES.map((f) => (
          <CelulaDaFase
            key={f.id}
            fase={f}
            situacao={situacoes[f.id]}
            semVoz={f.id === "narracao" && dados.semVoz === true}
            interativa={dados.legado !== true}
            aberta={aberta === f.id}
            resumo={resumos[f.id]}
            forcar={forcarFase?.fase === f.id ? forcarFase.estado : undefined}
            onAlternar={() => alternar(f.id)}
            onFechar={fechar}
          />
        ))}
      </Linha>}
      {dados.aprovacaoVencida && !dados.legado && <AvisoDeAprovacaoVencida {...dados.aprovacaoVencida} onVerDiferenca={onVerDiferenca} />}
    </Coluna>
  );
}

function LinhaDoTitulo({ dados, animar, onPedirRevisao }: { dados: CabecalhoDados; animar?: boolean; onPedirRevisao?: () => void }) {
  return (
    <Linha e={{ alignItems: "center", gap: espaco[3], height: 32 }} nome="CabecalhoDoVideo.titulo">
      <Caixa e={{ flexShrink: 1, minWidth: 0 }}>
        <TextoPx tamanho={20} linha={30} familia="display" peso={600} cor={dados.legado ? "textMuted" : "text"} truncar>{dados.titulo}</TextoPx>
      </Caixa>
      <MarcaDoVideo nome={dados.marca} />
      {dados.legado ? <Selo tom="neutro" variante="cabeca">legado · só leitura</Selo> : dados.pi && <StatusDoPiPilula pi={dados.pi} animar={animar} />}
      <Caixa e={{ flexGrow: 1, minWidth: 0 }} nome="CabecalhoDoVideo.espaco" />
      {dados.custo && !dados.legado && (
        <Linha e={{ alignItems: "center", gap: 6, flexShrink: 0 }} nome="CabecalhoDoVideo.custo">
          <Icone nome="coins" tamanho={14} cor="textPlaceholder" />
          <TextoPx tamanho={12} linha={16} familia="mono" cor="textMuted" fixo>{custoDoVideo(dados.custo)}</TextoPx>
        </Linha>
      )}
      {podePedirRevisao(dados) && <Botao familia="comBorda" tamanho="sm" icone="scan-eye" onClick={onPedirRevisao} testId="cabecalho-pedir-revisao">Pedir revisão</Botao>}
    </Linha>
  );
}

function MarcaDoVideo({ nome }: { nome: string }) {
  return (
    <Linha e={{ alignItems: "center", gap: 6, height: 19, flexShrink: 0, paddingLeft: espaco[2], paddingRight: espaco[2], backgroundColor: cor.divider, borderRadius: raio.sm }} nome="CabecalhoDoVideo.marca">
      <Caixa e={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cor.primary }} />
      <TextoPx tamanho={11} linha={15} familia="mono" cor="textMuted" fixo>{nome}</TextoPx>
    </Linha>
  );
}

function StatusDoPiPilula({ pi, animar }: { pi: NonNullable<CabecalhoDados["pi"]>; animar?: boolean }) {
  return (
    <Linha e={{ alignItems: "center", gap: 6, height: 32, flexShrink: 0, paddingLeft: espaco[1], paddingRight: espaco[2], backgroundColor: cor.fill1, borderRadius: 14 }} nome="CabecalhoDoVideo.status" testId="cabecalho-status-do-pi">
      <Broto pose={pi.pose ?? POSE_DO_PI[pi.estado]} tamanho={28} animar={animar} />
      <TextoPx tamanho={12} linha={14} cor={COR_DO_STATUS[pi.estado]} fixo>{textoDoStatus(pi)}</TextoPx>
    </Linha>
  );
}

interface CelulaProps {
  fase: (typeof FASES)[number];
  situacao: SituacaoDaFase;
  semVoz: boolean;
  interativa: boolean;
  aberta: boolean;
  resumo?: ResumoDeFase;
  forcar?: "hover" | "foco";
  onAlternar: () => void;
  onFechar: () => void;
}

function CelulaDaFase({ fase, situacao, semVoz, interativa, aberta, resumo, forcar, onAlternar, onFechar }: CelulaProps) {
  const e = ESTILO_DA_FASE[situacao];
  const rotulo = `${fase.numero} ${fase.rotulo}${semVoz ? " · sem voz" : ""}`;
  const conteudo = (
    <>
      <Caixa e={{ height: 3, borderRadius: 2, backgroundColor: e.traco }} nome="CabecalhoDoVideo.traco" />
      <Linha e={{ alignItems: "center", gap: 5, height: 14 }}>
        {e.icone && <Icone nome={e.icone} tamanho={12} cor={e.texto} />}
        <TextoPx tamanho={12} linha={14} cor={e.texto} peso={e.peso} truncar fixo>{rotulo}</TextoPx>
      </Linha>
    </>
  );
  const casca = { flexGrow: 1, flexBasis: 0, minWidth: 0 } as const;
  if (!interativa) {
    return (
      <Coluna e={{ ...casca, gap: 6, paddingBottom: espaco[1] }} nome="CabecalhoDoVideo.fase">
        {conteudo}
      </Coluna>
    );
  }
  return (
    <div style={estilo({ ...casca, position: "relative", display: "flex", flexDirection: "row" }, "CabecalhoDoVideo.celula")}>
      <Button
        onClick={onAlternar}
        testId={`cabecalho-fase-${fase.id}`}
        aria-label={rotulo}
        aria-expanded={aberta}
        style={estilo(
          {
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            gap: 6,
            flexGrow: 1,
            minWidth: 0,
            paddingBottom: espaco[1],
            borderRadius: raio.sm,
            backgroundColor: forcar === "hover" ? cor.tintHover : "transparent",
            cursor: "pointer",
            ...(forcar === "foco" && anel),
            ...(forcar === undefined && { hover: { backgroundColor: cor.tintHover }, active: { backgroundColor: cor.tintPressed }, focusVisible: anel }),
          },
          "CabecalhoDoVideo.fase",
        )}
      >
        {conteudo}
      </Button>
      {aberta && (
        <DismissableLayer onEscapeKeyDown={onFechar}>
          <FloatingLayer side="bottom" align="start" sideOffset={4} onMouseDownOutside={onFechar} style={estilo({ width: 340, boxShadow: sombra.shadow, borderRadius: raio.lg }, "CabecalhoDoVideo.popover")}>
            <ResumoDaFase fase={fase} situacao={situacao} resumo={resumo} />
          </FloatingLayer>
        </DismissableLayer>
      )}
    </div>
  );
}

/** O cartão do popover: "3 · tratamento" e o que o harness sabe da fase. */
export function ResumoDaFase({ fase, situacao, resumo }: { fase: (typeof FASES)[number]; situacao: SituacaoDaFase; resumo?: ResumoDeFase }) {
  return (
    <Coluna e={{ width: 340, gap: espaco[2], padding: 14, backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg }} nome="ResumoDaFase" testId="resumo-da-fase">
      <TextoPx tamanho={15} linha={24} familia="display" peso={600} fixo>{`${fase.numero} · ${fase.rotulo}`}</TextoPx>
      {linhasDoResumo(situacao, resumo).map((linha) => (
        <TextoPx key={linha} tamanho={13} linha={15} cor="textMuted">{linha}</TextoPx>
      ))}
    </Coluna>
  );
}

function AvisoDeAprovacaoVencida({ artefato, de, para, onVerDiferenca }: { artefato: string; de: string; para: string; onVerDiferenca?: () => void }) {
  return (
    <Linha e={{ alignItems: "center", gap: espaco[2], paddingTop: 6, paddingBottom: 6, paddingLeft: 10, paddingRight: espaco[1], backgroundColor: cor.warnBg, borderRadius: raio.md }} nome="CabecalhoDoVideo.vencido" testId="cabecalho-aprovacao-vencida">
      <Icone nome="triangle-alert" tamanho={14} cor="warnText" />
      <Caixa e={{ flexGrow: 1, minWidth: 0 }}>
        <TextoPx tamanho={13} linha={15} cor="warnText" truncar>{`O ${artefato} mudou depois que você aprovou (${de} → ${para}). Nada foi bloqueado.`}</TextoPx>
      </Caixa>
      <Acao rotulo="Ver diferença" corDoRotulo="warnText" onClick={onVerDiferenca} />
    </Linha>
  );
}
