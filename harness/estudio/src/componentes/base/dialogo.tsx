// Diálogo modal sobre o primitivo do GPUIX: camada de janela inteira, foco preso dentro, Escape fecha, fundo `overlay`
// (alfa fixo, sem desfoque). `CartaoDeDialogo` é só a superfície, para mostrar na galeria sem cobrir a janela.
import type { ReactNode } from "react";
import * as Primitivo from "@gpuix/react/dialog";
import { cor, espaco, raio, sombra } from "../../tema/tokens";
import { estilo } from "../../tema/estilo";
import { Coluna, Linha } from "./caixa";
import { Texto } from "./texto";

export interface CartaoDeDialogoProps {
  titulo: string;
  descricao?: string;
  /** Os botões, alinhados à direita. A ação principal por último. */
  acoes?: ReactNode;
  largura?: number;
  children?: ReactNode;
}

const estiloDoCartao = (largura: number) =>
  estilo(
    {
      width: largura,
      display: "flex",
      flexDirection: "column",
      gap: espaco[4],
      padding: espaco[6],
      backgroundColor: cor.raised,
      borderWidth: 1,
      borderColor: cor.border,
      borderRadius: raio.xl,
      boxShadow: sombra.shadowStrong,
    },
    "Dialogo",
  );

function Corpo({ titulo, descricao, acoes, children, comPrimitivos }: CartaoDeDialogoProps & { comPrimitivos: boolean }) {
  const Titulo = comPrimitivos ? Primitivo.Title : "div";
  const Descricao = comPrimitivos ? Primitivo.Description : "div";
  return (
    <>
      <Coluna e={{ gap: espaco[2] }}>
        <Titulo>
          <Texto tipo="title">{titulo}</Texto>
        </Titulo>
        {descricao && (
          <Descricao>
            <Texto tipo="body" cor="textMuted">{descricao}</Texto>
          </Descricao>
        )}
      </Coluna>
      {children}
      {acoes && <Linha e={{ justifyContent: "end", gap: espaco[2], paddingTop: espaco[2] }}>{acoes}</Linha>}
    </>
  );
}

/** A superfície do diálogo, sem camada: é o que a galeria mostra. */
export function CartaoDeDialogo({ largura = 480, ...resto }: CartaoDeDialogoProps) {
  return (
    <div style={estiloDoCartao(largura)}>
      <Corpo {...resto} comPrimitivos={false} />
    </div>
  );
}

export interface DialogoProps extends CartaoDeDialogoProps {
  aberto: boolean;
  onMudar: (aberto: boolean) => void;
  /** Impede que o clique no fundo feche (diálogo com formulário a meio). */
  prenderCliqueNoFundo?: boolean;
}

export function Dialogo({ aberto, onMudar, prenderCliqueNoFundo, largura = 480, ...resto }: DialogoProps) {
  return (
    <Primitivo.Root open={aberto} onOpenChange={onMudar} disablePointerDismissal={prenderCliqueNoFundo}>
      <Primitivo.Portal>
        <Primitivo.Backdrop style={estilo({ backgroundColor: cor.overlay }, "Dialogo.fundo")} />
        <Primitivo.Popup style={estiloDoCartao(largura)}>
          <Corpo {...resto} comPrimitivos />
        </Primitivo.Popup>
      </Primitivo.Portal>
    </Primitivo.Root>
  );
}

/** Botão que fecha o diálogo. Use dentro de `acoes`, no lugar de um Botao com onClick, para o foco voltar ao gatilho. */
export const FecharDialogo = Primitivo.Close;
