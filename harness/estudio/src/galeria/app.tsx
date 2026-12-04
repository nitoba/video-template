// A galeria: lateral com as seções descobertas e, ao lado, a seção aberta. As duas áreas rolam sozinhas, irmãs
// (o GPUIX não aguenta rolagem dentro de rolagem). Com GALERIA_SECAO=<id> mostra só a seção, sem a lateral: é o que
// `bun run captura` fotografa.
import { useMemo, useState } from "react";
import { Button } from "@gpuix/react/button";
import { cor, espaco, raio, layout } from "../tema/tokens";
import { estilo } from "../tema/estilo";
import { Coluna, Linha } from "../componentes/base/caixa";
import { Texto } from "../componentes/base/texto";
import { GRUPO_PADRAO } from "./secao";
import type { SecaoDescoberta } from "./descoberta";

function ItemDaLateral({ secao, ativa, aoAbrir }: { secao: SecaoDescoberta; ativa: boolean; aoAbrir: () => void }) {
  return (
    <Button
      onClick={aoAbrir}
      testId={`secao-${secao.id}`}
      style={estilo(
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          height: 32,
          paddingLeft: espaco[3],
          paddingRight: espaco[3],
          borderRadius: raio.md,
          backgroundColor: ativa ? cor.tintSelected : "transparent",
          cursor: "pointer",
          hover: { backgroundColor: ativa ? cor.tintSelected : cor.tintHover },
          active: { backgroundColor: cor.tintPressed },
          focusVisible: { outlineWidth: 2, outlineColor: cor.focus, outlineOffset: -2 },
        },
        "ItemDaLateral",
      )}
    >
      <Texto tipo="body" cor={ativa ? "text" : "textMuted"} truncar fixo>{secao.titulo}</Texto>
    </Button>
  );
}

function Lateral({ secoes, ativa, aoAbrir }: { secoes: SecaoDescoberta[]; ativa: string; aoAbrir: (id: string) => void }) {
  const grupos = useMemo(() => {
    const mapa = new Map<string, SecaoDescoberta[]>();
    for (const s of secoes) mapa.set(s.grupo ?? GRUPO_PADRAO, [...(mapa.get(s.grupo ?? GRUPO_PADRAO) ?? []), s]);
    return [...mapa];
  }, [secoes]);
  return (
    <div
      style={estilo(
        {
          width: layout.lateral,
          flexShrink: 0,
          display: "flex",
          flexDirection: "column",
          gap: espaco[4],
          padding: espaco[3],
          backgroundColor: cor.surface,
          borderRightWidth: 1,
          borderColor: cor.divider,
          overflowY: "scroll",
          scrollbarColor: cor.border,
          scrollbarWidth: 6,
        },
        "Lateral",
      )}
    >
      <Coluna e={{ gap: 2, padding: espaco[2] }}>
        <Texto tipo="title">Estúdio</Texto>
        <Texto tipo="small" cor="textMuted">galeria de componentes</Texto>
      </Coluna>
      {grupos.map(([grupo, lista]) => (
        <Coluna key={grupo} e={{ gap: 2 }}>
          <Texto tipo="small" cor="textPlaceholder" e={{ paddingLeft: espaco[3], paddingBottom: espaco[1] }}>{grupo}</Texto>
          {lista.map((s) => (
            <ItemDaLateral key={s.id} secao={s} ativa={s.id === ativa} aoAbrir={() => aoAbrir(s.id)} />
          ))}
        </Coluna>
      ))}
    </div>
  );
}

export function Galeria({ secoes, somente }: { secoes: SecaoDescoberta[]; somente?: string }) {
  const [ativaId, setAtivaId] = useState(somente ?? secoes[0]?.id ?? "");
  const ativa = secoes.find((s) => s.id === ativaId);
  if (somente !== undefined) {
    if (!ativa) throw new Error(`GALERIA_SECAO="${somente}": não há seção com esse id (há ${secoes.map((s) => s.id).join(", ")})`);
    return <ativa.Conteudo />;
  }
  return (
    <Linha e={{ flexGrow: 1, minHeight: 0 }} nome="Galeria">
      <Lateral secoes={secoes} ativa={ativaId} aoAbrir={setAtivaId} />
      <div
        key={ativaId}
        style={estilo({ flexGrow: 1, minWidth: 0, overflowY: "scroll", scrollbarColor: cor.border, scrollbarWidth: 6 }, "Conteudo")}
      >
        {ativa ? <ativa.Conteudo /> : <Texto tipo="body" cor="textMuted" e={{ padding: espaco[8] }}>Nenhuma seção em src/galeria/secoes.</Texto>}
      </div>
    </Linha>
  );
}
