// Como os papéis de cor se agrupam na galeria (os mesmos grupos do quadro fundacoes_cor). O teste confere que
// nenhum papel de tokens.json fica de fora.
import type { NomeCor } from "../tema/tokens";

export const GRUPOS_DE_COR: ReadonlyArray<{ titulo: string; descricao?: string; papeis: readonly NomeCor[] }> = [
  { titulo: "Superfícies", papeis: ["ground", "surface", "raised", "fill1", "fill2"] },
  { titulo: "Linhas e camadas", papeis: ["border", "borderHover", "divider", "tintHover", "tintSelected", "tintPressed", "overlay", "shadow", "shadowStrong"] },
  { titulo: "Texto", papeis: ["text", "textMuted", "textPlaceholder", "textDisabled", "onPrimary", "onDark"] },
  { titulo: "Acento (verde Agrotrace)", papeis: ["primary", "primaryHover", "primaryPressed", "accentText", "accentSubtle", "accentBorder", "focus"] },
  { titulo: "Estado", descricao: "Âmbar é parada (espera você), vermelho é falha, azul é o agente trabalhando, verde é aprovado. Cada um tem fundo, texto e uma versão forte.", papeis: ["successBg", "successText", "successStrong", "warnBg", "warnText", "warnStrong", "dangerBg", "dangerText", "dangerStrong", "infoBg", "infoText", "infoStrong"] },
];
