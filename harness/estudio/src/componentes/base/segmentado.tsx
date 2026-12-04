// Controle segmentado (abas curtas como "Vídeo | Produto", "Todos | Abertos"). Um botão por opção; selecionar nunca
// muda o peso da fonte (o rótulo é sempre o mesmo `rotulo`), só a cor e o fundo.
import { Button } from "@gpuix/react/button";
import { cor, espaco, raio } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo } from "../../tema/estilo";
import { Icone, type NomeIcone } from "./icone";
import { Linha } from "./caixa";
import { Texto } from "./texto";

export interface OpcaoSegmentada {
  valor: string;
  rotulo: string;
  icone?: NomeIcone;
  desabilitado?: boolean;
}

export interface SegmentadoProps {
  opcoes: readonly OpcaoSegmentada[];
  valor: string;
  onMudar?: (valor: string) => void;
  tamanho?: "md" | "sm";
  testId?: string;
}

export function Segmentado({ opcoes, valor, onMudar, tamanho = "md", testId }: SegmentadoProps) {
  const altura = tamanho === "md" ? 32 : 24;
  return (
    <Linha>
    <Linha
      testId={testId}
      e={{ gap: 2, padding: 2, backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg }}
      nome="Segmentado"
    >
      {opcoes.map((o) => {
        const ativa = o.valor === valor;
        return (
          <Button
            key={o.valor}
            role="tab"
            aria-selected={ativa}
            disabled={o.desabilitado}
            onClick={() => onMudar?.(o.valor)}
            testId={testId ? `${testId}-${o.valor}` : undefined}
            style={estilo(
              {
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: espaco[2],
                height: altura,
                paddingLeft: espaco[3],
                paddingRight: espaco[3],
                borderRadius: raio.md,
                backgroundColor: ativa ? cor.fill2 : "transparent",
                cursor: o.desabilitado ? "not-allowed" : "pointer",
                ...(!o.desabilitado && { hover: { backgroundColor: ativa ? cor.fill2 : cor.tintHover }, active: { backgroundColor: cor.tintPressed } }),
                ...(!o.desabilitado && { focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: -anelDeFoco.largura } }),
              },
              "Segmentado.opcao",
            )}
          >
            {o.icone && <Icone nome={o.icone} tamanho={16} cor={o.desabilitado ? "textDisabled" : ativa ? "text" : "textMuted"} />}
            <Texto tipo="rotulo" cor={o.desabilitado ? "textDisabled" : ativa ? "text" : "textMuted"} fixo>{o.rotulo}</Texto>
          </Button>
        );
      })}
    </Linha>
    </Linha>
  );
}
