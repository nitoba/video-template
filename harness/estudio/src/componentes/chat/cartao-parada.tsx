// Cartão de parada (docs/harness/referencias/parada.png): aparece no chat quando o pi pede um portão. É o único lugar
// com ação principal enquanto espera você: aprovar fica em verde, pedir mudança é secundário. Mostra o que você vai
// aprovar (arquivo e hash, ou o custo) para aprovar só o que viu. Três tipos: aprovação de arquivo, confirmação e
// custo. Depois de decidido, encolhe para uma linha com quem e quando. Vencido (o arquivo mudou depois da aprovação)
// só avisa. A faixa da esquerda é a cor de aviso; o Broto de mão levantada (pose `espera`) abre o cabeçalho.
import { useState, type ReactNode } from "react";
import { Button } from "@gpuix/react/button";
import { anelDeFoco } from "../../tema/derivados";
import { cor, espaco, raio } from "../../tema/tokens";
import { estiloDeTexto } from "../base/texto";
import { estilo } from "../../tema/estilo";
import { Botao, Broto, Caixa, Coluna, Icone, Linha, Texto } from "../base";
import { BotaoDeAcao } from "./botao-de-acao";

export type EstadoDoCartaoDeParada = "pendente" | "pedindoMudanca" | "enviando";

export interface NumeroDoCusto {
  rotulo: string;
  valor: string;
}

/** O que muda de um tipo de parada para outro: o bloco de "o que você vai aprovar" e o rótulo do botão principal. */
export type TipoDeParada =
  | { tipo: "aprovacao"; arquivo: { caminho: string; hash: string }; onAbrir?: () => void }
  | { tipo: "custo"; numeros: readonly NumeroDoCusto[] }
  | { tipo: "confirmacao"; acaoExtra?: { rotulo: string; icone: string; onClick?: () => void } };

export type CartaoDeParadaProps = TipoDeParada & {
  /** A fase do vídeo que espera: "tratamento", "narração". */
  fase: string;
  titulo: string;
  descricao?: string;
  /** O botão principal, com verbo: "Aprovar tratamento", "Aprovar 1.240 créditos". */
  rotuloAprovar: string;
  /** Controlado: sem isso o cartão guarda o estado e começa em `pendente`. */
  estado?: EstadoDoCartaoDeParada;
  /** O que você escreveu em "O que mudar". */
  pedido?: string;
  onPedido?: (texto: string) => void;
  onAprovar?: () => void;
  onPedirMudanca?: () => void;
  onEnviarMudanca?: () => void;
  onCancelar?: () => void;
  /** `false` fixa o Broto no PNG (galeria e testes). */
  animar?: boolean;
  testId?: string;
};

// ---------------------------------------------------------------------------------------------------------------

/** O cartão: superfície com borda, a faixa de aviso na esquerda e o conteúdo com o recuo dela. */
function Casca({ testId, nome, topo, children }: { testId?: string; nome: string; topo: number; children: ReactNode }) {
  return (
    <div
      style={estilo(
        {
          position: "relative",
          display: "flex",
          flexDirection: "column",
          gap: 15,
          paddingTop: topo,
          paddingBottom: espaco[3],
          paddingLeft: 19,
          paddingRight: 19,
          backgroundColor: cor.surface,
          borderWidth: 1,
          borderColor: cor.border,
          borderStyle: "solid",
          borderRadius: raio.lg,
        },
        nome,
      )}
      testId={testId}
    >
      <Caixa
        e={{ position: "absolute", top: 0, bottom: 0, left: 0, width: 3, backgroundColor: cor.warnStrong, borderTopLeftRadius: raio.lg, borderBottomLeftRadius: raio.lg }}
        nome="CartaoDeParada.faixa"
      />
      {children}
    </div>
  );
}

function Titulo({ titulo, descricao }: { titulo: string; descricao?: string }) {
  return (
    <Coluna e={{ gap: 15 }} nome="CartaoDeParada.texto">
      <Texto tipo="title">{titulo}</Texto>
      {descricao && <Texto tipo="body" cor="textMuted" e={{ lineHeight: 22 }}>{descricao}</Texto>}
    </Coluna>
  );
}

const faixaDeConteudo = {
  display: "flex" as const,
  flexDirection: "row" as const,
  alignItems: "center" as const,
  gap: espaco[2],
  height: 41,
  paddingLeft: 10,
  paddingRight: espaco[2],
  backgroundColor: cor.fill1,
  borderRadius: raio.md,
};

/** "Abrir" e "Ver diferença": só texto, pequeno e apagado, que acende no hover. */
function AcaoDeTexto({ children, onClick }: { children: string; onClick?: () => void }) {
  return (
    <Button
      onClick={onClick}
      style={estilo(
        {
          display: "flex",
          alignItems: "center",
          height: 28,
          paddingLeft: espaco[2],
          paddingRight: espaco[2],
          borderRadius: raio.md,
          color: cor.textMuted,
          cursor: "pointer",
          hover: { color: cor.text, backgroundColor: cor.tintHover },
          active: { backgroundColor: cor.tintPressed },
          focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento },
        },
        "CartaoDeParada.acaoDeTexto",
      )}
    >
      <Texto tipo="small" cor="herdar" fixo>{children}</Texto>
    </Button>
  );
}

/** O arquivo que você vai aprovar: caminho em mono, o hash e "Abrir". */
function LinhaDoArquivo({ caminho, hash, onAbrir }: { caminho: string; hash: string; onAbrir?: () => void }) {
  return (
    <div style={estilo(faixaDeConteudo, "CartaoDeParada.arquivo")} testId="parada-arquivo">
      <Icone nome="file-text" tamanho={16} cor="textMuted" />
      <Texto tipo="mono" truncar e={{ flexGrow: 1, minWidth: 0 }}>{caminho}</Texto>
      <Texto tipo="mono" cor="textPlaceholder" fixo>{hash}</Texto>
      <AcaoDeTexto onClick={onAbrir}>Abrir</AcaoDeTexto>
    </div>
  );
}

function NumerosDoCusto({ numeros }: { numeros: readonly NumeroDoCusto[] }) {
  return (
    <Linha e={{ gap: espaco[6], paddingTop: 11, paddingBottom: 11, paddingLeft: espaco[3], paddingRight: espaco[3], backgroundColor: cor.fill1, borderRadius: raio.md }} nome="CartaoDeParada.custo" testId="parada-custo">
      {numeros.map((n) => (
        <Coluna key={n.rotulo}>
          <Texto tipo="small" cor="textMuted" fixo>{n.rotulo}</Texto>
          <Texto tipo="title" fixo>{n.valor}</Texto>
        </Coluna>
      ))}
    </Linha>
  );
}

function CampoDaMudanca({ valor, onMudar }: { valor: string; onMudar?: (t: string) => void }) {
  const [local, setLocal] = useState(valor);
  const atual = onMudar ? valor : local;
  return (
    <Coluna e={{ gap: 6 }} nome="CartaoDeParada.mudanca">
      <Texto tipo="small" fixo e={{ fontWeight: 500 }}>O que mudar</Texto>
      <Coluna
        e={{ minHeight: 78, paddingTop: 11, paddingBottom: 11, paddingLeft: espaco[3], paddingRight: espaco[3], backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.borderHover, borderStyle: "solid", borderRadius: raio.md }}
      >
        <textarea
          testId="parada-mudanca"
          value={atual}
          minRows={2}
          maxRows={8}
          theme={{ caret: cor.focus, text: cor.text, textFaint: cor.textPlaceholder, textMuted: cor.textMuted }}
          onChange={(e) => (onMudar ? onMudar(e.value ?? "") : setLocal(e.value ?? ""))}
          style={estilo({ ...estiloDeTexto("body"), minWidth: 0 }, "CartaoDeParada.textarea")}
        />
      </Coluna>
    </Coluna>
  );
}

function Acoes({ children }: { children: ReactNode }) {
  // O cartão separa os blocos por 15; os botões ficam 12 abaixo do bloco anterior.
  return <Linha e={{ gap: espaco[2], marginTop: -3 }} nome="CartaoDeParada.acoes">{children}</Linha>;
}

// ---------------------------------------------------------------------------------------------------------------

export function CartaoDeParada(p: CartaoDeParadaProps) {
  const [interno, setInterno] = useState<EstadoDoCartaoDeParada>("pendente");
  const estado = p.estado ?? interno;
  const mudar = (e: EstadoDoCartaoDeParada) => {
    if (p.estado === undefined) setInterno(e);
  };
  const enviando = estado === "enviando";
  const pedindo = estado === "pedindoMudanca";

  return (
    <Casca testId={p.testId} nome={`CartaoDeParada(${p.tipo}, ${estado})`} topo={15}>
      <Linha e={{ alignItems: "center", gap: espaco[2], height: 32 }} nome="CartaoDeParada.cabecalho">
        <Broto pose="espera" tamanho={32} animar={p.animar} />
        <Texto tipo="small" cor="warnText" fixo e={{ fontWeight: 500 }}>{`Parada • ${p.fase} • espera você`}</Texto>
      </Linha>
      {pedindo ? <Texto tipo="title">{p.titulo}</Texto> : <Titulo titulo={p.titulo} descricao={p.descricao} />}
      {p.tipo === "aprovacao" && <LinhaDoArquivo caminho={p.arquivo.caminho} hash={p.arquivo.hash} onAbrir={p.onAbrir} />}
      {p.tipo === "custo" && <NumerosDoCusto numeros={p.numeros} />}
      {pedindo && <CampoDaMudanca valor={p.pedido ?? ""} onMudar={p.onPedido} />}
      {pedindo ? (
        <Acoes>
          <BotaoDeAcao familia="principal" icone="send" onClick={() => (mudar("enviando"), p.onEnviarMudanca?.())}>Enviar pedido de mudança</BotaoDeAcao>
          <BotaoDeAcao familia="comBorda" onClick={() => (mudar("pendente"), p.onCancelar?.())}>Cancelar</BotaoDeAcao>
        </Acoes>
      ) : (
        <Acoes>
          <BotaoDeAcao familia="principal" icone="check" carregando={enviando} onClick={() => (mudar("enviando"), p.onAprovar?.())} testId="parada-aprovar">
            {p.rotuloAprovar}
          </BotaoDeAcao>
          {p.tipo === "confirmacao" && p.acaoExtra ? (
            <BotaoDeAcao familia="comBorda" icone={p.acaoExtra.icone} onClick={p.acaoExtra.onClick}>{p.acaoExtra.rotulo}</BotaoDeAcao>
          ) : (
            <BotaoDeAcao familia="comBorda" icone="message-square" desabilitado={enviando} onClick={() => (mudar("pedindoMudanca"), p.onPedirMudanca?.())} testId="parada-pedir-mudanca">
              Pedir mudança
            </BotaoDeAcao>
          )}
        </Acoes>
      )}
    </Casca>
  );
}

// ---------------------------------------------------------------------------------------------------------------

export type DecisaoDaParada = "aprovado" | "mudanca" | "terminal";

const DECISAO: Record<DecisaoDaParada, { icone: string; cor: "accentText" | "textMuted" }> = {
  aprovado: { icone: "circle-check", cor: "accentText" },
  mudanca: { icone: "message-square", cor: "textMuted" },
  terminal: { icone: "square-terminal", cor: "textMuted" },
};

export interface ParadaDecididaProps {
  decisao: DecisaoDaParada;
  /** "Tratamento aprovado por você", "Você pediu mudança no tratamento", "Tratamento aprovado no terminal". */
  texto: string;
  /** "14h40". */
  quando: string;
  /** O número do pedido, em "pedido 6". */
  pedido: number;
  testId?: string;
}

/** O cartão já decidido, encolhido a uma linha. */
export function ParadaDecidida({ decisao, texto, quando, pedido, testId }: ParadaDecididaProps) {
  const d = DECISAO[decisao];
  return (
    <Linha
      e={{ alignItems: "center", gap: espaco[2], height: 36, paddingLeft: espaco[3], paddingRight: espaco[3], borderWidth: 1, borderColor: cor.border, borderStyle: "solid", borderRadius: raio.lg }}
      nome={`ParadaDecidida(${decisao})`}
      testId={testId}
    >
      <Icone nome={d.icone} tamanho={16} cor={d.cor} />
      <Texto tipo="body" truncar e={{ flexGrow: 1, minWidth: 0 }}>{texto}</Texto>
      <Texto tipo="mono" cor="textPlaceholder" fixo>{[quando, `pedido ${pedido}`].filter((p) => p !== "").join(" · ")}</Texto>
    </Linha>
  );
}

export interface ParadaVencidaProps {
  fase: string;
  titulo: string;
  descricao: string;
  arquivo: string;
  /** O hash que você aprovou e o de agora. */
  aprovado: string;
  agora: string;
  onVerDiferenca?: () => void;
  onPedirNova?: () => void;
  onIgnorar?: () => void;
  testId?: string;
}

/** Aprovação vencida: o arquivo mudou depois de aprovado. Só avisa, nada é bloqueado. */
export function ParadaVencida(p: ParadaVencidaProps) {
  return (
    <Casca testId={p.testId} nome="ParadaVencida" topo={12}>
      <Linha e={{ alignItems: "center", gap: espaco[2], height: 16 }} nome="ParadaVencida.cabecalho">
        <Icone nome="triangle-alert" tamanho={16} cor="textMuted" />
        <Texto tipo="small" cor="textMuted" fixo e={{ fontWeight: 500 }}>{`Aviso • ${p.fase}`}</Texto>
      </Linha>
      <Titulo titulo={p.titulo} descricao={p.descricao} />
      <div style={estilo(faixaDeConteudo, "ParadaVencida.diferenca")} testId="parada-diferenca">
        <Icone nome="git-compare" tamanho={16} cor="textMuted" />
        <Texto tipo="mono" truncar e={{ flexGrow: 1, minWidth: 0 }}>{`${p.arquivo} · aprovado ${p.aprovado} → agora ${p.agora}`}</Texto>
        <AcaoDeTexto onClick={p.onVerDiferenca}>Ver diferença</AcaoDeTexto>
      </div>
      <Acoes>
        <BotaoDeAcao familia="comBorda" icone="rotate-ccw" onClick={p.onPedirNova}>Pedir nova aprovação</BotaoDeAcao>
        <BotaoDeAcao familia="comBorda" onClick={p.onIgnorar}>Ignorar</BotaoDeAcao>
      </Acoes>
    </Casca>
  );
}
