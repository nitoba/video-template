import { espaco, fonte, tipo, type NomeTipo } from "../../tema/tokens";
import { Caixa, Coluna, Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { cor } from "../../tema/tokens";
import { definirSecao } from "../secao";
import { Bloco, Pagina } from "../kit";

const AMOSTRAS: Record<NomeTipo, string> = {
  display: "Validação de atendimentos",
  title: "Prova de 15 a 20 s",
  heading: "Ferramentas desta resposta",
  chat: "Renderizei a prova e rodei o conferir: dois achados, um trecho parado em 17,5 s.",
  body: "O agente pediu a aprovação do tratamento.",
  small: "há 2 min · Opus 5.5",
  mono: "src/videos/validacao/Video.tsx:142",
  timecode: "00:04,20 · q126",
  rotulo: "Aprovar tratamento",
};

const NOMES = Object.keys(tipo) as NomeTipo[];
const ARQUIVOS = [
  ["Saira", "400 · 500 · 600 · 700", "títulos e números"],
  ["Rubik", "400 · 500 · 600", "interface e conversa"],
  ["JetBrains Mono", "400 · 500", "timecode, caminhos, ids e custos"],
] as const;

export default definirSecao({
  id: "tipografia",
  titulo: "Tipografia",
  grupo: "Fundações",
  ordem: 20,
  descricao: "Os oito estilos de texto e as fontes do Estúdio.",
  largura: 1400,
  altura: 1136,
  Conteudo: () => (
    <Pagina
      titulo="Tipografia"
      descricao="Saira para títulos e números grandes, Rubik para a interface e a conversa, JetBrains Mono para timecode, caminhos, ids e custos. Um arquivo estático por peso (o GPUIX ignora fonte variável), sem itálico, sem espaçamento entre letras e sem caixa alta por estilo."
    >
      <Coluna>
        {NOMES.map((nome) => {
          const t = tipo[nome];
          return (
            <Linha key={nome} e={{ alignItems: "center", paddingTop: espaco[4], paddingBottom: espaco[4], borderBottomWidth: 1, borderColor: cor.divider }} nome={`Tipo(${nome})`}>
              <Coluna e={{ width: 280, gap: 2 }}>
                <Texto tipo="mono" cor="accentText">{nome}</Texto>
                <Texto tipo="mono" cor="textMuted" e={{ fontSize: 11 }}>{`${t.familia} ${t.tamanho}/${t.linha} · ${t.peso}`}</Texto>
              </Coluna>
              <Texto tipo={nome}>{AMOSTRAS[nome]}</Texto>
            </Linha>
          );
        })}
      </Coluna>
      <Bloco titulo="Fontes" descricao="TTFs estáticos (OFL) em src/fontes/, registrados na partida. Peso pedido sem arquivo cai no mais próximo.">
        <Linha e={{ gap: espaco[8] }}>
          {ARQUIVOS.map(([nome, pesos, uso]) => (
            <Coluna key={nome} e={{ gap: espaco[1] }}>
              <Texto tipo="heading" e={{ fontFamily: nome === fonte.display ? fonte.display : nome }}>{nome}</Texto>
              <Texto tipo="mono" cor="textMuted">{pesos}</Texto>
              <Texto tipo="small" cor="textMuted">{uso}</Texto>
            </Coluna>
          ))}
        </Linha>
      </Bloco>
      <Bloco titulo="Como escrevemos">
        <Coluna e={{ gap: espaco[3], maxWidth: 880 }}>
          <Texto>• Português do Brasil, frases curtas, sem jargão de marketing. Público técnico: nomes de ferramenta, arquivo e evento aparecem como são.</Texto>
          <Texto>• Botão diz o que faz, com verbo: "Aprovar tratamento", "Pedir mudança", "Renderizar prova". Nunca "OK" ou "Confirmar" sozinho.</Texto>
          <Texto>• Datas 26/11, horas 14h30, tempos de vídeo 4,2 s, quadros "quadro 126", créditos inteiros (1.240 créditos).</Texto>
          <Texto>• Erro diz o que aconteceu e o que fazer: "O render terminou sem gerar out/x.mp4. Rode de novo ou veja o log."</Texto>
          <Texto>• Sem caixa alta para dar ênfase: o peso e a cor fazem esse papel.</Texto>
        </Coluna>
      </Bloco>
      <Caixa e={{ height: espaco[4] }} />
    </Pagina>
  ),
});
