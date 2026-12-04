import { espaco, tipo, type NomeCor, type NomeTipo } from "../../tema/tokens";
import { Coluna, Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

const PAPEIS: NomeCor[] = ["text", "textMuted", "textPlaceholder", "textDisabled", "accentText", "successText", "warnText", "dangerText", "infoText"];
const NOMES = Object.keys(tipo) as NomeTipo[];

export default definirSecao({
  id: "texto",
  titulo: "Texto",
  grupo: "Primitivas",
  ordem: 10,
  descricao: "Os oito estilos de tokens.json mais o rótulo de controle, em cada papel de cor.",
  largura: 1200,
  altura: 880,
  Conteudo: () => (
    <Pagina titulo="Texto" descricao="Um <text> com fonte, tamanho, linha e peso de um estilo de tokens. A cor é um papel (`cor`), nunca um hex. Sem itálico, sem espaçamento entre letras e sem caixa alta: o peso e a cor dão a ênfase.">
      <Bloco titulo="Estilos" descricao="`rotulo` (Rubik 13/16, peso 500) é o único acréscimo aos oito de tokens.json: é o texto de botão, chip e aba, medido no quadro de interação.">
        <Coluna e={{ gap: espaco[3] }}>
          {[...NOMES, "rotulo" as const].map((n) => (
            <Linha key={n} e={{ alignItems: "center", gap: espaco[4] }}>
              <Texto tipo="mono" cor="textMuted" e={{ width: 90 }}>{n}</Texto>
              <Texto tipo={n}>{n === "timecode" ? "00:04,20 · q126" : n === "mono" ? "src/videos/validacao/Video.tsx:142" : "Prova de 15 a 20 s, 560 quadros"}</Texto>
            </Linha>
          ))}
        </Coluna>
      </Bloco>
      <Bloco titulo="Papéis de cor">
        <Linha e={{ flexWrap: "wrap", gap: espaco[6] }}>
          {PAPEIS.map((p) => (
            <Celula key={p} legenda={p}>
              <Texto tipo="heading" cor={p}>Aprovar tratamento</Texto>
            </Celula>
          ))}
        </Linha>
      </Bloco>
      <Bloco titulo="Truncar e alinhar" descricao="`truncar` põe uma linha só com reticências (precisa de largura). Várias linhas cortam seco: não use lineClamp para texto que o usuário precisa ler.">
        <Linha e={{ gap: espaco[6] }}>
          <Celula legenda="truncar" largura={220}>
            <Texto truncar e={{ width: 220 }}>out/validacao-de-atendimentos-2/prova-direcao.mp4</Texto>
          </Celula>
          <Celula legenda="alinhar center" largura={220}>
            <Texto alinhar="center" e={{ width: 220 }}>Centralizado</Texto>
          </Celula>
          <Celula legenda="sublinhado" largura={220}>
            <Texto sublinhado cor="accentText">Abrir tratamento.md</Texto>
          </Celula>
        </Linha>
      </Bloco>
    </Pagina>
  ),
});
