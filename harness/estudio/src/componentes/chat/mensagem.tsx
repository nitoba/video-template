// Mensagem do chat (docs/harness/referencias/mensagem.png): texto corrido, sem balão. O autor marca quem fala.
// As suas ganham uma faixa fill-1; as do pi ficam no chão da coluna e só ganham um véu no hover. Copiar, editar e
// repetir aparecem no hover numa barra sobreposta (absoluta), então o layout não muda. Enquanto o pi escreve, um
// cursor de bloco fecha o texto, que já chega na cor final. Erro e parada ficam na própria mensagem.
import { useState, type ReactNode } from "react";
import { Button } from "@gpuix/react/button";
import { cor, espaco, raio } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estiloDeTexto } from "../base/texto";
import { estilo } from "../../tema/estilo";
import { Botao, Broto, Caixa, Coluna, Icone, Linha, Texto, type PoseDoBroto } from "../base";

export type ParteDaMensagem =
  | { tipo: "texto"; texto: string }
  | { tipo: "codigo"; linguagem: string; codigo: string };

export type EstadoDaMensagemDoPi = "escrevendo" | "concluida" | "erro" | "parada";

interface ComumProps {
  hora: string;
  /** Um texto, ou partes em ordem (texto e blocos de código). */
  conteudo: string | readonly ParteDaMensagem[];
  /** Desenha o hover sem o mouse (galeria e testes). */
  forcarHover?: boolean;
  onCopiar?: () => void;
  testId?: string;
}

export interface MensagemDoUsuarioProps extends ComumProps {
  autor: "voce";
  /** A letra no círculo (a inicial de quem usa o app). */
  inicial?: string;
  editando?: boolean;
  /** O texto do campo enquanto edita. */
  rascunho?: string;
  onRascunho?: (texto: string) => void;
  onEditar?: () => void;
  onCancelar?: () => void;
  onReenviar?: () => void;
}

export interface MensagemDoPiProps extends ComumProps {
  autor: "pi";
  modelo: string;
  /** "2.140 tokens": só na mensagem concluída. */
  tokens?: string;
  estado?: EstadoDaMensagemDoPi;
  /** O que aconteceu, quando `estado` é `erro`. */
  erro?: string;
  /** "14h32": quando você parou o pi, quando `estado` é `parada`. */
  paradaAs?: string;
  onTentarDeNovo?: () => void;
  onRepetir?: () => void;
  /** `false` fixa o avatar no PNG (galeria e testes). */
  animar?: boolean;
}

export type MensagemProps = MensagemDoUsuarioProps | MensagemDoPiProps;

/** A pose do Broto no avatar de cada estado da mensagem do pi. */
export const POSE_POR_ESTADO: Record<EstadoDaMensagemDoPi, PoseDoBroto> = {
  escrevendo: "pensando",
  concluida: "ocioso",
  erro: "falhou",
  parada: "ocioso",
};

const partesDe = (conteudo: string | readonly ParteDaMensagem[]): readonly ParteDaMensagem[] =>
  typeof conteudo === "string" ? [{ tipo: "texto", texto: conteudo }] : conteudo;

// ---------------------------------------------------------------------------------------------------------------

function Avatar({ inicial }: { inicial: string }) {
  return (
    <Caixa
      e={{ width: 22, height: 22, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: cor.fill2 }}
      nome="Mensagem.avatar"
    >
      <Texto tipo="small" fixo e={{ fontWeight: 600 }}>{inicial}</Texto>
    </Caixa>
  );
}

function Cabecalho({ avatar, nome, meta }: { avatar: ReactNode; nome: string; meta: string }) {
  return (
    <Linha e={{ alignItems: "center", gap: espaco[2], height: 22 }} nome="Mensagem.cabecalho">
      {avatar}
      <Texto tipo="rotulo" fixo e={{ fontWeight: 600 }}>{nome}</Texto>
      <Texto tipo="small" cor="textMuted" fixo>{meta}</Texto>
    </Linha>
  );
}

/** O cursor de bloco do texto que ainda chega. Vai no mesmo texto (um `<text>` aninhado quebraria a linha). */
const CURSOR = "\u00a0\u258c";

function TextoDaMensagem({ texto, cursor, cinza }: { texto: string; cursor?: boolean; cinza?: boolean }) {
  return (
    <Texto tipo="chat" cor={cinza ? "textMuted" : "text"}>
      {cursor ? texto + CURSOR : texto}
    </Texto>
  );
}

/** Bloco de código dentro da mensagem: linguagem e copiar no topo, o código em mono embaixo. */
export function BlocoDeCodigo({ linguagem, codigo, onCopiar }: { linguagem: string; codigo: string; onCopiar?: () => void }) {
  const linhas = codigo.split("\n");
  return (
    <Coluna e={{ backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderStyle: "solid", borderRadius: raio.md }} nome="Mensagem.codigo">
      <Linha e={{ alignItems: "center", justifyContent: "space-between", height: 28, paddingLeft: espaco[3], paddingRight: espaco[1], borderBottomWidth: 1, borderColor: cor.divider }}>
        <Texto tipo="mono" cor="textPlaceholder" fixo>{linguagem}</Texto>
        <Botao familia="semBorda" tamanho="sm" somenteIcone icone="copy" rotuloAcessivel="Copiar código" dica="Copiar código" onClick={onCopiar} />
      </Linha>
      <Coluna e={{ paddingTop: espaco[2], paddingBottom: espaco[2], paddingLeft: espaco[3], paddingRight: espaco[3] }}>
        {linhas.map((l, i) => (
          <Texto key={i} tipo="mono" e={{ fontSize: 13, lineHeight: 20 }}>{l === "" ? " " : l}</Texto>
        ))}
      </Coluna>
    </Coluna>
  );
}

function Corpo({ conteudo, cursor, cinza, onCopiar }: { conteudo: string | readonly ParteDaMensagem[]; cursor?: boolean; cinza?: boolean; onCopiar?: () => void }) {
  const partes = partesDe(conteudo);
  return (
    <Coluna e={{ gap: espaco[2] }} nome="Mensagem.corpo">
      {partes.map((p, i) =>
        p.tipo === "texto" ? (
          <TextoDaMensagem key={i} texto={p.texto} cinza={cinza} cursor={cursor && i === partes.length - 1} />
        ) : (
          <BlocoDeCodigo key={i} linguagem={p.linguagem} codigo={p.codigo} onCopiar={onCopiar} />
        ),
      )}
    </Coluna>
  );
}

/** A barra de ações do hover, no canto de cima à direita. Absoluta: não muda a altura da mensagem. */
function BarraDeAcoes({ acoes }: { acoes: ReadonlyArray<{ icone: string; rotulo: string; onClick?: () => void }> }) {
  return (
    <Linha
      e={{ position: "absolute", top: espaco[2], right: espaco[4], alignItems: "center", gap: 2, height: 30, paddingLeft: 2, paddingRight: 2, backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderStyle: "solid", borderRadius: raio.md }}
      nome="Mensagem.barra"
      testId="mensagem-acoes"
    >
      {acoes.map((a) => (
        <Botao key={a.icone} familia="semBorda" tamanho="sm" somenteIcone icone={a.icone} rotuloAcessivel={a.rotulo} dica={a.rotulo} onClick={a.onClick} />
      ))}
    </Linha>
  );
}

function useHover(forcar?: boolean) {
  const [dentro, setDentro] = useState(false);
  return { hover: forcar === true || dentro, props: { onMouseEnter: () => setDentro(true), onMouseLeave: () => setDentro(false) } };
}

// ---------------------------------------------------------------------------------------------------------------

const casca = (fundo: "transparent" | typeof cor.fill1 | typeof cor.tintHover) => ({
  position: "relative" as const,
  display: "flex" as const,
  flexDirection: "column" as const,
  gap: espaco[2],
  paddingTop: espaco[3],
  paddingBottom: espaco[3],
  paddingLeft: espaco[4],
  paddingRight: espaco[4],
  borderRadius: raio.lg,
  backgroundColor: fundo,
});

function MensagemDoUsuario(p: MensagemDoUsuarioProps) {
  const { hover, props } = useHover(p.forcarHover);
  const [local, setLocal] = useState(typeof p.conteudo === "string" ? p.conteudo : "");
  const rascunho = p.rascunho ?? local;
  const cabecalho = <Cabecalho avatar={<Avatar inicial={p.inicial ?? "n"} />} nome="você" meta={p.hora} />;

  if (p.editando) {
    return (
      <div style={estilo(casca(cor.fill1), "Mensagem(voce, editando)")} testId={p.testId}>
        {cabecalho}
        <Coluna
          e={{ backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.borderHover, borderStyle: "solid", borderRadius: raio.md, paddingTop: 10, paddingBottom: 10, paddingLeft: espaco[3], paddingRight: espaco[3] }}
          nome="Mensagem.edicao"
        >
          <textarea
            testId="mensagem-rascunho"
            value={rascunho}
            minRows={1}
            maxRows={8}
            theme={{ caret: cor.focus, text: cor.text, textFaint: cor.textPlaceholder, textMuted: cor.textMuted }}
            onChange={(e) => (p.onRascunho ? p.onRascunho(e.value ?? "") : setLocal(e.value ?? ""))}
            style={estilo({ ...estiloDeTexto("chat"), minWidth: 0 }, "Mensagem.rascunho")}
          />
          <Linha e={{ justifyContent: "end", gap: espaco[2], paddingTop: 10 }}>
            <Botao familia="semBorda" tamanho="sm" onClick={p.onCancelar}>Cancelar</Botao>
            <Botao familia="comBorda" tamanho="sm" onClick={p.onReenviar}>Reenviar</Botao>
          </Linha>
        </Coluna>
      </div>
    );
  }

  return (
    <div {...props} style={estilo(casca(cor.fill1), "Mensagem(voce)")} testId={p.testId}>
      {cabecalho}
      <Corpo conteudo={p.conteudo} onCopiar={p.onCopiar} />
      {hover && <BarraDeAcoes acoes={[{ icone: "copy", rotulo: "Copiar", onClick: p.onCopiar }, { icone: "pencil", rotulo: "Editar", onClick: p.onEditar }]} />}
    </div>
  );
}

function MensagemDoPi(p: MensagemDoPiProps) {
  const estado = p.estado ?? "concluida";
  const { hover, props } = useHover(p.forcarHover);
  const meta = [p.modelo, p.hora, p.tokens].filter(Boolean).join(" • ");
  const escrevendo = estado === "escrevendo";
  // O hover só vale com a mensagem pronta: escrevendo, a barra atrapalharia o texto que ainda chega.
  const comAcoes = hover && !escrevendo;
  return (
    <div {...props} style={estilo(casca(comAcoes ? cor.tintHover : "transparent"), `Mensagem(pi, ${estado})`)} testId={p.testId}>
      <Cabecalho avatar={<Broto pose={POSE_POR_ESTADO[estado]} tamanho={22} animar={p.animar} />} nome="pi" meta={meta} />
      <Corpo conteudo={p.conteudo} cursor={escrevendo} cinza={estado === "parada"} onCopiar={p.onCopiar} />
      {estado === "erro" && p.erro && (
        <Linha
          e={{ alignItems: "center", gap: espaco[2], paddingTop: 7, paddingBottom: 7, paddingLeft: 9, paddingRight: 11, backgroundColor: cor.dangerBg, borderRadius: raio.md }}
          nome="Mensagem.erro"
          testId="mensagem-erro"
        >
          <Icone nome="circle-alert" tamanho={16} cor="dangerText" />
          <Texto tipo="small" cor="dangerText" e={{ flexGrow: 1, minWidth: 0, fontSize: 13 }}>{p.erro}</Texto>
          <BotaoDeErro onClick={p.onTentarDeNovo}>Tentar de novo</BotaoDeErro>
        </Linha>
      )}
      {estado === "parada" && (
        <Linha e={{ alignItems: "center", gap: espaco[2] }} nome="Mensagem.parada" testId="mensagem-parada">
          <Icone nome="square" tamanho={12} cor="textMuted" />
          <Texto tipo="small" cor="textMuted">{p.paradaAs ? `Parado por você às ${p.paradaAs}` : "Parado por você"}</Texto>
        </Linha>
      )}
      {comAcoes && <BarraDeAcoes acoes={[{ icone: "copy", rotulo: "Copiar", onClick: p.onCopiar }, { icone: "rotate-ccw", rotulo: "Repetir", onClick: p.onRepetir }]} />}
    </div>
  );
}

export function Mensagem(p: MensagemProps) {
  return p.autor === "voce" ? <MensagemDoUsuario {...p} /> : <MensagemDoPi {...p} />;
}

// O "Tentar de novo" do erro: botão pequeno com borda de perigo já em repouso (a família `perigo` da base só
// avermelha a borda no hover). Local, porque a base não tem essa variante.
function BotaoDeErro({ onClick, children }: { onClick?: () => void; children: string }) {
  return (
    <Button
      onClick={onClick}
      testId="tentar-de-novo"
      style={estilo(
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          height: 28,
          paddingLeft: espaco[2],
          paddingRight: espaco[2],
          flexShrink: 0,
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: cor.dangerStrong,
          borderRadius: raio.md,
          color: cor.dangerText,
          cursor: "pointer",
          hover: { backgroundColor: cor.dangerBg },
          active: { backgroundColor: cor.dangerBg },
          focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento },
        },
        "BotaoDeErro",
      )}
    >
      <Texto tipo="small" cor="herdar" fixo e={{ fontWeight: 500 }}>{children}</Texto>
    </Button>
  );
}
