// Peças para montar uma seção da galeria no mesmo desenho dos quadros de referência: título Saira, texto de apoio,
// blocos com subtítulo, células com legenda monoespaçada e a matriz de estados. Só tokens.
import type { ReactNode } from "react";
import { cor, espaco, raio } from "../tema/tokens";
import type { NomeCor } from "../tema/tokens";
import { Caixa, Coluna, Linha } from "../componentes/base/caixa";
import { Texto } from "../componentes/base/texto";

/** O corpo de uma seção: título, descrição e o conteúdo, com a margem dos quadros de referência. */
export function Pagina({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <Coluna e={{ gap: espaco[8], padding: espaco[8], paddingBottom: espaco[12] }} nome="Pagina">
      <Coluna e={{ gap: espaco[3], maxWidth: 880 }}>
        <Texto tipo="display">{titulo}</Texto>
        {descricao && <Texto tipo="body" cor="textMuted">{descricao}</Texto>}
      </Coluna>
      {children}
    </Coluna>
  );
}

/** Um bloco com subtítulo (o "Superfícies", "Linhas e camadas" dos quadros). */
export function Bloco({ titulo, descricao, largura, children }: { titulo: string; descricao?: string; largura?: number; children: ReactNode }) {
  return (
    <Coluna e={{ gap: espaco[4], ...(largura !== undefined && { width: largura, flexShrink: 0 }) }} nome="Bloco">
      <Coluna e={{ gap: espaco[1], maxWidth: largura ?? 880 }}>
        <Texto tipo="heading">{titulo}</Texto>
        {descricao && <Texto tipo="small" cor="textMuted" e={{ lineHeight: 18 }}>{descricao}</Texto>}
      </Coluna>
      {children}
    </Coluna>
  );
}

export function Grade({ gap = espaco[4], children }: { gap?: number; children: ReactNode }) {
  return <Linha e={{ flexWrap: "wrap", gap }}>{children}</Linha>;
}

/** Legenda em mono: nome do token e, abaixo, o detalhe (hex, px). */
export function Legenda({ nome, detalhe, corDoNome = "text" }: { nome: string; detalhe?: string; corDoNome?: NomeCor }) {
  return (
    <Coluna e={{ gap: 2 }}>
      <Texto tipo="mono" cor={corDoNome}>{nome}</Texto>
      {detalhe && <Texto tipo="mono" cor="textPlaceholder" e={{ fontSize: 11 }}>{detalhe}</Texto>}
    </Coluna>
  );
}

/** Um item com a legenda embaixo. */
export function Celula({ legenda, detalhe, largura, children }: { legenda?: string; detalhe?: string; largura?: number; children: ReactNode }) {
  return (
    <Coluna e={{ gap: espaco[2], ...(largura !== undefined && { width: largura }) }}>
      {children}
      {legenda && <Legenda nome={legenda} detalhe={detalhe} />}
    </Coluna>
  );
}

/** Uma amostra de cor: quadrado com o hex, como no quadro de Cor. */
export function Amostra({ papel, valor, borda = true }: { papel: string; valor: string; borda?: boolean }) {
  return (
    <Coluna e={{ gap: espaco[2], width: 164 }}>
      <Caixa
        e={{ width: 164, height: 66, backgroundColor: valor as never, borderRadius: raio.md, ...(borda && { borderWidth: 1, borderColor: cor.border }) }}
        nome="Amostra"
      />
      <Legenda nome={papel} detalhe={valor.toUpperCase()} />
    </Coluna>
  );
}

export interface LinhaDaMatriz {
  rotulo: string;
  descricao?: string;
  celulas: ReactNode[];
}

/** A matriz de estados do quadro de interação: cabeçalho em mono, uma linha por família, filetes entre as linhas. */
export function Matriz({ colunas, linhas, larguraDoRotulo = 180, larguraDaColuna = 190 }: { colunas: string[]; linhas: LinhaDaMatriz[]; larguraDoRotulo?: number; larguraDaColuna?: number }) {
  return (
    <Coluna nome="Matriz">
      <Linha e={{ paddingBottom: espaco[3], borderBottomWidth: 1, borderColor: cor.divider }}>
        <Caixa e={{ width: larguraDoRotulo, flexShrink: 0 }}>
          <Texto tipo="mono" cor="textMuted">familia</Texto>
        </Caixa>
        {colunas.map((c) => (
          <Caixa key={c} e={{ width: larguraDaColuna, flexShrink: 0 }}>
            <Texto tipo="mono" cor="textMuted">{c}</Texto>
          </Caixa>
        ))}
      </Linha>
      {linhas.map((l) => (
        <Linha key={l.rotulo} e={{ alignItems: "center", paddingTop: espaco[4], paddingBottom: espaco[4], borderBottomWidth: 1, borderColor: cor.divider }}>
          <Coluna e={{ width: larguraDoRotulo, flexShrink: 0, gap: espaco[1], paddingRight: espaco[4] }}>
            <Texto tipo="heading">{l.rotulo}</Texto>
            {l.descricao && <Texto tipo="small" cor="textMuted" e={{ lineHeight: 15 }}>{l.descricao}</Texto>}
          </Coluna>
          {l.celulas.map((c, i) => (
            <Caixa key={i} e={{ width: larguraDaColuna, flexShrink: 0, display: "flex", flexDirection: "row", alignItems: "center", paddingRight: espaco[3] }}>
              {c}
            </Caixa>
          ))}
        </Linha>
      ))}
    </Coluna>
  );
}

/** "n/a" do quadro: estado que a família não tem. */
export const NaoSeAplica = ({ motivo = "n/a: ação, não estado" }: { motivo?: string }) => <Texto tipo="mono" cor="textPlaceholder" e={{ fontSize: 11 }}>{motivo}</Texto>;
