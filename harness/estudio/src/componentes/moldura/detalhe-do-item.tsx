// Detalhe de um item do feed (docs/harness/referencias/detalhe_revisao.png e o quadro 6.2 do estudio.pen). Substitui só
// a lista do feed e mantém o player em cima (painel de 420 px): "Feed" volta, o título diz qual item e o corpo muda
// com o tipo: revisão (achados com gravidade e situação), conferência (achados com a resposta do pi), folha (grade de
// quadros), tratamento (o texto aprovado, "Abrir grande") e tela (a imagem e o que foi abreviado). Fora do caminho
// feliz: carregando (esqueleto), arquivo que sumiu, item de um render antigo e revisão ainda rodando. Com mais de oito
// achados a revisão agrupa por gravidade e recolhe os resolvidos. O componente não rola: quem rola é o painel.
import { useState } from "react";
import { Button } from "@gpuix/react/button";
import { cor, espaco, raio, type NomeCor } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo, type Cor } from "../../tema/estilo";
import type {
  AchadoDeConferencia,
  AchadoDeRevisao,
  Abreviacao,
  ConteudoDoDetalhe,
  DetalheDoItemDados,
  Gravidade,
  QuadroDaFolha,
  SecaoDoTratamento,
  SituacaoDoAchado,
} from "../../dados/moldura";
import { Caixa, Coluna, Linha } from "../base/caixa";
import { Icone, type NomeIcone } from "../base/icone";
import { Indicador } from "../base/indicador";
import { LIMITE_PARA_AGRUPAR, agruparAchados, contagemPorGravidade, lugarDoAchado, rotuloDoQuadro, ROTULO_DA_GRAVIDADE, type GrupoDeAchados } from "./logica";
import { Acao, Miniatura, Selo, TextoPx, type TomDoSelo } from "./pecas";

const anel = { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento } as const;

export interface DetalheDoItemProps {
  dados: DetalheDoItemDados;
  onVoltar?: () => void;
  /** Só no tratamento: abre o texto inteiro num diálogo. */
  onAbrirGrande?: () => void;
  /** Clicar num achado leva o vídeo ao quadro dele. */
  onAchado?: (id: string) => void;
  onVerRenderAtual?: () => void;
  onPedirRevisao?: () => void;
  /** Grupos de achados abertos ao entrar (só vale com mais de oito achados). Padrão: só a gravidade alta. */
  gruposAbertos?: readonly string[];
}

export function DetalheDoItem({ dados, onVoltar, onAbrirGrande, onAchado, onVerRenderAtual, onPedirRevisao, gruposAbertos = ["alta"] }: DetalheDoItemProps) {
  const pronto = dados.situacao.tipo === "pronto" ? dados.situacao.conteudo : undefined;
  const veredito = pronto?.tipo === "revisao" ? pronto.veredito : undefined;
  return (
    <Coluna e={{ width: "100%", gap: espaco[3] }} nome="DetalheDoItem" testId="detalhe-do-item">
      <Linha e={{ alignItems: "center", justifyContent: "space-between", height: 28 }} nome="DetalheDoItem.cabeca">
        <Acao rotulo="Feed" icone="arrow-left" onClick={onVoltar} testId="detalhe-voltar" />
        {veredito && <Selo tom={veredito === "entregar" ? "sucesso" : "aviso"} variante="cabeca">{veredito}</Selo>}
        {pronto?.tipo === "tratamento" && <Acao rotulo="Abrir grande" icone="maximize-2" comBorda onClick={onAbrirGrande} testId="detalhe-abrir-grande" />}
      </Linha>
      <Coluna e={{ gap: espaco[1] }} nome="DetalheDoItem.titulo">
        <TextoPx tamanho={17} linha={27} familia="display" peso={600} truncar>{dados.titulo}</TextoPx>
        <TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" truncar fixo>{dados.meta ?? "…"}</TextoPx>
      </Coluna>
      <Corpo dados={dados} onAchado={onAchado} onVerRenderAtual={onVerRenderAtual} onPedirRevisao={onPedirRevisao} gruposAbertos={gruposAbertos} />
    </Coluna>
  );
}

function Corpo({ dados, onAchado, onVerRenderAtual, onPedirRevisao, gruposAbertos }: Pick<DetalheDoItemProps, "dados" | "onAchado" | "onVerRenderAtual" | "onPedirRevisao"> & { gruposAbertos: readonly string[] }) {
  const s = dados.situacao;
  switch (s.tipo) {
    case "carregando":
      return <Esqueleto />;
    case "arquivoAusente":
      return (
        <>
          <Aviso tom="perigo" icone="file-x">{`${s.caminho} não existe mais (o render ${s.substituidoPor} o substituiu). O registro continua no histórico.`}</Aviso>
          <Acao rotulo="Ver o render atual" comBorda onClick={onVerRenderAtual} testId="detalhe-ver-render-atual" />
        </>
      );
    case "antigo":
      return (
        <>
          <Aviso tom="info" icone="history">{`Esta revisão é do render ${s.render}. O vídeo já está no render ${s.atual}.`}</Aviso>
          <Acao rotulo={`Pedir revisão do render ${s.atual}`} comBorda onClick={onPedirRevisao} testId="detalhe-pedir-revisao" />
        </>
      );
    case "rodando":
      return (
        <Linha e={{ alignItems: "center", gap: 10, paddingTop: 10, paddingBottom: 10, paddingLeft: espaco[3], paddingRight: espaco[3], backgroundColor: cor.fill1, borderRadius: raio.lg }} nome="DetalheDoItem.rodando" testId="detalhe-rodando">
          <Indicador tamanho={14} cor="infoStrong" />
          <Caixa e={{ flexGrow: 1, minWidth: 0 }}>
            <TextoPx tamanho={13} linha={20} cor="infoText">{s.texto}</TextoPx>
          </Caixa>
        </Linha>
      );
    case "pronto":
      return <ConteudoPronto conteudo={s.conteudo} onAchado={onAchado} gruposAbertos={gruposAbertos} />;
  }
}

function ConteudoPronto({ conteudo, onAchado, gruposAbertos }: { conteudo: ConteudoDoDetalhe; onAchado?: (id: string) => void; gruposAbertos: readonly string[] }) {
  switch (conteudo.tipo) {
    case "revisao":
      return <Revisao achados={conteudo.achados} selecionado={conteudo.selecionado} onAchado={onAchado} gruposAbertos={gruposAbertos} />;
    case "conferencia":
      return (
        <Coluna e={{ gap: espaco[2] }} nome="DetalheDoItem.conferencia">
          {conteudo.achados.map((a) => <AchadoDaConferencia key={a.id} achado={a} />)}
        </Coluna>
      );
    case "folha":
      return <GradeDaFolha quadros={conteudo.quadros} />;
    case "tratamento":
      return <TextoDoTratamento secoes={conteudo.secoes} ocultas={conteudo.secoesOcultas} />;
    case "tela":
      return <TelaCapturada imagem={conteudo.imagem} abreviacoes={conteudo.abreviacoes} />;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Aviso e esqueleto

const TONS_DO_AVISO: Record<"perigo" | "info", { fundo: Cor; texto: NomeCor }> = {
  perigo: { fundo: cor.dangerBg, texto: "dangerText" },
  info: { fundo: cor.infoBg, texto: "infoText" },
};

function Aviso({ tom, icone, children }: { tom: "perigo" | "info"; icone: NomeIcone; children: string }) {
  const t = TONS_DO_AVISO[tom];
  return (
    <Linha e={{ gap: espaco[2], paddingTop: espaco[2], paddingBottom: espaco[2], paddingLeft: 10, paddingRight: 10, backgroundColor: t.fundo, borderRadius: raio.md }} nome={`DetalheDoItem.aviso(${tom})`} testId={`detalhe-aviso-${tom}`}>
      <Caixa e={{ paddingTop: 2 }}>
        <Icone nome={icone} tamanho={14} cor={t.texto} />
      </Caixa>
      <Caixa e={{ flexGrow: 1, minWidth: 0 }}>
        <TextoPx tamanho={13} linha={20} cor={t.texto}>{children}</TextoPx>
      </Caixa>
    </Linha>
  );
}

const BARRAS = [380, 300, 0, 380, 260, 0, 380, 200] as const;

function Esqueleto() {
  return (
    <Coluna e={{ gap: espaco[3] }} nome="DetalheDoItem.esqueleto" testId="detalhe-esqueleto">
      {BARRAS.map((largura, i) =>
        largura === 0 ? <Caixa key={i} e={{ height: 4 }} /> : <Caixa key={i} e={{ width: largura, maxWidth: "100%", height: 12, borderRadius: raio.sm, backgroundColor: cor.fill1 }} nome="DetalheDoItem.barra" />,
      )}
    </Coluna>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Revisão

const TOM_DA_GRAVIDADE: Record<Gravidade, TomDoSelo> = { alta: "perigo", media: "aviso", baixa: "neutro", nao_verificavel: "neutro" };
const COR_DO_GRUPO: Record<GrupoDeAchados["id"], NomeCor> = { alta: "dangerText", media: "warnText", baixa: "textMuted", nao_verificavel: "textMuted", resolvidos: "accentText" };

function Revisao({ achados, selecionado, onAchado, gruposAbertos }: { achados: readonly AchadoDeRevisao[]; selecionado?: string; onAchado?: (id: string) => void; gruposAbertos: readonly string[] }) {
  const agrupar = achados.length > LIMITE_PARA_AGRUPAR;
  return (
    <Coluna e={{ gap: espaco[3] }} nome="DetalheDoItem.revisao">
      <Linha e={{ flexWrap: "wrap", gap: 6 }} nome="DetalheDoItem.contagens">
        {contagemPorGravidade(achados).map((c) => (
          <Selo key={c.gravidade} tom={TOM_DA_GRAVIDADE[c.gravidade]} variante="contagem">{`${c.total} ${ROTULO_DA_GRAVIDADE[c.gravidade]}`}</Selo>
        ))}
      </Linha>
      {agrupar ? <AchadosAgrupados achados={achados} selecionado={selecionado} onAchado={onAchado} abertosDeInicio={gruposAbertos} /> : <ListaDeAchados achados={achados} selecionado={selecionado} onAchado={onAchado} />}
    </Coluna>
  );
}

function ListaDeAchados({ achados, selecionado, onAchado }: { achados: readonly AchadoDeRevisao[]; selecionado?: string; onAchado?: (id: string) => void }) {
  return (
    <Coluna e={{ gap: espaco[3] }}>
      {achados.map((a) => <CartaoDeAchado key={a.id} achado={a} selecionado={a.id === selecionado} onAbrir={onAchado} />)}
    </Coluna>
  );
}

function AchadosAgrupados({ achados, selecionado, onAchado, abertosDeInicio }: { achados: readonly AchadoDeRevisao[]; selecionado?: string; onAchado?: (id: string) => void; abertosDeInicio: readonly string[] }) {
  const [abertos, setAbertos] = useState<ReadonlySet<string>>(new Set(abertosDeInicio));
  const alternar = (id: string) => setAbertos((a) => (a.has(id) ? new Set([...a].filter((x) => x !== id)) : new Set([...a, id])));
  return (
    <Coluna e={{ gap: espaco[3] }} nome="DetalheDoItem.grupos">
      {agruparAchados(achados).map((g) => {
        const aberto = abertos.has(g.id);
        return (
          <Coluna key={g.id} e={{ gap: espaco[2] }}>
            <CabecaDoGrupo grupo={g} aberto={aberto} onAlternar={() => alternar(g.id)} />
            {aberto && g.achados.map((a) => <CartaoDeAchado key={a.id} achado={a} selecionado={a.id === selecionado} onAbrir={onAchado} />)}
          </Coluna>
        );
      })}
    </Coluna>
  );
}

function CabecaDoGrupo({ grupo, aberto, onAlternar }: { grupo: GrupoDeAchados; aberto: boolean; onAlternar: () => void }) {
  return (
    <Button
      onClick={onAlternar}
      testId={`detalhe-grupo-${grupo.id}`}
      aria-expanded={aberto}
      style={estilo(
        { display: "flex", flexDirection: "row", alignItems: "center", gap: espaco[2], width: "100%", height: 32, paddingLeft: 10, paddingRight: 10, backgroundColor: cor.fill1, borderRadius: raio.md, cursor: "pointer", hover: { backgroundColor: cor.fill2 }, focusVisible: anel },
        "DetalheDoItem.grupo",
      )}
    >
      <Icone nome={aberto ? "chevron-down" : "chevron-right"} tamanho={13} cor="textPlaceholder" />
      <Caixa e={{ flexGrow: 1, minWidth: 0 }}>
        <TextoPx tamanho={13} linha={15} cor={COR_DO_GRUPO[grupo.id]} fixo>{grupo.rotulo}</TextoPx>
      </Caixa>
      <TextoPx tamanho={12} linha={16} familia="mono" cor="textPlaceholder" fixo>{String(grupo.achados.length)}</TextoPx>
    </Button>
  );
}

const SITUACAO: Record<SituacaoDoAchado["tipo"], { icone: NomeIcone; cor: NomeCor }> = {
  aberto: { icone: "circle", cor: "textMuted" },
  entregue: { icone: "send", cor: "infoText" },
  resolvido: { icone: "circle-check", cor: "accentText" },
};

function textoDaSituacao(s: SituacaoDoAchado): string {
  switch (s.tipo) {
    case "aberto":
      return "aberto";
    case "entregue":
      return `entregue ao pi · ${s.hora}`;
    case "resolvido":
      return `resolvido na prova ${s.render}`;
  }
}

function CartaoDeAchado({ achado, selecionado, onAbrir }: { achado: AchadoDeRevisao; selecionado: boolean; onAbrir?: (id: string) => void }) {
  const sit = SITUACAO[achado.situacao.tipo];
  const naoVerificavel = achado.gravidade === "nao_verificavel";
  return (
    <Button
      onClick={() => onAbrir?.(achado.id)}
      testId={`detalhe-achado-${achado.id}`}
      aria-selected={selecionado}
      style={estilo(
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "start",
          gap: 10,
          width: "100%",
          padding: 9,
          backgroundColor: selecionado ? cor.tintSelected : cor.surface,
          borderWidth: 1,
          borderColor: selecionado ? cor.accentBorder : cor.border,
          borderRadius: raio.lg,
          cursor: "pointer",
          hover: { backgroundColor: selecionado ? cor.tintSelected : cor.tintHover },
          active: { backgroundColor: cor.tintPressed },
          focusVisible: anel,
        },
        "DetalheDoItem.achado",
      )}
    >
      <Miniatura src={achado.miniatura} largura={72} altura={40} raio={raio.sm} icone={naoVerificavel ? "eye-off" : "image"} tamanhoDoIcone={14} semTentar />
      <Coluna e={{ flexGrow: 1, flexShrink: 1, minWidth: 0, gap: espaco[1] }}>
        <Linha e={{ alignItems: "center", gap: 6 }}>
          <Selo tom={TOM_DA_GRAVIDADE[achado.gravidade]} variante="gravidade">{ROTULO_DA_GRAVIDADE[achado.gravidade]}</Selo>
          <Caixa e={{ flexGrow: 1, minWidth: 0 }}>
            <TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" truncar fixo>{lugarDoAchado(achado)}</TextoPx>
          </Caixa>
        </Linha>
        <TextoPx tamanho={13} linha={19} e={{ lineClamp: 3 }}>{achado.texto}</TextoPx>
        <Linha e={{ alignItems: "center", gap: 5, height: 13 }}>
          <Icone nome={sit.icone} tamanho={12} cor={sit.cor} />
          <TextoPx tamanho={11} linha={13} cor={sit.cor} truncar fixo>{textoDaSituacao(achado.situacao)}</TextoPx>
        </Linha>
      </Coluna>
    </Button>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Conferência, folha, tratamento e tela

function AchadoDaConferencia({ achado }: { achado: AchadoDeConferencia }) {
  const r = achado.resposta;
  return (
    <Coluna e={{ gap: espaco[1], padding: 10, backgroundColor: cor.fill1, borderRadius: raio.lg }} nome="DetalheDoItem.achadoDaConferencia">
      <TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" fixo>{achado.id}</TextoPx>
      <TextoPx tamanho={13} linha={20}>{achado.texto}</TextoPx>
      <Linha e={{ alignItems: "center", gap: 6 }}>
        <Icone nome={r ? "message-square-reply" : "circle"} tamanho={12} cor={r ? "accentText" : "textMuted"} />
        <Caixa e={{ flexGrow: 1, minWidth: 0 }}>
          <TextoPx tamanho={12} linha={14} cor={r ? "accentText" : "textMuted"} truncar>{r ? `pi: ${r.texto} (${r.hora})` : "sem resposta ainda"}</TextoPx>
        </Caixa>
      </Linha>
    </Coluna>
  );
}

const COLUNAS_DA_FOLHA = 3;

function GradeDaFolha({ quadros }: { quadros: readonly QuadroDaFolha[] }) {
  const linhas: QuadroDaFolha[][] = [];
  for (let i = 0; i < quadros.length; i += COLUNAS_DA_FOLHA) linhas.push(quadros.slice(i, i + COLUNAS_DA_FOLHA));
  return (
    <Coluna e={{ gap: espaco[3] }} nome="DetalheDoItem.folha" testId="detalhe-folha">
      {linhas.map((linha, i) => (
        <Linha key={i} e={{ gap: espaco[2] }}>
          {Array.from({ length: COLUNAS_DA_FOLHA }, (_, c) => {
            const q = linha[c];
            return (
              <Coluna key={c} e={{ flexGrow: 1, flexBasis: 0, minWidth: 0, gap: espaco[1] }}>
                {q && (
                  <>
                    <Miniatura src={q.miniatura} largura="100%" altura={68} raio={raio.sm} icone="image" semTentar />
                    <TextoPx tamanho={10} linha={13} familia="mono" cor="textPlaceholder" fixo>{rotuloDoQuadro(q)}</TextoPx>
                  </>
                )}
              </Coluna>
            );
          })}
        </Linha>
      ))}
    </Coluna>
  );
}

function TextoDoTratamento({ secoes, ocultas }: { secoes: readonly SecaoDoTratamento[]; ocultas: number }) {
  return (
    <Coluna e={{ gap: espaco[3] }} nome="DetalheDoItem.tratamento">
      {secoes.map((s) => (
        <Coluna key={s.titulo} e={{ gap: espaco[3] }}>
          <TextoPx tamanho={13} linha={15} peso={500}>{s.titulo}</TextoPx>
          <TextoPx tamanho={13} linha={20} cor="textMuted" e={{ lineClamp: 4 }}>{s.texto}</TextoPx>
        </Coluna>
      ))}
      {ocultas > 0 && <TextoPx tamanho={12} linha={14} cor="textPlaceholder" fixo>{`… mais ${ocultas} ${ocultas === 1 ? "seção" : "seções"}`}</TextoPx>}
    </Coluna>
  );
}

function TelaCapturada({ imagem, abreviacoes }: { imagem: string; abreviacoes: readonly Abreviacao[] }) {
  return (
    <Coluna e={{ gap: espaco[3] }} nome="DetalheDoItem.tela" testId="detalhe-tela">
      <Miniatura src={imagem} largura="100%" altura={220} raio={raio.md} icone="image" semTentar />
      <TextoPx tamanho={13} linha={15} peso={500}>{`Abreviado antes da captura · ${abreviacoes.length}`}</TextoPx>
      {abreviacoes.map((a) => (
        <TextoPx key={a.de} tamanho={13} linha={20} familia="mono" cor="textMuted" truncar>{`${a.de} → ${a.para}`}</TextoPx>
      ))}
    </Coluna>
  );
}

