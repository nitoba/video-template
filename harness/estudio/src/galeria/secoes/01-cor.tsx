import { cor, espaco, raio, type NomeCor } from "../../tema/tokens";
import { Caixa, Coluna } from "../../componentes/base/caixa";
import { Texto } from "../../componentes/base/texto";
import { definirSecao } from "../secao";
import { GRUPOS_DE_COR } from "../grupos-de-cor";
import { Amostra, Bloco, Grade, Pagina } from "../kit";

const hex = (papel: NomeCor) => cor[papel];

export default definirSecao({
  id: "cor",
  titulo: "Cor",
  grupo: "Fundações",
  ordem: 10,
  descricao: "Os papéis de cor de tokens.json. Todo componente usa estes papéis, nunca um hex solto.",
  largura: 1456,
  altura: 1456,
  Conteudo: () => (
    <Pagina
      titulo="Cor"
      descricao="Neutros verde-noite: derivados do verde da Agrotrace com quase nenhuma saturação, para o escuro não ser o zinc de template. O verde vivo é só acento: a ação principal, a fase atual e o que foi aprovado. Âmbar é parada (espera você); vermelho é falha; azul é o agente trabalhando. Todo componente usa estes papéis, nunca um hex solto."
    >
      {GRUPOS_DE_COR.map((g) => (
        <Bloco key={g.titulo} titulo={g.titulo} descricao={g.descricao}>
          <Grade gap={espaco[4]}>
            {g.papeis.map((p) => (
              <Amostra key={p} papel={p.replace(/[A-Z0-9]/g, (c) => (/\d/.test(c) ? `-${c}` : `-${c.toLowerCase()}`))} valor={hex(p)} />
            ))}
          </Grade>
        </Bloco>
      ))}
      <Bloco titulo="Aplicado" descricao="Superfície, borda de 1 px e texto de apoio: a profundidade vem da superfície e da borda, não de sombra.">
        <Coluna e={{ width: 430, gap: espaco[2], padding: espaco[4], backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg }}>
          <Texto tipo="title">Prova de 15 a 20 s</Texto>
          <Texto tipo="mono" cor="textMuted">render · 18,7 s · 560 quadros</Texto>
          <Caixa e={{ padding: espaco[2], backgroundColor: cor.fill1, borderRadius: raio.md }}>
            <Texto tipo="body" cor="textPlaceholder">Escreva para o pi…</Texto>
          </Caixa>
        </Coluna>
      </Bloco>
    </Pagina>
  ),
});
