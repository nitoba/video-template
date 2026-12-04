// Peças locais da moldura: o que os quatro compostos repartem e a base não tem. Texto em tamanhos do desenho (11, 12 e
// 13 px não são um dos oito estilos), selos pequenos, miniatura com falha e nova tentativa, o botão discreto de 28 px e
// a lista virtual. Tudo por tokens e pela camada segura.
import { existsSync } from "node:fs";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@gpuix/react/button";
import { cor, espaco, raio, type NomeCor } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo, estiloLista, type Cor, type Estilo } from "../../tema/estilo";
import { Caixa, Coluna, Linha } from "../base/caixa";
import { Icone, type NomeIcone } from "../base/icone";
import { Texto, type TextoProps } from "../base/texto";

// ---------------------------------------------------------------------------------------------------------------
// Texto

export interface TextoPxProps {
  tamanho: number;
  linha: number;
  familia?: "ui" | "mono" | "display";
  peso?: number;
  cor?: NomeCor;
  truncar?: boolean;
  fixo?: boolean;
  alinhar?: TextoProps["alinhar"];
  e?: Estilo;
  children?: ReactNode;
}

const BASE_DA_FAMILIA = { ui: "body", mono: "mono", display: "title" } as const;

/** Texto num tamanho que o desenho usa e os oito estilos não têm (13/Rubik, 11/mono, 17/Saira...). */
export function TextoPx({ tamanho, linha, familia = "ui", peso, cor: papel = "text", truncar, fixo, alinhar, e, children }: TextoPxProps) {
  return (
    <Texto tipo={BASE_DA_FAMILIA[familia]} cor={papel} truncar={truncar} fixo={fixo} alinhar={alinhar} e={{ fontSize: tamanho, lineHeight: linha, ...(peso !== undefined && { fontWeight: peso }), ...e }}>
      {children}
    </Texto>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Selo

export type TomDoSelo = "neutro" | "aviso" | "sucesso" | "perigo" | "info" | "apagado";
export type VarianteDoSelo = "feed" | "gravidade" | "contagem" | "cabeca" | "legado";

const TONS: Record<TomDoSelo, { fundo: Cor; texto: NomeCor; borda?: Cor }> = {
  neutro: { fundo: cor.fill1, texto: "textMuted" },
  aviso: { fundo: cor.warnBg, texto: "warnText" },
  sucesso: { fundo: cor.successBg, texto: "successText" },
  perigo: { fundo: cor.dangerBg, texto: "dangerText" },
  info: { fundo: cor.infoBg, texto: "infoText" },
  apagado: { fundo: "transparent", texto: "textDisabled", borda: cor.divider },
};

const VARIANTES: Record<VarianteDoSelo, { altura: number; horizontal: number; mono: boolean; tamanho: number; linha: number }> = {
  feed: { altura: 17, horizontal: 6, mono: true, tamanho: 11, linha: 15 },
  gravidade: { altura: 15, horizontal: 6, mono: false, tamanho: 11, linha: 13 },
  contagem: { altura: 18, horizontal: 8, mono: false, tamanho: 12, linha: 14 },
  cabeca: { altura: 19, horizontal: 8, mono: true, tamanho: 11, linha: 15 },
  legado: { altura: 15, horizontal: 6, mono: true, tamanho: 10, linha: 13 },
};

/** O rótulo pequeno do desenho: veredito, gravidade, contagem de achados, "legado". Não é clicável. */
export function Selo({ tom = "neutro", variante = "feed", children }: { tom?: TomDoSelo; variante?: VarianteDoSelo; children: string }) {
  const t = TONS[tom];
  const v = VARIANTES[variante];
  return (
    <Linha e={{ flexShrink: 0 }}>
      <Linha
        e={{ alignItems: "center", height: v.altura, paddingLeft: v.horizontal, paddingRight: v.horizontal, backgroundColor: t.fundo, borderRadius: raio.sm, ...(t.borda && { borderWidth: 1, borderColor: t.borda }) }}
        nome={`Selo(${tom})`}
      >
        <TextoPx tamanho={v.tamanho} linha={v.linha} familia={v.mono ? "mono" : "ui"} cor={t.texto} fixo>{children}</TextoPx>
      </Linha>
    </Linha>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Ação discreta (28 px)

export interface AcaoProps {
  rotulo: string;
  icone?: NomeIcone;
  /** Sem borda é o "Feed" de voltar; com borda é "Abrir grande" e "Ver o render atual". */
  comBorda?: boolean;
  onClick?: () => void;
  forcar?: "hover" | "foco";
  testId?: string;
  /** Cor do rótulo de uma ação em faixa colorida ("Ver diferença"). */
  corDoRotulo?: NomeCor;
}

const anel = { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento } as const;

/** O botão pequeno do painel: 28 px, rótulo de 12 px. O ícone segue o hover por estado de React (o SVG não herda a cor). */
export function Acao({ rotulo, icone, comBorda = false, onClick, forcar, testId, corDoRotulo }: AcaoProps) {
  const [emHover, setEmHover] = useState(false);
  const hover = forcar === "hover" || (forcar === undefined && emHover);
  const texto: NomeCor = corDoRotulo ?? (comBorda || hover ? "text" : "textMuted");
  return (
    <Linha>
      <Button
        onClick={() => onClick?.()}
        onMouseEnter={() => setEmHover(true)}
        onMouseLeave={() => setEmHover(false)}
        testId={testId}
        style={estilo(
          {
            display: "flex",
            flexDirection: "row",
            alignItems: "center",
            gap: espaco[1],
            height: 28,
            paddingLeft: espaco[2],
            paddingRight: espaco[2],
            borderRadius: raio.md,
            borderWidth: comBorda ? 1 : 0,
            borderColor: forcar === "hover" ? cor.borderHover : cor.border,
            backgroundColor: !comBorda && forcar === "hover" ? cor.tintHover : "transparent",
            cursor: "pointer",
            ...(forcar === "foco" && anel),
            ...(forcar === undefined && {
              hover: comBorda ? { borderColor: cor.borderHover } : { backgroundColor: cor.tintHover },
              active: { backgroundColor: cor.tintPressed },
              focusVisible: anel,
            }),
          },
          "Acao",
        )}
      >
        {icone && <Icone nome={icone} tamanho={14} cor={texto} />}
        <TextoPx tamanho={12} linha={14} cor={texto} peso={comBorda || corDoRotulo !== undefined ? 500 : 400} fixo>{rotulo}</TextoPx>
      </Button>
    </Linha>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Miniatura

export interface MiniaturaProps {
  /** Caminho da imagem. Sem ele, ou com o arquivo faltando, vale o quadro neutro com o ícone. */
  src?: string;
  largura: number | `${number}%`;
  altura: number;
  raio?: number;
  /** O ícone do tipo do item, no quadro neutro. */
  icone: NomeIcone;
  tamanhoDoIcone?: number;
  /** A imagem pedida não abriu: o quadro mostra a falha e, com `onTentarDeNovo`, o botão. */
  falhou?: boolean;
  onTentarDeNovo?: () => void;
  /** Esconde o botão de nova tentativa (o item inteiro já é o alvo do clique). */
  semTentar?: boolean;
}

/** O arquivo existe agora? É a "falha" que o GPUIX não avisa: `<img>` com caminho ruim só some. */
export const imagemAbre = (src: string | undefined): boolean => src !== undefined && existsSync(src);

/** Se a imagem abre agora e como pedir de novo: o botão "Tentar de novo" refaz a conferência do arquivo. */
export function useImagemQueAbre(src: string | undefined): { abre: boolean; tentarDeNovo: () => void } {
  const [tentativa, setTentativa] = useState(0);
  const abre = useMemo(() => imagemAbre(src), [src, tentativa]);
  return { abre, tentarDeNovo: () => setTentativa((n) => n + 1) };
}

export function Miniatura({ src, largura, altura, raio: r = raio.md, icone, tamanhoDoIcone = 20, falhou, onTentarDeNovo, semTentar }: MiniaturaProps) {
  const { abre, tentarDeNovo } = useImagemQueAbre(src);
  const quebrada = falhou ?? (src !== undefined && !abre);
  if (src !== undefined && !quebrada) {
    return <img src={src} alt="" objectFit="cover" style={estilo({ width: largura, height: altura, borderRadius: r, flexShrink: 0 }, "Miniatura")} />;
  }
  const tentar = () => {
    tentarDeNovo();
    onTentarDeNovo?.();
  };
  return (
    <Coluna
      e={{ width: largura, height: altura, flexShrink: 0, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: cor.fill1, borderRadius: r }}
      nome="Miniatura.vazia"
    >
      <Icone nome={quebrada ? "image-off" : icone} tamanho={quebrada ? 16 : tamanhoDoIcone} cor={quebrada ? "textPlaceholder" : "textMuted"} />
      {quebrada && !semTentar && (
        <Button
          onClick={tentar}
          testId="miniatura-tentar"
          style={estilo({ display: "flex", flexDirection: "row", paddingLeft: espaco[1], paddingRight: espaco[1], borderRadius: raio.sm, cursor: "pointer", hover: { backgroundColor: cor.tintHover }, focusVisible: anel }, "Miniatura.tentar")}
        >
          <TextoPx tamanho={11} linha={14} cor="textMuted" fixo>Tentar de novo</TextoPx>
        </Button>
      )}
      {quebrada && semTentar && <TextoPx tamanho={11} linha={14} cor="textPlaceholder" fixo>não abriu</TextoPx>}
    </Coluna>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Lista virtual

export interface ListaVirtualProps {
  /** Altura média de uma linha: o GPUIX mede as que aparecem e usa isto para as outras. */
  alturaEstimada: number;
  /** Margem de dentro, ao redor das linhas. */
  padding?: number;
  paddingHorizontal?: number;
  testId?: string;
  /** `baixo` cola as linhas no fim da lista e a mantém no fim enquanto chegam linhas novas (o chat). */
  alinhar?: "cima" | "baixo";
  children: ReactNode;
}

/**
 * `<virtual-list>` do GPUIX: só monta as linhas perto da janela. É a única lista com mais de uns vinte itens
 * (vídeos, feed). Ela rola sozinha e ocupa o que sobra do pai, que precisa ter altura. O estado de hover vai num `div`
 * que embrulha cada linha: a lista rejeita `hover` e `active`.
 */
export function ListaVirtual({ alturaEstimada, padding = 0, paddingHorizontal, testId, alinhar = "cima", children }: ListaVirtualProps) {
  return (
    <virtual-list
      estimatedItemHeight={alturaEstimada}
      alignment={alinhar === "baixo" ? "bottom" : "top"}
      followTail={alinhar === "baixo"}
      testId={testId}
      style={estiloLista(
        {
          flexGrow: 1,
          minHeight: 0,
          width: "100%",
          padding,
          ...(paddingHorizontal !== undefined && { paddingLeft: paddingHorizontal, paddingRight: paddingHorizontal }),
          scrollbarColor: cor.border,
          scrollbarWidth: 6,
        },
        "ListaVirtual",
      )}
    >
      {children}
    </virtual-list>
  );
}

/** O ponto de estado da lateral: âmbar para "espera você", azul para "pi trabalhando" (recolhida). */
export function Ponto({ tom, tamanho = 8 }: { tom: "aviso" | "info" | "acento"; tamanho?: number }) {
  const fundo = tom === "aviso" ? cor.warnStrong : tom === "info" ? cor.infoStrong : cor.primary;
  return <Caixa e={{ width: tamanho, height: tamanho, flexShrink: 0, borderRadius: tamanho / 2, backgroundColor: fundo }} nome="Ponto" />;
}
