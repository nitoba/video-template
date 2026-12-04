import { cor, espaco, layout, movimento, raio, sombra, type NomeEspaco, type NomeRaio } from "../../tema/tokens";
import { Caixa, Coluna, Linha } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { definirSecao } from "../secao";
import { Bloco, Celula, Pagina } from "../kit";

const ESPACOS = Object.keys(espaco).map(Number) as NomeEspaco[];
const RAIOS = Object.keys(raio) as NomeRaio[];

function TabelaDeDois({ linhas }: { linhas: readonly (readonly [string, string, string?])[] }) {
  return (
    <Coluna e={{ width: 560 }} nome="Tabela">
      {linhas.map(([a, b, c]) => (
        <Linha key={a} e={{ alignItems: "center", height: 36, borderBottomWidth: 1, borderColor: cor.divider }}>
          <Texto tipo="body" e={{ width: 170 }}>{a}</Texto>
          <Texto tipo="mono" cor="textMuted" e={{ width: c ? 130 : 340 }}>{b}</Texto>
          {c && <Texto tipo="small" cor="textMuted">{c}</Texto>}
        </Linha>
      ))}
    </Coluna>
  );
}

export default definirSecao({
  id: "espaco-raio-sombra",
  titulo: "Espaço, raio e sombra",
  grupo: "Fundações",
  ordem: 30,
  descricao: "Escala de 4 px, quatro raios, duas sombras, layout e movimento.",
  largura: 1400,
  altura: 720,
  Conteudo: () => (
    <Pagina titulo="Espaço, raio e sombra">
      <Linha e={{ gap: 64 }}>
        <Bloco largura={240} titulo="Espaço" descricao="Base de 4 px. Só estes valores.">
          <Coluna e={{ gap: espaco[3] }}>
            {ESPACOS.map((n) => (
              <Linha key={n} e={{ alignItems: "center", gap: espaco[3] }}>
                <Texto tipo="mono" cor="textMuted" e={{ width: 64 }}>{`space-${n}`}</Texto>
                <Caixa e={{ width: espaco[n], height: 10, backgroundColor: cor.accentBorder, borderRadius: 2 }} />
                <Texto tipo="mono" cor="textMuted">{`${espaco[n]} px`}</Texto>
              </Linha>
            ))}
          </Coluna>
        </Bloco>
        <Bloco largura={440} titulo="Raio" descricao="4 em chips e badges, 6 em botões e campos, 8 em painéis e cartões, 12 em diálogos. Imagem com canto arredondado leva o raio na própria imagem.">
          <Linha e={{ gap: espaco[4] }}>
            {RAIOS.map((n) => (
              <Celula key={n} legenda={`radius-${n} · ${raio[n]}`}>
                <Caixa e={{ width: 84, height: 60, backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderRadius: raio[n] }} />
              </Celula>
            ))}
          </Linha>
        </Bloco>
        <Bloco largura={400} titulo="Sombra" descricao="Só no que flutua, em duas forças: shadow para menu, popover e tooltip; shadow-strong para diálogo. Profundidade, no resto, vem de superfície e borda de 1 px.">
          <Linha e={{ gap: espaco[8], paddingTop: espaco[2] }}>
            <Celula legenda="shadow">
              <Caixa e={{ width: 140, height: 84, backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg, boxShadow: sombra.shadow }} />
            </Celula>
            <Celula legenda="shadow-strong">
              <Caixa e={{ width: 140, height: 84, backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderRadius: raio.xl, boxShadow: sombra.shadowStrong }} />
            </Celula>
          </Linha>
        </Bloco>
      </Linha>
      <Linha e={{ gap: 64 }}>
        <Bloco largura={600} titulo="Layout" descricao="Janela mínima 1280×800. Colunas irmãs, cada uma com a sua rolagem, nunca uma dentro da outra.">
          <TabelaDeDois
            linhas={[
              ["barra do topo", `${layout.topo} px`],
              ["lateral de vídeos", `${layout.lateral} px (recolhida: ${layout.lateralRecolhida})`],
              ["coluna do chat", `${layout.chat[0]} a ${layout.chat[1]} px, centrada`],
              ["painel do vídeo", `${layout.painel[0]} a ${layout.painel[1]} px, redimensionável`],
              ["composer", "altura de 1 a 8 linhas"],
            ]}
          />
        </Bloco>
        <Bloco largura={600} titulo="Movimento" descricao="Curto e com propósito. Só opacidade, tamanho, posição e raio (sem rotação, escala nem spring). O hover muda na hora. Abrir é mais lento que fechar. Com redução de movimento, tudo vira corte seco.">
          <TabelaDeDois
            linhas={[
              [`quick · ${movimento.quick} ms`, "pressionar", "aparecer tooltip, fechar menu"],
              [`fast · ${movimento.fast} ms`, "abrir menu", "popover, recolher ferramenta"],
              [`medium · ${movimento.medium} ms`, "abrir painel", "diálogo, entrar item no feed"],
              ["curva", `ease-out (${movimento.curva.join(", ")})`],
            ]}
          />
        </Bloco>
      </Linha>
    </Pagina>
  ),
});
