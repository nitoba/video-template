// A demonstração ao vivo da área Mídia: o player toca out/prova-direcao.mp4 de verdade (ffmpeg, com o som pelo ffplay)
// e o painel do produto transmite um site local (Bun.serve) pelo Chrome do Remotion. Nada é aberto até o clique em
// "Iniciar": a galeria fotografa esta seção sem subir processo. O site local conta o que chega: o botão "Salvar" da
// página tenta um POST, e com o modo captura ligado ele não chega ao servidor.
import { useEffect, useMemo, useState } from "react";
import { cor, espaco, raio } from "../../tema/tokens";
import { ACHADOS_DA_PROVA, COMENTARIOS_DA_PROVA, MARCAS_DA_PROVA, VIDEO_DA_PROVA } from "../../dados/midia";
import { Botao } from "../base/botao";
import { Caixa, Coluna, Linha } from "../base/caixa";
import { Texto } from "../base/texto";
import { PainelDoProduto } from "./painel-do-produto";
import { PlayerDeArquivo, type NovoComentario } from "./player-de-arquivo";
import { servirSiteDeTeste } from "./site-de-teste";
import { usePainelDeNavegador } from "./usar-painel";
import type { ComentarioDoVideo } from "./tipos";
import { urlParaMostrar } from "../../../../navegador/bloqueio";
import { fontesDeMedida, gravarMedidasSePedido } from "./medidas-da-demo";

const volume = Number(process.env.ESTUDIO_VOLUME ?? 40);
const comSom = process.env.ESTUDIO_AUDIO !== "0";

function PainelAoVivo({ url }: { url: string }) {
  const { controlador, instantaneo: i, refDaImagem } = usePainelDeNavegador({ url, abrirAoMontar: true });
  const [saida, setSaida] = useState("");
  useEffect(() => {
    fontesDeMedida.painel = controlador;
  }, [controlador]);
  return (
    <Coluna e={{ gap: espaco[3] }}>
      <PainelDoProduto
        fase={i.fase}
        url={i.url}
        modoCaptura={i.modoCaptura}
        qps={i.qps}
        refDaImagem={refDaImagem}
        capturando={i.capturando}
        pedeCodigo={i.pedeCodigo}
        bloqueio={i.ultimoBloqueio}
        capturas={i.capturas}
        totalDeCapturas={6}
        mensagem={i.mensagem}
        progressoDoDownload={i.progressoDoDownload}
        aoAbrir={() => void controlador.abrir()}
        aoTentarDeNovo={() => void controlador.abrir()}
        aoBaixar={() => void controlador.baixar()}
        aoVoltar={controlador.voltar}
        aoRecarregar={controlador.recarregar}
        aoNavegar={(u) => void controlador.navegar(u)}
        aoClicarNaPagina={controlador.clicar}
        aoTecla={controlador.tecla}
        aoAlternarCaptura={() => void controlador.definirModoCaptura(!i.modoCaptura)}
        aoPararCaptura={() => controlador.pararCaptura()}
      />
      <Linha e={{ gap: espaco[2], alignItems: "center" }}>
        <Botao
          familia="comBorda"
          icone="camera"
          testId="demo-capturar"
          onClick={async () => {
            const arquivos = await controlador.capturarTelas(["tela-1", "tela-2", "tela-3"]);
            setSaida(`${arquivos.length} capturas 2x em ${arquivos[0]?.replace(/[^/]+$/, "") ?? ""}`);
          }}
        >
          Capturar 3 telas
        </Botao>
        <Caixa testId="demo-saida-captura" e={{ flexGrow: 1, minWidth: 0 }}>
          <Texto tipo="mono" cor="textMuted" truncar>{saida}</Texto>
        </Caixa>
      </Linha>
      <Caixa testId="demo-medidas-painel">
        <Texto tipo="mono" cor="textMuted">{`${urlParaMostrar(url)} · ${i.fase} · ${i.qps} qps · ${i.totalDeBloqueios} bloqueios · ${i.modoCaptura ? "captura ligada" : "escritas liberadas"}`}</Texto>
      </Caixa>
    </Coluna>
  );
}

export function DemoAoVivo({ iniciarAgora = false }: { iniciarAgora?: boolean }) {
  const [iniciada, setIniciada] = useState(iniciarAgora);
  const site = useMemo(() => (iniciada ? servirSiteDeTeste() : null), [iniciada]);
  useEffect(() => {
    fontesDeMedida.site = site;
    gravarMedidasSePedido();
    return () => site?.parar();
  }, [site]);
  const [comentarios, setComentarios] = useState<ComentarioDoVideo[]>(COMENTARIOS_DA_PROVA);

  const comentar = (c: NovoComentario) =>
    setComentarios((lista) => [
      ...lista,
      { id: `c${lista.length + 1}`, numero: lista.length + 1, quadro: c.quadro, x: c.x, y: c.y, mensagens: [{ id: `m${Date.now()}`, autor: "voce", hora: "agora", texto: c.texto }] },
    ]);

  if (!iniciada) {
    return (
      <Coluna e={{ gap: espaco[4], alignItems: "start" }}>
        <Texto tipo="body" cor="textMuted" e={{ maxWidth: 640 }}>Abre o ffmpeg e o Chrome do Remotion e sobe um site local. O som sai pelo ffplay (ESTUDIO_AUDIO=0 desliga, ESTUDIO_VOLUME de 0 a 100).</Texto>
        <Botao familia="principal" icone="play" testId="demo-iniciar" onClick={() => setIniciada(true)}>Iniciar a demonstração</Botao>
      </Coluna>
    );
  }

  return (
    <Linha e={{ gap: espaco[8], flexWrap: "wrap" }}>
      <Coluna e={{ width: 544, gap: espaco[3] }}>
        <PlayerDeArquivo
          caminho={VIDEO_DA_PROVA.caminho}
          marcas={MARCAS_DA_PROVA}
          comentarios={comentarios}
          achados={ACHADOS_DA_PROVA}
          audio={comSom}
          volume={volume}
          medirBusca={process.env.ESTUDIO_MEDIDAS !== undefined}
          aoCriarControlador={(c) => (fontesDeMedida.player = c)}
          aoComentar={comentar}
          aoResolver={(id) => setComentarios((l) => l.map((c) => (c.id === id ? { ...c, resolvido: true } : c)))}
          aoReabrir={(id) => setComentarios((l) => l.map((c) => (c.id === id ? { ...c, resolvido: false } : c)))}
          aoResponder={(id, texto) => setComentarios((l) => l.map((c) => (c.id === id ? { ...c, mensagens: [...c.mensagens, { id: `m${Date.now()}`, autor: "voce", hora: "agora", texto }] } : c)))}
        />
      </Coluna>
      <Caixa e={{ width: 584, padding: espaco[3], backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg }} nome="DemoAoVivo.painel">
        {site && <PainelAoVivo url={site.url} />}
      </Caixa>
    </Linha>
  );
}
