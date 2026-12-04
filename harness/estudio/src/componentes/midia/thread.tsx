// A thread de um comentário preso no quadro (player.png, "comentário preso no ponto"): o chip do alvo
// (arquivo:linha · <Componente> · quadro · marco), as mensagens, o campo de resposta e Resolver. Sem mensagens é o
// comentário novo: o campo vira "Escreva o comentário" e o botão, "Comentar".
import { useState } from "react";
import { cor, espaco, raio, sombra } from "../../tema/tokens";
import { estilo } from "../../tema/estilo";
import { Botao } from "../base/botao";
import { Coluna, Linha } from "../base/caixa";
import { estiloDeTexto, Texto } from "../base/texto";
import { Tag } from "../base/tag";
import type { MensagemDeThread } from "./tipos";

export interface ThreadDeComentarioProps {
  /** O texto do chip do alvo, pronto (`rotuloDoAlvo`). */
  alvo: string;
  mensagens: MensagemDeThread[];
  resolvido?: boolean;
  largura?: number;
  /** Texto de partida do campo (a galeria). */
  rascunho?: string;
  onEnviar?: (texto: string) => void;
  onResolver?: () => void;
  onReabrir?: () => void;
}

function Mensagem({ m }: { m: MensagemDeThread }) {
  const quem = m.autor === "voce" ? "você" : "pi";
  const detalhe = [m.situacao, m.hora].filter(Boolean).join(" ");
  return (
    <Coluna e={{ gap: 2 }}>
      <Texto tipo="small" cor="textMuted">{`${quem} • ${detalhe}`}</Texto>
      <Texto tipo="body">{m.texto}</Texto>
    </Coluna>
  );
}

export function ThreadDeComentario({ alvo, mensagens, resolvido, largura = 360, rascunho = "", onEnviar, onResolver, onReabrir }: ThreadDeComentarioProps) {
  const [texto, setTexto] = useState(rascunho);
  const novo = mensagens.length === 0;
  const enviar = () => {
    if (texto.trim() === "") return;
    onEnviar?.(texto.trim());
    setTexto("");
  };
  return (
    <Coluna
      testId="thread-do-comentario"
      e={{ width: largura, gap: espaco[3], padding: espaco[3], backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg, boxShadow: sombra.shadow }}
      nome="ThreadDeComentario"
    >
      <Linha>
        <Tag mono icone="code-xml">{alvo}</Tag>
      </Linha>
      {mensagens.map((m) => (
        <Mensagem key={m.id} m={m} />
      ))}
      <Linha e={{ alignItems: "center", gap: espaco[2] }}>
        <div
          style={estilo(
            { display: "flex", flexDirection: "row", alignItems: "center", flexGrow: 1, minWidth: 0, height: 28, paddingLeft: espaco[3], paddingRight: espaco[3], backgroundColor: cor.fill1, borderRadius: raio.md },
            "Thread.campo",
          )}
        >
          <input
            testId="thread-resposta"
            value={texto}
            placeholder={novo ? "Escreva o comentário…" : "Responder…"}
            theme={{ caret: cor.focus, text: cor.text, textFaint: cor.textPlaceholder, textMuted: cor.textMuted }}
            onChange={(e) => setTexto(e.value ?? "")}
            onSubmit={enviar}
            style={estilo({ ...estiloDeTexto("body"), flexGrow: 1, minWidth: 0 }, "Thread.input")}
          />
        </div>
        {novo ? (
          <Botao familia="principal" tamanho="sm" onClick={enviar}>Comentar</Botao>
        ) : resolvido ? (
          <Botao familia="comBorda" tamanho="sm" icone="rotate-ccw" onClick={onReabrir}>Reabrir</Botao>
        ) : (
          <Botao familia="comBorda" tamanho="sm" icone="check" onClick={onResolver}>Resolver</Botao>
        )}
      </Linha>
    </Coluna>
  );
}
