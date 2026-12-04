// Menu de ações (o "mais ações", o menu de contexto). Camada ancorada (`FloatingLayer`) que o GPUIX pinta acima das
// listas virtuais, na pilha de camadas: Escape fecha só a de cima. Setas movem entre os itens, Enter aciona.
// Fundo opaco: o GPUIX deixa transparecer o que está atrás de uma camada translúcida.
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@gpuix/react/button";
import { DismissableLayer, useGpuixRequired } from "@gpuix/react";
import { FloatingLayer } from "@gpuix/react/floating";
import { cor, espaco, raio, sombra } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo } from "../../tema/estilo";
import { Icone, type NomeIcone } from "./icone";
import { Caixa } from "./caixa";
import { Texto } from "./texto";

export interface ItemDeMenu {
  id: string;
  rotulo: string;
  icone?: NomeIcone;
  /** Atalho em mono, à direita ("Ctrl N"). */
  atalho?: string;
  /** Uma linha de apoio embaixo do rótulo; num item desabilitado, é o motivo ("a conferência já está limpa"). O item fica mais alto. */
  detalhe?: string;
  /** Ação que apaga ou descarta: texto de perigo. */
  perigo?: boolean;
  desabilitado?: boolean;
  /** Filete antes do item. */
  separador?: boolean;
  onSelecionar?: () => void;
}

export interface MenuProps {
  itens: readonly ItemDeMenu[];
  /** Desenha o gatilho. Ligue `alternar` ao clique dele. */
  gatilho: (estado: { aberto: boolean; alternar: () => void }) => ReactNode;
  lado?: "top" | "bottom";
  alinhar?: "start" | "end";
  largura?: number;
  /** Abre já aberto (galeria e testes). */
  abertoInicial?: boolean;
}

export function Menu({ itens, gatilho, lado = "bottom", alinhar = "start", largura = 240, abertoInicial = false }: MenuProps) {
  const renderer = useGpuixRequired();
  const [aberto, setAberto] = useState(abertoInicial);
  const fechouEm = useRef(0);
  const primeiro = useRef<{ id: number } | null>(null);

  const fechar = () => {
    fechouEm.current = Date.now();
    setAberto(false);
  };
  // O clique no gatilho cai "fora" do painel e fecha antes do onClick dele: sem a guarda, o menu reabriria na hora.
  const alternar = () => {
    if (aberto) fechar();
    else if (Date.now() - fechouEm.current > 200) setAberto(true);
  };

  return (
    <div style={estilo({ position: "relative", display: "flex", flexDirection: "row" }, "Menu")}>
      {gatilho({ aberto, alternar })}
      {aberto && (
        <DismissableLayer onEscapeKeyDown={fechar} initialFocus={() => primeiro.current?.id ?? null}>
          <FloatingLayer
            side={lado}
            align={alinhar}
            sideOffset={4}
            onMouseDownOutside={fechar}
            onKeyDown={(e) => {
              if (e.key === "down") (e.preventDefault(), renderer.focusNext?.());
              if (e.key === "up") (e.preventDefault(), renderer.focusPrevious?.());
            }}
            style={estilo(
              {
                width: largura,
                padding: espaco[1],
                backgroundColor: cor.raised,
                borderWidth: 1,
                borderColor: cor.border,
                borderRadius: raio.lg,
                boxShadow: sombra.shadow,
              },
              "Menu.painel",
            )}
          >
            {itens.map((item, i) => (
              <div key={item.id} style={estilo({ display: "flex", flexDirection: "column" }, "Menu.linha")}>
                {item.separador && <Caixa e={{ height: 1, marginTop: espaco[1], marginBottom: espaco[1], backgroundColor: cor.divider }} nome="Menu.separador" />}
                <Button
                  ref={i === 0 ? (primeiro as never) : undefined}
                  disabled={item.desabilitado}
                  testId={`menu-${item.id}`}
                  onClick={() => {
                    fechar();
                    item.onSelecionar?.();
                  }}
                  style={estilo(
                    {
                      display: "flex",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: espaco[2],
                      height: item.detalhe ? 48 : 32,
                      paddingLeft: espaco[2],
                      paddingRight: espaco[2],
                      borderRadius: raio.md,
                      // Fundo opaco, o realce também.
                      backgroundColor: cor.raised,
                      cursor: item.desabilitado ? "not-allowed" : "pointer",
                      ...(!item.desabilitado && {
                        hover: { backgroundColor: cor.fill2 },
                        active: { backgroundColor: cor.fill1 },
                        focusVisible: { backgroundColor: cor.fill2, outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: -anelDeFoco.largura },
                      }),
                    },
                    "Menu.item",
                  )}
                >
                  {item.icone && <Icone nome={item.icone} tamanho={16} cor={item.desabilitado ? "textDisabled" : item.perigo ? "dangerText" : "textMuted"} />}
                  <div style={estilo({ display: "flex", flexDirection: "column", flexGrow: 1, minWidth: 0, gap: 1 }, "Menu.texto")}>
                    <Texto tipo="body" cor={item.desabilitado ? "textDisabled" : item.perigo ? "dangerText" : "text"} fixo truncar>{item.rotulo}</Texto>
                    {item.detalhe && <Texto tipo="small" cor={item.desabilitado ? "textMuted" : "textPlaceholder"} fixo truncar>{item.detalhe}</Texto>}
                  </div>
                  {item.atalho && <Texto tipo="mono" cor="textPlaceholder" fixo e={{ fontSize: 11 }}>{item.atalho}</Texto>}
                </Button>
              </div>
            ))}
          </FloatingLayer>
        </DismissableLayer>
      )}
    </div>
  );
}
