// Estado vazio: o que a tela mostra quando não há nada ainda. Um ícone ou o Broto grande, um título, uma frase que diz
// o que fazer e as ações. É o único lugar do Estúdio onde o Broto aparece em 96 px.
import type { ReactNode } from "react";
import { cor, espaco, raio } from "../../tema/tokens";
import { estilo } from "../../tema/estilo";
import { useConfiguracao } from "../../gpuix/configuracao";
import { Broto, type PoseDoBroto } from "./broto";
import { Coluna, Linha } from "./caixa";
import { Icone, type NomeIcone } from "./icone";
import { Texto } from "./texto";

export interface EstadoVazioProps {
  /** Ícone Lucide. Vale quando não há `broto`, e quando o Broto está desligado nas Configurações. */
  icone?: NomeIcone;
  /** Pose do Broto em 96 px no lugar do ícone. */
  broto?: PoseDoBroto;
  titulo: string;
  texto?: string;
  /** Botões, lado a lado. A ação principal primeiro. */
  acoes?: ReactNode;
  /** `false` fixa o Broto no PNG estático (galeria e testes). */
  animar?: boolean;
}

export function EstadoVazio({ icone, broto, titulo, texto, acoes, animar }: EstadoVazioProps) {
  const { mostrarBroto } = useConfiguracao();
  const comBroto = broto !== undefined && (mostrarBroto || icone === undefined);
  return (
    <Coluna e={{ alignItems: "center", gap: espaco[4], padding: espaco[8], maxWidth: 420 }} nome="EstadoVazio">
      {comBroto ? (
        <Broto pose={broto} tamanho={96} animar={animar} />
      ) : (
        icone && (
          <div style={estilo({ width: 56, height: 56, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: cor.fill1, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg }, "EstadoVazio.icone")}>
            <Icone nome={icone} tamanho={24} cor="textMuted" />
          </div>
        )
      )}
      <Coluna e={{ alignItems: "center", gap: espaco[2] }}>
        <Texto tipo="title" alinhar="center">{titulo}</Texto>
        {texto && <Texto tipo="body" cor="textMuted" alinhar="center">{texto}</Texto>}
      </Coluna>
      {acoes && <Linha e={{ gap: espaco[2], alignItems: "center", paddingTop: espaco[1] }}>{acoes}</Linha>}
    </Coluna>
  );
}
