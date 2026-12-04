// O painel à direita da tela do vídeo (docs/harness/referencias/tela_video.png): as abas, e na aba Vídeo o player fixo em
// cima e o feed embaixo (ou o detalhe de um item no lugar do feed); na aba Produto o painel do produto, mais largo.
// Recolhido vira uma coluna de ícones. Quem rola é a lista do feed (e o detalhe), nunca o painel inteiro.
import {useEffect, useMemo, useState, type ReactNode, type Ref} from 'react';
import type {ImgInstance} from '@gpuix/react';
import {Botao, Coluna, Linha, Menu} from '../../componentes/base';
import {DetalheDoItem, FeedLista} from '../../componentes/moldura';
import {TextoPx} from '../../componentes/moldura/pecas';
import {PainelDoProduto} from '../../componentes/midia/painel-do-produto';
import {usePainelDeNavegador} from '../../componentes/midia/usar-painel';
import type {CapturaDeTela, FaseDoPainel} from '../../componentes/midia/tipos';
import {estilo} from '../../tema/estilo';
import {cor, espaco} from '../../tema/tokens';
import type {Comandos} from '../../estado/comandos';
import {detalheDoItem, itensDoFeed} from '../../estado/derivados';
import type {VideoNoModelo} from '../../estado/modelo';
import {useAmbiente} from '../contexto';
import type {AcaoUi, Ui} from '../ui';
import {AbasDoPainel} from './abas-do-painel';
import {AlcaDoPainel} from './alca';
import {LARGURA_PADRAO, limitar, limitesDoPainel} from './largura';
import {PlayerDoVideo} from './player-do-video';

export interface PainelDoVideoProps {
	slug: string;
	video: VideoNoModelo;
	ui: Ui;
	dispatchUi: (a: AcaoUi) => void;
	comandos: Comandos;
	/** A largura da área da tela (a janela): os limites do arrastar dependem dela. */
	larguraDaTela?: number;
}

export const LARGURA_DO_PAINEL = LARGURA_PADRAO;

type Filtro = 'todos' | 'provas' | 'revisoes' | 'material';
const FILTROS: {id: Filtro; rotulo: string; tipos: readonly string[]}[] = [
	{id: 'todos', rotulo: 'Todos', tipos: []},
	{id: 'provas', rotulo: 'Provas e renders', tipos: ['prova', 'render']},
	{id: 'revisoes', rotulo: 'Revisões e conferências', tipos: ['revisao', 'conferencia']},
	{id: 'material', rotulo: 'Tratamento, telas e folhas', tipos: ['tratamento', 'tela', 'folha']},
];

/** O painel do produto dentro do vídeo: o que ele mostra e que ações aceita. */
export interface ProdutoDoPainel {
	fase: FaseDoPainel;
	url: string;
	src?: string;
	refDaImagem?: Ref<ImgInstance>;
	capturando?: {atual: number; total: number} | null;
	pedeCodigo?: boolean;
	modoCaptura?: boolean;
	capturas: CapturaDeTela[];
	rotuloDaAba: string;
	handlers?: Partial<React.ComponentProps<typeof PainelDoProduto>>;
}

export function PainelDoVideo(props: PainelDoVideoProps) {
	const amb = useAmbiente();
	return amb.midia === 'vivo' ? <PainelVivo {...props} /> : <PainelEstatico {...props} />;
}

/** As capturas de tela que o feed já tem, no formato das miniaturas do painel (até quatro). */
function capturasDoFeed(video: VideoNoModelo, imagem: (caminho: string) => string | undefined): CapturaDeTela[] {
	return video.itens
		.filter((i) => i.tipoItem === 'tela')
		.map((i): CapturaDeTela => ({id: i.id, legenda: i.id.replace(/^tela-/, ''), imagem: i.artefatos.map((a) => imagem(a.caminho)).find(Boolean)}))
		.slice(0, 4);
}

function PainelEstatico(props: PainelDoVideoProps) {
	const amb = useAmbiente();
	const capturas = capturasDoFeed(props.video, amb.arquivos.imagem);
	const rotuloDaAba = props.ui.aba === 'produto' ? 'ao vivo' : 'desligado';
	return (
		<Visao
			{...props}
			produto={{fase: props.ui.aba === 'produto' ? 'ao-vivo' : 'nunca-aberto', url: amb.urlDoProduto, src: capturas[0]?.imagem, capturas, rotuloDaAba, modoCaptura: true}}
		/>
	);
}

function PainelVivo(props: PainelDoVideoProps) {
	const amb = useAmbiente();
	const {controlador, instantaneo: i, refDaImagem} = usePainelDeNavegador({url: amb.urlDoProduto});
	const doFeed = capturasDoFeed(props.video, amb.arquivos.imagem);
	const capturas = i.capturas.length > 0 ? i.capturas : doFeed;
	const rotuloDaAba = i.fase === 'ao-vivo' ? (i.capturando ? `capturando ${i.capturando.atual} de ${i.capturando.total}` : 'ao vivo') : 'desligado';
	return (
		<Visao
			{...props}
			produto={{
				fase: i.fase,
				url: i.url,
				refDaImagem,
				capturando: i.capturando,
				pedeCodigo: i.pedeCodigo,
				modoCaptura: i.modoCaptura,
				capturas,
				rotuloDaAba,
				handlers: {
					qps: i.qps,
					bloqueio: i.ultimoBloqueio,
					mensagem: i.mensagem,
					progressoDoDownload: i.progressoDoDownload,
					aoAbrir: () => void controlador.abrir(),
					aoTentarDeNovo: () => void controlador.abrir(),
					aoBaixar: () => void controlador.baixar(),
					aoVoltar: controlador.voltar,
					aoRecarregar: controlador.recarregar,
					aoNavegar: (u: string) => void controlador.navegar(u),
					aoClicarNaPagina: controlador.clicar,
					aoTecla: controlador.tecla,
					aoAlternarCaptura: () => void controlador.definirModoCaptura(!i.modoCaptura),
					aoPararCaptura: () => controlador.pararCaptura(),
				},
			}}
		/>
	);
}

function Visao({slug, video, ui, dispatchUi, comandos, produto, larguraDaTela = 1440}: PainelDoVideoProps & {produto: ProdutoDoPainel}) {
	const amb = useAmbiente();
	const [filtro, setFiltro] = useState<Filtro>('todos');
	const limites = limitesDoPainel(larguraDaTela, ui.lateralRecolhida);
	const arrastada = ui.larguraDoPainel[ui.aba];
	// O que o humano arrastou vale, dentro dos limites da janela; sem isso, a largura do desenho.
	const largura = ui.painelRecolhido ? LARGURA_DO_PAINEL.recolhido : arrastada !== undefined ? limitar(arrastada, limites) : ui.aba === 'produto' ? LARGURA_DO_PAINEL.produto : LARGURA_DO_PAINEL.video;
	const agora = amb.agora();
	const itens = useMemo(() => itensDoFeed(video, amb.arquivos, agora), [video, amb.arquivos, agora]);
	const filtrados = itens.filter((i) => FILTROS.find((f) => f.id === filtro)!.tipos.length === 0 || FILTROS.find((f) => f.id === filtro)!.tipos.includes(i.tipo));
	const detalhe = ui.itemAberto ? detalheDoItem(video, ui.itemAberto, amb.arquivos, agora) : undefined;
	const legado = video.carga === 'legado';
	const renderAtual = [...video.itens].reverse().find((i) => i.tipoItem === 'prova' || i.tipoItem === 'render')?.id;

	useEffect(() => {
		if (ui.itemAberto) comandos.marcarVisto(slug, ui.itemAberto);
	}, [ui.itemAberto]);

	if (ui.painelRecolhido) {
		return (
			<Coluna e={{width: largura, height: '100%', flexShrink: 0, alignItems: 'center', gap: espaco[2], paddingTop: espaco[2], backgroundColor: cor.ground, borderLeftWidth: 1, borderColor: cor.border}} nome="PainelDoVideo.recolhido" testId="painel-recolhido">
				<Botao familia="semBorda" tamanho="sm" somenteIcone icone="panel-right-open" rotuloAcessivel="Abrir o painel" dica="Abrir o painel" onClick={() => dispatchUi({tipo: 'alternar_painel'})} testId="painel-abrir" />
				<Botao familia="semBorda" tamanho="sm" somenteIcone icone="clapperboard" rotuloAcessivel="Vídeo" dica="Vídeo" onClick={() => dispatchUi({tipo: 'aba', aba: 'video'})} />
				<Botao familia="semBorda" tamanho="sm" somenteIcone icone="globe" rotuloAcessivel="Produto" dica="Produto" onClick={() => dispatchUi({tipo: 'aba', aba: 'produto'})} />
			</Coluna>
		);
	}

	const filtroNo: ReactNode = (
		<Menu
			lado="bottom"
			alinhar="end"
			largura={220}
			itens={FILTROS.map((f) => ({id: f.id, rotulo: f.rotulo, onSelecionar: () => setFiltro(f.id)}))}
			gatilho={({alternar}) => (
				<Botao familia="semBorda" tamanho="sm" icone="chevron-down" onClick={alternar} testId="feed-filtro">{FILTROS.find((f) => f.id === filtro)!.rotulo}</Botao>
			)}
		/>
	);

	return (
		<Linha e={{width: largura, height: '100%', flexShrink: 0}} nome="PainelDoVideo.moldura" testId="painel-do-video">
		<AlcaDoPainel
			largura={largura}
			limites={limites}
			onMudar={(l) => dispatchUi({tipo: 'largura_do_painel', aba: ui.aba, largura: l})}
			onFim={(l) => ui.aba === 'video' && comandos.gravarConfig({larguraDoPainel: l})}
		/>
		<Coluna e={{flexGrow: 1, minWidth: 0, height: '100%', backgroundColor: cor.ground, borderLeftWidth: 1, borderColor: cor.border}} nome="PainelDoVideo">
			<AbasDoPainel aba={ui.aba} produtoEstado={produto.rotuloDaAba} onAba={(aba) => dispatchUi({tipo: 'aba', aba})} onRecolher={() => dispatchUi({tipo: 'alternar_painel'})} />
			{ui.aba === 'video' ? (
				<>
					<Coluna e={{flexShrink: 0, paddingLeft: espaco[3], paddingRight: espaco[3], paddingTop: espaco[3], paddingBottom: espaco[1]}} nome="PainelDoVideo.player">
						<PlayerDoVideo slug={slug} video={video} ui={ui} comandos={comandos} />
					</Coluna>
					{detalhe ? (
						<div testId="painel-detalhe" style={estilo({flexGrow: 1, minHeight: 0, overflowY: 'scroll', paddingLeft: espaco[3], paddingRight: espaco[3], paddingBottom: espaco[3], scrollbarColor: cor.border, scrollbarWidth: 6}, 'PainelDoVideo.detalhe')}>
							<DetalheDoItem
								dados={detalhe}
								onVoltar={() => dispatchUi({tipo: 'fechar_item'})}
								onAbrirGrande={() => dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'tratamento', item: ui.itemAberto!}})}
								onAchado={(id) => {
									const c = detalhe.situacao.tipo === 'pronto' && detalhe.situacao.conteudo.tipo === 'revisao' ? detalhe.situacao.conteudo.achados.find((a) => a.id === id) : undefined;
									if (c?.quadro !== undefined) dispatchUi({tipo: 'buscar_quadro', quadro: c.quadro});
								}}
								onVerRenderAtual={() => renderAtual && dispatchUi({tipo: 'abrir_item', item: renderAtual, abreNoPlayer: true})}
								onPedirRevisao={() => comandos.pedirRevisao(slug)}
							/>
						</div>
					) : legado ? (
						<SemFeed texto="O feed nasce do histórico, que este vídeo não tem." titulo="Vídeos legados não têm feed" />
					) : (
						<Coluna e={{flexGrow: 1, minHeight: 0, paddingTop: espaco[2]}} nome="PainelDoVideo.feed">
							<FeedLista
								itens={filtrados}
								selecionado={ui.itemAberto ?? ui.itemDoPlayer ?? itens.find((i) => i.tipo === 'prova' || i.tipo === 'render')?.id}
								onAbrir={(id) => {
									const doPlayer = itens.find((i) => i.id === id)?.tipo;
									dispatchUi({tipo: 'abrir_item', item: id, abreNoPlayer: doPlayer === 'prova' || doPlayer === 'render'});
								}}
								filtro={itens.length > 0 ? filtroNo : undefined}
							/>
						</Coluna>
					)}
				</>
			) : (
				<div style={estilo({flexGrow: 1, minHeight: 0, overflowY: 'scroll', padding: espaco[3], scrollbarColor: cor.border, scrollbarWidth: 6}, 'PainelDoVideo.produto')}>
					<PainelDoProduto
						fase={produto.fase}
						url={produto.url}
						src={produto.src}
						refDaImagem={produto.refDaImagem}
						capturando={produto.capturando}
						pedeCodigo={produto.pedeCodigo}
						modoCaptura={produto.modoCaptura}
						capturas={produto.capturas}
						totalDeCapturas={6}
						{...produto.handlers}
					/>
				</div>
			)}
		</Coluna>
		</Linha>
	);
}

function SemFeed({titulo, texto}: {titulo: string; texto: string}) {
	return (
		<Coluna e={{flexGrow: 1, minHeight: 0, gap: espaco[3], padding: espaco[3]}} nome="PainelDoVideo.semFeed">
			<Linha e={{height: 20}}>
				<TextoPx tamanho={13} linha={16} peso={500} fixo>Feed</TextoPx>
			</Linha>
			<Coluna e={{alignItems: 'center', gap: 6, paddingTop: espaco[6], paddingBottom: espaco[6], borderWidth: 1, borderColor: cor.divider, borderRadius: 8}} nome="SemFeed">
				<TextoPx tamanho={14} linha={17} peso={500} cor="textMuted" fixo>{titulo}</TextoPx>
				<TextoPx tamanho={13} linha={19} cor="textPlaceholder" alinhar="center" e={{width: 320}}>{texto}</TextoPx>
			</Coluna>
		</Coluna>
	);
}
