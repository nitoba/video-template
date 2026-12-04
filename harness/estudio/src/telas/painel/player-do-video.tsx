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

const FPS = 30;
const VOLUME = Number(process.env.ESTUDIO_VOLUME ?? 40);
const COM_SOM = process.env.ESTUDIO_AUDIO !== '0';

export function PlayerDoVideo({slug, video, ui, comandos, quadroEstatico = 126}: PlayerDoVideoProps) {
	const amb = useAmbiente();
	const legado = video.carga === 'legado';
	const render = legado ? {caminho: `out/${slug}.mp4`, titulo: `out/${slug}.mp4 · sem histórico`, hash: '', item: undefined as string | undefined} : renderDoPlayer(video, ui.itemDoPlayer);
	const caminho = render ? amb.arquivos.video(render.caminho) : undefined;
	const marcas = amb.arquivos.marcas(slug);
	const comentarios = legado ? [] : comentariosDoPlayer(video, render?.item, amb.agora());
	const alcance = (['prova', 'completo'] as const).find((a) => video.estado?.renders[a]?.artefato.caminho === render?.caminho);
	const achados: AchadoDoVideo[] = (alcance ? (video.estado?.renders[alcance]?.conferencia?.pendentes ?? []) : []).map((a) => ({id: a.id, quadro: Math.round(a.em * FPS), titulo: a.texto}));
	const controlador = useRef<ControladorDoPlayer | null>(null);

	useEffect(() => {
		if (ui.quadroPedido) void controlador.current?.buscar(ui.quadroPedido.quadro);
	}, [ui.quadroPedido?.n]);

	const comentar = (c: NovoComentario) => {
		if (!render?.item) return;
		const marca = marcaNoQuadro(marcas, c.quadro, FPS);
		comandos.comentar(slug, render.item, {quadro: c.quadro, x: c.x, y: c.y, marco: marca?.id ?? ''}, c.texto);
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
				aoResponder={(id, texto) => render.item && comandos.comentar(slug, render.item, undefined, texto)}
			/>
		);
	} else {
		player = <Player semCartao compacto estado="pausado" dados={{fps: FPS, quadros: 560}} fonte={quadroFixo(quadroEstatico)} src={amb.arquivos.quadro(slug, quadroEstatico)} marcas={marcas} comentarios={comentarios} achados={achados} />;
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
