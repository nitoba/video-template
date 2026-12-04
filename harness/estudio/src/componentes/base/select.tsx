// Select sobre o primitivo do GPUIX (teclado, foco, camada ancorada que fica acima de listas virtuais).
// Overlay com fundo opaco: o GPUIX deixa transparecer o que está atrás de uma camada translúcida.
import * as Primitivo from "@gpuix/react/select";
import { cor, espaco, raio, sombra } from "../../tema/tokens";
import { alturaDeControle, anelDeFoco } from "../../tema/derivados";
import { estilo } from "../../tema/estilo";
import { Coluna } from "./caixa";
import { Icone, type NomeIcone } from "./icone";
import { Texto } from "./texto";

export interface ItemDeSelect {
  valor: string;
  rotulo: string;
  icone?: NomeIcone;
  desabilitado?: boolean;
}

export interface SelectProps {
  itens: readonly ItemDeSelect[];
  valor?: string;
  onMudar?: (valor: string) => void;
  placeholder?: string;
  rotulo?: string;
  desabilitado?: boolean;
  largura?: number;
  /** Abre já aberto (galeria e testes). */
  abertoInicial?: boolean;
  /** Para a galeria: desenha o gatilho em hover ou foco sem mouse nem teclado. */
  forcar?: "hover" | "foco";
  testId?: string;
}

export function Select({ itens, valor, onMudar, placeholder = "Escolha uma opção", rotulo, desabilitado, largura = 220, abertoInicial, forcar, testId }: SelectProps) {
  const atual = itens.find((i) => i.valor === valor);
  return (
    <Coluna e={{ gap: espaco[1], width: largura }} nome="Select">
      {rotulo && <Texto tipo="small" cor="textMuted" fixo>{rotulo}</Texto>}
      <Primitivo.Root
        items={itens.map((i) => ({ value: i.valor, label: i.rotulo }))}
        value={valor}
        onValueChange={onMudar}
        disabled={desabilitado}
        defaultOpen={abertoInicial}
      >
        <Primitivo.Trigger
          testId={testId}
          style={(s) =>
            estilo(
              {
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: espaco[2],
                width: "100%",
                height: alturaDeControle.md,
                paddingLeft: espaco[3],
                paddingRight: espaco[3],
                backgroundColor: desabilitado ? cor.surface : cor.fill1,
                borderWidth: 1,
                borderStyle: "solid",
                borderRadius: raio.md,
                borderColor: s.open || forcar === "foco" ? cor.focus : forcar === "hover" ? cor.borderHover : cor.border,
                // O texto do valor herda daqui. Placeholder vem mais apagado.
                color: s.placeholder ? cor.textPlaceholder : desabilitado ? cor.textDisabled : cor.text,
                fontSize: 14,
                lineHeight: 20,
                fontFamily: "Rubik",
                cursor: desabilitado ? "not-allowed" : "pointer",
                ...(!desabilitado && !s.open && { hover: { borderColor: cor.borderHover } }),
                ...(!desabilitado && { focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento } }),
              },
              "Select.gatilho",
            )
          }
        >
          <Primitivo.Value placeholder={placeholder} style={estilo({ flexGrow: 1, minWidth: 0, whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden" }, "Select.valor")} />
          <Icone nome="chevron-down" tamanho={16} cor="textMuted" />
        </Primitivo.Trigger>
        <Primitivo.Content
          sideOffset={4}
          style={estilo(
            {
              width: largura,
              maxHeight: 280,
              // Só rola quando passa de ~8 itens: a barra do GPUIX desenha a barra mesmo sem o que rolar.
              ...(itens.length > 8 && { overflowY: "scroll" as const, scrollbarColor: cor.border }),
              padding: espaco[1],
              backgroundColor: cor.raised,
              borderWidth: 1,
              borderColor: cor.border,
              borderRadius: raio.lg,
              boxShadow: sombra.shadow,
            },
            "Select.conteudo",
          )}
        >
          {itens.map((i) => (
            <Primitivo.Item
              key={i.valor}
              value={i.valor}
              disabled={i.desabilitado}
              style={(s) =>
                estilo(
                  {
                    display: "flex",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: espaco[2],
                    height: 32,
                    paddingLeft: espaco[2],
                    paddingRight: espaco[2],
                    borderRadius: raio.md,
                    // Fundo opaco: o fundo do conteúdo é `raised`, o realce é `fill2`.
                    backgroundColor: s.highlighted ? cor.fill2 : cor.raised,
                    color: s.disabled ? cor.textDisabled : cor.text,
                    fontSize: 14,
                    lineHeight: 20,
                    fontFamily: "Rubik",
                    cursor: s.disabled ? "not-allowed" : "pointer",
                  },
                  "Select.item",
                )
              }
            >
              {(s) => (
                <>
                  {i.icone && <Icone nome={i.icone} tamanho={16} cor={s.disabled ? "textDisabled" : "textMuted"} />}
                  <Texto tipo="body" cor={s.disabled ? "textDisabled" : "text"} truncar fixo e={{ flexGrow: 1, minWidth: 0 }}>{i.rotulo}</Texto>
                  {s.selected && <Icone nome="check" tamanho={16} cor="accentText" />}
                </>
              )}
            </Primitivo.Item>
          ))}
        </Primitivo.Content>
      </Primitivo.Root>
    </Coluna>
  );
}
