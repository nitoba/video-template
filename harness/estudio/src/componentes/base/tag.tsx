// Tag (rótulo de estado, não clicável) e Chip (filtro, selecionável, removível). Raio 4, o do quadro de raios.
// Cor é papel de estado: acento é aprovado/atual, aviso é parada, perigo é falha, info é o agente trabalhando.
import { Button } from "@gpuix/react/button";
import { cor, espaco, raio, type NomeCor } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo, type Cor } from "../../tema/estilo";
import { Linha } from "./caixa";
import { Icone, type NomeIcone } from "./icone";
import { Texto } from "./texto";

export type TomDaTag = "neutro" | "acento" | "sucesso" | "aviso" | "perigo" | "info";

const TONS: Record<TomDaTag, { fundo: Cor; borda: Cor; texto: NomeCor }> = {
  neutro: { fundo: cor.fill1, borda: cor.border, texto: "textMuted" },
  acento: { fundo: cor.accentSubtle, borda: cor.accentBorder, texto: "accentText" },
  sucesso: { fundo: cor.successBg, borda: "transparent", texto: "successText" },
  aviso: { fundo: cor.warnBg, borda: "transparent", texto: "warnText" },
  perigo: { fundo: cor.dangerBg, borda: "transparent", texto: "dangerText" },
  info: { fundo: cor.infoBg, borda: "transparent", texto: "infoText" },
};

export interface TagProps {
  tom?: TomDaTag;
  icone?: NomeIcone;
  /** Ids, hashes, caminhos: fonte monoespaçada. */
  mono?: boolean;
  children: string;
}

export function Tag({ tom = "neutro", icone, mono, children }: TagProps) {
  const t = TONS[tom];
  return (
    <Linha>
      <Linha
        e={{ alignItems: "center", gap: espaco[1], height: 20, paddingLeft: 6, paddingRight: 6, backgroundColor: t.fundo, borderWidth: 1, borderColor: t.borda, borderRadius: raio.sm }}
        nome={`Tag(${tom})`}
      >
        {icone && <Icone nome={icone} tamanho={12} cor={t.texto} />}
        <Texto tipo={mono ? "mono" : "small"} cor={t.texto} fixo>{children}</Texto>
      </Linha>
    </Linha>
  );
}

export interface ChipProps {
  children: string;
  selecionado?: boolean;
  icone?: NomeIcone;
  onClick?: () => void;
  /** Mostra o X; clicar nele remove o filtro. */
  onRemover?: () => void;
  desabilitado?: boolean;
  forcar?: "hover" | "foco";
  testId?: string;
}

export function Chip({ children, selecionado, icone, onClick, onRemover, desabilitado, forcar, testId }: ChipProps) {
  const texto: NomeCor = desabilitado ? "textDisabled" : selecionado ? "text" : "textMuted";
  const fundo: Cor = selecionado ? cor.accentSubtle : forcar === "hover" ? cor.tintHover : "transparent";
  const borda: Cor = desabilitado ? cor.divider : selecionado ? cor.accentBorder : forcar === "hover" ? cor.borderHover : cor.border;
  return (
    <Linha>
    <Button
      onClick={onClick}
      disabled={desabilitado}
      testId={testId}
      aria-selected={selecionado}
      style={estilo(
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: espaco[1] + 2,
          height: 24,
          paddingLeft: espaco[2],
          paddingRight: onRemover ? espaco[1] : espaco[2],
          backgroundColor: fundo,
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: borda,
          borderRadius: raio.sm,
          cursor: desabilitado ? "not-allowed" : "pointer",
          ...(forcar === "foco" && { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento }),
          ...(!desabilitado && !forcar && { hover: { backgroundColor: selecionado ? cor.accentSubtle : cor.tintHover, borderColor: selecionado ? cor.accentBorder : cor.borderHover }, active: { backgroundColor: cor.tintPressed }, focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento } }),
        },
        "Chip",
      )}
    >
      {icone && <Icone nome={icone} tamanho={12} cor={texto} />}
      <Texto tipo="small" cor={texto} fixo>{children}</Texto>
      {onRemover && (
        <div
          onClick={(e) => {
            onRemover();
            void e;
          }}
          style={estilo({ width: 16, height: 16, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: raio.sm, cursor: "pointer", hover: { backgroundColor: cor.tintPressed } }, "Chip.remover")}
        >
          <Icone nome="x" tamanho={12} cor={texto} />
        </div>
      )}
    </Button>
    </Linha>
  );
}
