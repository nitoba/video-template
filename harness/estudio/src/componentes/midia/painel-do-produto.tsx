// O painel do produto (docs/harness/referencias/tela_produto.png): barra de endereço, selo do modo captura, a página ao
// vivo como imagem, a linha do último bloqueio e as miniaturas das telas capturadas. A página é uma imagem: o painel
// aceita só clique e texto (o clique vira coordenada da página, as teclas viram texto e teclas básicas).
// Estados: nunca aberto, abrindo, ao vivo, servidor fora, navegador ausente (com download), baixando, navegador
// travado, erro, login com 2FA e o véu "pi capturando n de N".
import { useState, type Ref } from "react";
import { Button } from "@gpuix/react/button";
import type { ImgInstance } from "@gpuix/react";
import { cor, espaco, raio } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estilo } from "../../tema/estilo";
import { Botao } from "../base/botao";
import { Coluna, Linha } from "../base/caixa";
import { EstadoVazio } from "../base/estado-vazio";
import { Icone } from "../base/icone";
import { Indicador } from "../base/indicador";
import { estiloDeTexto, Texto } from "../base/texto";
import { textoDoBloqueio, type Bloqueio } from "../../../../navegador/bloqueio";
import { pontoNaImagem } from "./tempo";
import { useLimites } from "./usar-limites";
import type { CapturaDeTela, FaseDoPainel } from "./tipos";

export interface PainelDoProdutoProps {
  fase: FaseDoPainel;
  /** O endereço como aparece na barra (sem o esquema). */
  url: string;
  modoCaptura?: boolean;
  /** Tamanho da página em px CSS e a escala da captura: a legenda "1440×900 · escala 2 · 60 qps". */
  pagina?: { largura: number; altura: number; escala: number };
  qps?: number;
  /** Imagem fixa da página (a galeria). Ao vivo, use `refDaImagem` e pinte com `setImage`. */
  src?: string;
  refDaImagem?: Ref<ImgInstance>;
  /** A captura em curso: põe o véu "pi capturando 3 de 6" sobre a página. */
  capturando?: { atual: number; total: number } | null;
  /** A página pede o código de verificação (2FA). */
  pedeCodigo?: boolean;
  /** A última escrita bloqueada. */
  bloqueio?: Bloqueio | null;
  capturas?: CapturaDeTela[];
  /** Quantas telas o storyboard pede ("2 de 6"). */
  totalDeCapturas?: number;
  /** 0 a 1 enquanto baixa o navegador. */
  progressoDoDownload?: number | null;
  /** Texto de um erro que o estado não explica sozinho. */
  mensagem?: string | null;
  aoAbrir?: () => void;
  aoTentarDeNovo?: () => void;
  aoBaixar?: () => void;
  aoVoltar?: () => void;
  aoRecarregar?: () => void;
  aoNavegar?: (url: string) => void;
  aoAbrirNoNavegador?: () => void;
  /** Clique na página, em px CSS da página (já convertido do clique no painel). */
  aoClicarNaPagina?: (x: number, y: number) => void;
  aoTecla?: (nome: string, caractere?: string) => void;
  aoAlternarCaptura?: () => void;
  aoPararCaptura?: () => void;
  aoVerTodas?: () => void;
  testId?: string;
}

const PAGINA_PADRAO = { largura: 1440, altura: 900, escala: 2 } as const;

function SeloDeCaptura({ ligado, aoAlternar }: { ligado: boolean; aoAlternar?: () => void }) {
  const tom = ligado ? { fundo: cor.warnBg, texto: "warnText", icone: "shield", rotulo: "Modo captura • escritas bloqueadas" } : { fundo: cor.fill1, texto: "textMuted", icone: "shield-off", rotulo: "Escritas liberadas" };
  return (
    <Button
      testId="painel-selo-captura"
      onClick={aoAlternar}
      style={estilo(
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: espaco[2],
          height: 24,
          paddingLeft: espaco[2],
          paddingRight: espaco[2] + 2,
          backgroundColor: tom.fundo,
          borderRadius: raio.sm,
          cursor: "pointer",
          focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento },
        },
        "SeloDeCaptura",
      )}
    >
      <Icone nome={tom.icone} tamanho={14} cor={tom.texto as "warnText" | "textMuted"} />
      <Texto tipo="rotulo" cor={tom.texto as "warnText" | "textMuted"} fixo>{tom.rotulo}</Texto>
    </Button>
  );
}

function BarraDeEndereco({ url, ativa, aoVoltar, aoRecarregar, aoNavegar, aoAbrirNoNavegador }: Pick<PainelDoProdutoProps, "url" | "aoVoltar" | "aoRecarregar" | "aoNavegar" | "aoAbrirNoNavegador"> & { ativa: boolean }) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  return (
    <Linha e={{ alignItems: "center", gap: espaco[2] }} nome="BarraDeEndereco">
      <Botao familia="semBorda" somenteIcone icone="arrow-left" rotuloAcessivel="Voltar" dica="Voltar" desabilitado={!ativa} onClick={aoVoltar} testId="painel-voltar" />
      <Botao familia="semBorda" somenteIcone icone="rotate-cw" rotuloAcessivel="Recarregar" dica="Recarregar" desabilitado={!ativa} onClick={aoRecarregar} testId="painel-recarregar" />
      <div
        style={estilo(
          { display: "flex", flexDirection: "row", alignItems: "center", gap: espaco[2], flexGrow: 1, minWidth: 0, height: 36, paddingLeft: espaco[3], paddingRight: espaco[3], backgroundColor: cor.fill1, borderRadius: raio.md },
          "BarraDeEndereco.campo",
        )}
      >
        <Icone nome="globe" tamanho={14} cor="textMuted" />
        <input
          testId="painel-endereco"
          value={rascunho ?? url}
          readOnly={!ativa}
          theme={{ caret: cor.focus, text: cor.text, textFaint: cor.textPlaceholder, textMuted: cor.textMuted }}
          onChange={(e) => setRascunho(e.value ?? "")}
          onSubmit={() => {
            if (rascunho !== null && rascunho.trim() !== "") aoNavegar?.(rascunho.trim());
            setRascunho(null);
          }}
          onBlur={() => setRascunho(null)}
          style={estilo({ ...estiloDeTexto("mono", "text"), fontSize: 13, flexGrow: 1, minWidth: 0 }, "BarraDeEndereco.input")}
        />
      </div>
      <Botao familia="semBorda" somenteIcone icone="external-link" rotuloAcessivel="Abrir no navegador" dica="Abrir no navegador" desabilitado={!ativa} onClick={aoAbrirNoNavegador} testId="painel-abrir-fora" />
    </Linha>
  );
}

function Veu({ atual, total, aoParar }: { atual: number; total: number; aoParar?: () => void }) {
  return (
    <>
      <div style={estilo({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: cor.ground, opacity: 0.6, borderRadius: raio.md }, "Painel.veu")} />
      <div
        testId="painel-veu-captura"
        style={estilo({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: espaco[2] }, "Painel.veu-conteudo")}
      >
        <Indicador tamanho={24} cor="infoStrong" />
        <Texto tipo="chat" fixo e={{ fontWeight: 500 }}>{`pi capturando ${atual} de ${total}`}</Texto>
        <Texto tipo="body" cor="textMuted" fixo>Não clique na página até terminar.</Texto>
        <div style={estilo({ marginTop: espaco[2], backgroundColor: cor.ground, borderRadius: raio.md }, "Painel.parar")}>
          <Botao familia="comBorda" onClick={aoParar} testId="painel-parar-captura">Parar captura</Botao>
        </div>
      </div>
    </>
  );
}

function AreaDeEstado({ fase, url, mensagem, progressoDoDownload, aoAbrir, aoTentarDeNovo, aoBaixar }: Pick<PainelDoProdutoProps, "fase" | "url" | "mensagem" | "progressoDoDownload" | "aoAbrir" | "aoTentarDeNovo" | "aoBaixar">) {
  if (fase === "abrindo") {
    return (
      <Coluna e={{ alignItems: "center", gap: espaco[3] }} nome="Painel.abrindo">
        <Indicador tamanho={24} cor="infoStrong" />
        <Texto tipo="body" cor="textMuted">{`Abrindo ${url}…`}</Texto>
      </Coluna>
    );
  }
  if (fase === "baixando") {
    const p = progressoDoDownload ?? 0;
    return (
      <Coluna e={{ alignItems: "center", gap: espaco[3], width: 280 }} nome="Painel.baixando">
        <Texto tipo="title">Baixando o navegador</Texto>
        <div style={estilo({ width: "100%", height: 4, backgroundColor: cor.fill2, borderRadius: 2 }, "Painel.trilha")}>
          <div testId="painel-progresso-download" style={estilo({ width: `${Math.round(p * 100)}%`, height: 4, backgroundColor: cor.primary, borderRadius: 2 }, "Painel.trilha-cheia")} />
        </div>
        <Texto tipo="mono" cor="textMuted">{`${Math.round(p * 100)}%`}</Texto>
      </Coluna>
    );
  }
  if (fase === "nunca-aberto") {
    return <EstadoVazio icone="globe" titulo="O produto ainda não foi aberto" texto="O navegador abre quando o pi precisa capturar telas. Você também pode abrir agora." acoes={<Botao familia="principal" icone="globe" onClick={aoAbrir} testId="painel-abrir">Abrir o produto</Botao>} />;
  }
  if (fase === "servidor-fora") {
    return <EstadoVazio icone="server-off" titulo="O servidor do produto não respondeu" texto={`Não consegui conectar em ${url}. Suba o produto e tente de novo.`} acoes={<Botao familia="comBorda" icone="rotate-cw" onClick={aoTentarDeNovo} testId="painel-tentar-de-novo">Tentar de novo</Botao>} />;
  }
  if (fase === "navegador-ausente") {
    return (
      <EstadoVazio
        icone="download"
        titulo="O navegador de captura não está instalado"
        texto={mensagem ?? "O Estúdio usa o Chrome headless do Remotion (cerca de 240 MB). O download é feito uma vez só."}
        acoes={<Botao familia="principal" icone="download" onClick={aoBaixar} testId="painel-baixar">Baixar navegador</Botao>}
      />
    );
  }
  if (fase === "travou") {
    return <EstadoVazio icone="monitor-off" titulo="O navegador parou" texto="Ele fechou sem avisar. O login e os cookies ficam guardados no perfil." acoes={<Botao familia="comBorda" icone="rotate-cw" onClick={aoAbrir} testId="painel-reabrir">Reabrir o navegador</Botao>} />;
  }
  return <EstadoVazio icone="circle-alert" titulo="Não deu para abrir o produto" texto={mensagem ?? "Algo deu errado ao abrir o navegador."} acoes={<Botao familia="comBorda" icone="rotate-cw" onClick={aoTentarDeNovo}>Tentar de novo</Botao>} />;
}

function Miniatura({ c }: { c: CapturaDeTela }) {
  return (
    <Coluna e={{ flexGrow: 1, flexBasis: 0, minWidth: 0, gap: espaco[2] }} nome="Miniatura">
      {/* O `<img>` não respeita `aspectRatio`: a moldura tem a proporção e a imagem a preenche. */}
      <div style={estilo({ position: "relative", width: "100%", aspectRatio: 1.68, ...(!c.imagem && { backgroundColor: cor.fill1, borderWidth: 1, borderColor: cor.divider, borderRadius: raio.sm }) }, "Miniatura.moldura")}>
        {c.imagem && <img src={c.imagem} alt={`Captura ${c.legenda}`} objectFit="cover" style={estilo({ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", borderRadius: raio.sm }, "Miniatura.imagem")} />}
      </div>
      <Texto tipo="mono" cor="textMuted" truncar e={{ width: "100%" }}>{c.legenda}</Texto>
    </Coluna>
  );
}

export function PainelDoProduto({
  fase,
  url,
  modoCaptura = true,
  pagina = PAGINA_PADRAO,
  qps,
  src,
  refDaImagem,
  capturando,
  pedeCodigo,
  bloqueio,
  capturas = [],
  totalDeCapturas,
  progressoDoDownload,
  mensagem,
  aoAbrir,
  aoTentarDeNovo,
  aoBaixar,
  aoVoltar,
  aoRecarregar,
  aoNavegar,
  aoAbrirNoNavegador,
  aoClicarNaPagina,
  aoTecla,
  aoAlternarCaptura,
  aoPararCaptura,
  aoVerTodas,
  testId = "painel-do-produto",
}: PainelDoProdutoProps) {
  const limites = useLimites();
  const aoVivo = fase === "ao-vivo";
  const feitas = capturas.filter((c) => c.imagem).length;
  const total = totalDeCapturas ?? capturas.length;

  const aoClicar = (e: { x?: number; y?: number }) => {
    if (!aoVivo || capturando) return;
    const lim = limites.ler();
    const p = lim ? pontoNaImagem(e.x ?? -1, e.y ?? -1, lim) : null;
    if (p) aoClicarNaPagina?.(p.x * pagina.largura, p.y * pagina.altura);
  };

  return (
    <Coluna testId={testId} e={{ gap: espaco[3], width: "100%" }} nome="PainelDoProduto">
      <BarraDeEndereco url={url} ativa={aoVivo} aoVoltar={aoVoltar} aoRecarregar={aoRecarregar} aoNavegar={aoNavegar} aoAbrirNoNavegador={aoAbrirNoNavegador} />

      {aoVivo && (
        <Linha e={{ alignItems: "center", gap: espaco[3] }} nome="Painel.selos">
          <SeloDeCaptura ligado={modoCaptura} aoAlternar={aoAlternarCaptura} />
          <Texto tipo="mono" cor="textPlaceholder" fixo e={{ fontSize: 12 }} >{`${pagina.largura}×${pagina.altura} · escala ${pagina.escala}${qps !== undefined ? ` · ${qps} qps` : ""}`}</Texto>
        </Linha>
      )}

      {aoVivo && pedeCodigo && (
        <Linha testId="painel-faixa-2fa" e={{ alignItems: "center", gap: espaco[2], padding: espaco[2], paddingLeft: espaco[3], backgroundColor: cor.infoBg, borderRadius: raio.md }} nome="Painel.2fa">
          <Icone nome="key-round" tamanho={16} cor="infoStrong" />
          <Texto tipo="body" cor="infoText" e={{ fontSize: 13, lineHeight: 18 }}>O produto pede o código de 2 fatores. Digite na página abaixo; o pi espera você.</Texto>
        </Linha>
      )}

      <div
        testId="painel-pagina"
        ref={limites.ref}
        tabIndex={aoVivo ? 0 : undefined}
        onKeyDown={(e) => {
          if (!aoVivo || capturando || !e.key) return;
          aoTecla?.(e.key, e.keyChar);
        }}
        onClick={aoClicar}
        style={estilo(
          {
            position: "relative",
            width: "100%",
            aspectRatio: pagina.largura / pagina.altura,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: cor.fill1,
            borderRadius: raio.md,
            cursor: aoVivo && !capturando ? "pointer" : "default",
            focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento },
          },
          "Painel.pagina",
        )}
      >
        {aoVivo ? (
          (src !== undefined || refDaImagem !== undefined) && <img ref={refDaImagem} src={src} alt="Página do produto" objectFit="fill" style={estilo({ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", borderRadius: raio.md }, "Painel.imagem")} />
        ) : (
          <AreaDeEstado fase={fase} url={url} mensagem={mensagem} progressoDoDownload={progressoDoDownload} aoAbrir={aoAbrir} aoTentarDeNovo={aoTentarDeNovo} aoBaixar={aoBaixar} />
        )}
        {aoVivo && capturando && <Veu atual={capturando.atual} total={capturando.total} aoParar={aoPararCaptura} />}
      </div>

      {aoVivo && modoCaptura && bloqueio && (
        <Linha testId="painel-bloqueio" e={{ alignItems: "center", gap: espaco[2], height: 28, paddingLeft: espaco[3], paddingRight: espaco[3], backgroundColor: cor.fill1, borderRadius: raio.md }} nome="Painel.bloqueio">
          <Icone nome="shield-alert" tamanho={14} cor="warnStrong" />
          <Texto tipo="mono" truncar e={{ flexGrow: 1, minWidth: 0 }}>{textoDoBloqueio(bloqueio)}</Texto>
          <Texto tipo="mono" cor="textPlaceholder" fixo>{bloqueio.hora}</Texto>
        </Linha>
      )}

      <div style={estilo({ height: 1, backgroundColor: cor.divider, marginTop: espaco[1] }, "Painel.filete")} />

      <Linha e={{ alignItems: "center", justifyContent: "space-between" }} nome="Painel.telas-titulo">
        <Texto tipo="heading">{`Telas capturadas • ${feitas} de ${total}`}</Texto>
        <Botao familia="semBorda" tamanho="sm" onClick={aoVerTodas} testId="painel-ver-todas">Ver todas</Botao>
      </Linha>
      <Linha e={{ gap: espaco[2] }} nome="Painel.miniaturas">
        {Array.from({ length: 4 }, (_, i) => capturas[i] ?? { id: `por-vir-${i}`, legenda: "" }).map((c) => (
          <Miniatura key={c.id} c={c} />
        ))}
      </Linha>
    </Coluna>
  );
}
