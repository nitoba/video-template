// CampoTexto e AreaTexto: o <input> e o <textarea> nativos do GPUIX (caret, seleção, IME, clipboard) dentro de uma
// moldura desenhada por nós. Regras do quadro de interação: borda `border`, no hover só a borda clareia, no foco a
// borda vira a cor de foco, erro pede borda de perigo e a mensagem embaixo. O <input> não tem padding próprio: o
// padding fica na moldura.
import { useState, type ReactNode } from "react";
import { cor, raio, espaco } from "../../tema/tokens";
import { alturaDeControle } from "../../tema/derivados";
import { estilo, type Estilo } from "../../tema/estilo";
import { Coluna } from "./caixa";
import { Icone, type NomeIcone } from "./icone";
import { estiloDeTexto, Texto } from "./texto";

export type EstadoDeCampo = "hover" | "foco";

interface ComumProps {
  valor: string;
  onMudar?: (valor: string) => void;
  placeholder?: string;
  /** Mensagem de erro: diz o que aconteceu e o que fazer. Pinta a borda de perigo. */
  erro?: string;
  desabilitado?: boolean;
  somenteLeitura?: boolean;
  /** Rótulo acima do campo. */
  rotulo?: string;
  /** Texto de ajuda abaixo do campo (some quando há erro). */
  ajuda?: string;
  largura?: number | `${number}%`;
  forcar?: EstadoDeCampo;
  testId?: string;
}

export interface CampoTextoProps extends ComumProps {
  icone?: NomeIcone;
  onEnviar?: (valor: string) => void;
  /** Ao lado direito, dentro da moldura (um botão pequeno, um atalho). */
  fim?: ReactNode;
  /** Timecode, caminho, id: troca a fonte para a monoespaçada. */
  mono?: boolean;
}

export interface AreaTextoProps extends ComumProps {
  /** Altura mínima e máxima em linhas (o composer vai de 1 a 8). */
  linhasMin?: number;
  linhasMax?: number;
  onEnviar?: (valor: string) => void;
}

function molduraDoCampo(estado: "normal" | "hover" | "foco", erro: boolean, desabilitado: boolean): Estilo {
  const borda = erro ? cor.dangerStrong : estado === "foco" ? cor.focus : estado === "hover" ? cor.borderHover : cor.border;
  return {
    display: "flex",
    flexDirection: "row",
    alignItems: "center",
    gap: espaco[2],
    backgroundColor: desabilitado ? cor.surface : cor.fill1,
    borderWidth: 1,
    borderColor: borda,
    borderStyle: "solid",
    borderRadius: raio.md,
    paddingLeft: espaco[3],
    paddingRight: espaco[3],
    opacity: desabilitado ? 0.6 : 1,
    cursor: desabilitado ? "not-allowed" : "text",
  };
}

function useFoco(forcar?: EstadoDeCampo) {
  const [focado, setFocado] = useState(false);
  return {
    estado: (forcar ?? (focado ? "foco" : "normal")) as "normal" | "hover" | "foco",
    props: { onFocus: () => setFocado(true), onBlur: () => setFocado(false) },
  };
}

function Rodape({ erro, ajuda }: { erro?: string; ajuda?: string }) {
  if (erro) return <Texto tipo="small" cor="dangerText">{erro}</Texto>;
  if (ajuda) return <Texto tipo="small" cor="textMuted">{ajuda}</Texto>;
  return null;
}

function Envoltorio({ rotulo, largura, erro, ajuda, children }: Pick<ComumProps, "rotulo" | "largura" | "erro" | "ajuda"> & { children: ReactNode }) {
  return (
    <Coluna e={{ gap: espaco[1], ...(largura !== undefined && { width: largura }) }} nome="Campo">
      {rotulo && <Texto tipo="small" cor="textMuted" fixo>{rotulo}</Texto>}
      {children}
      <Rodape erro={erro} ajuda={ajuda} />
    </Coluna>
  );
}

const temaDoCampo = { caret: cor.focus, text: cor.text, textFaint: cor.textPlaceholder, textMuted: cor.textMuted } as const;

export function CampoTexto({ valor, onMudar, placeholder, erro, desabilitado, somenteLeitura, rotulo, ajuda, largura, forcar, testId, icone, onEnviar, fim, mono }: CampoTextoProps) {
  const foco = useFoco(forcar);
  const hover = forcar === "hover";
  return (
    <Envoltorio rotulo={rotulo} largura={largura} erro={erro} ajuda={ajuda}>
      <div
        style={estilo(
          {
            ...molduraDoCampo(hover ? "hover" : foco.estado, erro !== undefined, desabilitado === true),
            height: alturaDeControle.md,
            ...(!desabilitado && !erro && foco.estado === "normal" && !hover && { hover: { borderColor: cor.borderHover } }),
          },
          "CampoTexto.moldura",
        )}
      >
        {icone && <Icone nome={icone} tamanho={16} cor="textMuted" />}
        <input
          {...foco.props}
          testId={testId}
          value={valor}
          placeholder={placeholder}
          readOnly={somenteLeitura || desabilitado}
          theme={temaDoCampo}
          onChange={(e) => onMudar?.(e.value ?? "")}
          onSubmit={() => onEnviar?.(valor)}
          style={estilo({ ...estiloDeTexto(mono ? "mono" : "body"), flexGrow: 1, minWidth: 0, ...(mono && { fontSize: 13 }) }, "CampoTexto.input")}
        />
        {fim}
      </div>
    </Envoltorio>
  );
}

export function AreaTexto({ valor, onMudar, placeholder, erro, desabilitado, somenteLeitura, rotulo, ajuda, largura, forcar, testId, linhasMin = 3, linhasMax = 8, onEnviar }: AreaTextoProps) {
  const foco = useFoco(forcar);
  const hover = forcar === "hover";
  return (
    <Envoltorio rotulo={rotulo} largura={largura} erro={erro} ajuda={ajuda}>
      <div
        style={estilo(
          {
            ...molduraDoCampo(hover ? "hover" : foco.estado, erro !== undefined, desabilitado === true),
            alignItems: "stretch",
            paddingTop: espaco[2],
            paddingBottom: espaco[2],
            ...(!desabilitado && !erro && foco.estado === "normal" && !hover && { hover: { borderColor: cor.borderHover } }),
          },
          "AreaTexto.moldura",
        )}
      >
        <textarea
          {...foco.props}
          testId={testId}
          value={valor}
          placeholder={placeholder}
          readOnly={somenteLeitura || desabilitado}
          minRows={linhasMin}
          maxRows={linhasMax}
          theme={temaDoCampo}
          onChange={(e) => onMudar?.(e.value ?? "")}
          onSubmit={onEnviar ? () => onEnviar(valor) : undefined}
          style={estilo({ ...estiloDeTexto("chat"), flexGrow: 1, minWidth: 0 }, "AreaTexto.textarea")}
        />
      </div>
    </Envoltorio>
  );
}
