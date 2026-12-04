// O player do painel do vídeo: o render aberto (o do item escolhido no feed, ou o mais recente). Ao vivo toca o MP4 de
// verdade (ffmpeg e ffplay); em mídia estática mostra um quadro fixo, como a galeria fotografa. Clicar num achado leva o
// vídeo ao quadro dele.
import {useEffect, useRef} from 'react';
import {Coluna, Linha} from '../../componentes/base';
import {TextoPx} from '../../componentes/moldura/pecas';
import type {ControladorDoPlayer} from '../../componentes/midia/controlador-do-player';
import {Player} from '../../componentes/midia/player';
import {PlayerDeArquivo, type NovoComentario} from '../../componentes/midia/player-de-arquivo';
import {quadroFixo} from '../../componentes/midia/fonte-de-quadro';
import {marcaNoQuadro, type AchadoDoVideo} from '../../componentes/midia/tipos';
import {espaco} from '../../tema/tokens';
import type {Comandos} from '../../estado/comandos';
import {comentariosDoPlayer, renderDoPlayer} from '../../estado/derivados';
import type {VideoNoModelo} from '../../estado/modelo';
import {useAmbiente} from '../contexto';
import type {Ui} from '../ui';

export interface PlayerDoVideoProps {
	slug: string;
	video: VideoNoModelo;
	ui: Pick<Ui, 'itemDoPlayer' | 'quadroPedido'>;
	comandos: Comandos;
	/** Número do quadro que o player estático mostra. */
	quadroEstatico?: number;
}

/** Só vale quando o arquivo não diz (sem `timeline.json` legível): a galeria e os vídeos de antes do harness. */
const DADOS_PADRAO = {fps: 30, quadros: 560};
const VOLUME = Number(process.env.ESTUDIO_VOLUME ?? 40);
const COM_SOM = process.env.ESTUDIO_AUDIO !== '0';

export function PlayerDoVideo({slug, video, ui, comandos, quadroEstatico = 126}: PlayerDoVideoProps) {
	const amb = useAmbiente();
	const legado = video.carga === 'legado';
	const render = legado ? {caminho: `out/${slug}.mp4`, titulo: `out/${slug}.mp4 · sem histórico`, hash: '', item: undefined as string | undefined} : renderDoPlayer(video, ui.itemDoPlayer, amb.arquivos);
	const caminho = render ? amb.arquivos.video(render.caminho) : undefined;
	const marcas = amb.arquivos.marcas(slug);
	const dados = amb.arquivos.dadosDoVideo(slug) ?? DADOS_PADRAO;
	const comentarios = legado ? [] : comentariosDoPlayer(video, render?.item, amb.agora());
	const alcance = (['prova', 'completo'] as const).find((a) => video.estado?.renders[a]?.artefato.caminho === render?.caminho);
	const achados: AchadoDoVideo[] = (alcance ? (video.estado?.renders[alcance]?.conferencia?.pendentes ?? []) : []).map((a) => ({id: a.id, quadro: Math.round(a.em * dados.fps), titulo: a.texto}));
	const controlador = useRef<ControladorDoPlayer | null>(null);

	useEffect(() => {
		if (ui.quadroPedido) void controlador.current?.buscar(ui.quadroPedido.quadro);
	}, [ui.quadroPedido?.n]);

	// Só o render que é um item do feed guarda comentários: o do portão ou do disco (sem item) abre só para ver.
	const item = render?.item;
	const comentar = (c: NovoComentario) => {
		if (!item) return;
		const marca = marcaNoQuadro(marcas, c.quadro, dados.fps);
		comandos.comentar(slug, item, {quadro: c.quadro, x: c.x, y: c.y, marco: marca?.id ?? ''}, c.texto);
	};
	/** A resposta vai para o comentário da conversa (o id do ponto é `c<seq>`), no mesmo item. */
	const responder = (id: string, texto: string) => {
		const respondeA = Number(/^c(\d+)$/.exec(id)?.[1]);
		if (item && Number.isInteger(respondeA)) comandos.comentar(slug, item, undefined, texto, respondeA);
	};

	let player;
	if (!render) {
		player = <Player semCartao compacto estado="sem-render" dados={null} fonte={quadroFixo(0)} />;
	} else if (!caminho) {
		player = <Player semCartao compacto estado="erro" dados={null} fonte={quadroFixo(0)} erro={{titulo: `Não deu para ler ${render.caminho}`, detalhe: 'O arquivo não existe mais. Peça ao pi para renderizar de novo.'}} />;
	} else if (amb.midia === 'vivo') {
		player = (
			<PlayerDeArquivo
				key={caminho}
				semCartao
				compacto
				caminho={caminho}
				marcas={marcas}
				comentarios={comentarios}
				achados={achados}
				audio={COM_SOM}
				volume={VOLUME}
				aoCriarControlador={(c) => (controlador.current = c)}
				aoComentar={comentar}
				semComentar={!item}
				aoResponder={responder}
			/>
		);
	} else {
		player = <Player semCartao compacto estado="pausado" dados={dados} semComentar={!item} fonte={quadroFixo(quadroEstatico)} src={amb.arquivos.quadro(slug, quadroEstatico)} marcas={marcas} comentarios={comentarios} achados={achados} />;
	}

	return (
		<Coluna e={{gap: espaco[2]}} nome="PlayerDoVideo" testId="player-do-video">
			<Linha e={{alignItems: 'center', justifyContent: 'space-between', gap: espaco[3], height: 20}}>
				<TextoPx tamanho={13} linha={16} peso={500} truncar fixo e={{flexShrink: 1, minWidth: 0}}>{render?.titulo ?? 'Sem render'}</TextoPx>
				{render?.hash ? <TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" fixo>{render.hash}</TextoPx> : null}
			</Linha>
			{player}
		</Coluna>
	);
}
