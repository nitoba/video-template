// A tela do vídeo (docs/harness/referencias/tela_video.png): a lateral de vídeos, e ao lado o cabeçalho com a trilha das
// fases, o chat com o pi no centro e o painel do vídeo à direita. Pura: lê o modelo e a interface, e pede tudo pelos
// comandos. Cobre os estados 1.1 a 1.7 do desenho (trabalhando, parada, vazio, recém-criado, erro, legado, faixas).
import {useState} from 'react';
import {Botao, EstadoVazio, Faixa, Coluna, Linha, type TomDaFaixa} from '../componentes/base';
import {CabecalhoDoVideo, LateralDeVideos} from '../componentes/moldura';
import {estilo} from '../tema/estilo';
import {cor} from '../tema/tokens';
import type {Comandos} from '../estado/comandos';
import {cabecalhoDoVideo, gastoDaVozNoTotal, resumosDasFases, videosDaLateral} from '../estado/derivados';
import type {ModeloDeTela} from '../estado/modelo';
import {Chat} from './chat/chat';
import {useAgora, useAmbiente} from './contexto';
import {PainelDoVideo} from './painel/painel-do-video';
import type {AcaoUi, Ui} from './ui';

/** Um problema do app inteiro (sem conexão, o pi caiu, vídeo aberto em outro processo): vai numa faixa no topo. */
export interface FaixaDoApp {
	tom: TomDaFaixa;
	/** Em negrito, antes do texto ("Não deu para aprovar"). */
	titulo?: string;
	texto: string;
	acao?: {rotulo: string; onClick: () => void};
	/** Mostra o X para dispensar. */
	onFechar?: () => void;
}

export interface TelaDoVideoProps {
	modelo: ModeloDeTela;
	ui: Ui;
	dispatchUi: (a: AcaoUi) => void;
	comandos: Comandos;
	faixa?: FaixaDoApp;
	/** O texto do composer ao abrir (galeria e testes). */
	rascunhoInicial?: string;
}

export function TelaDoVideo({modelo, ui, dispatchUi, comandos, faixa, rascunhoInicial}: TelaDoVideoProps) {
	const amb = useAmbiente();
	const videos = videosDaLateral(modelo);
	const slug = ui.slug;
	const video = slug ? modelo.abertos[slug] : undefined;
	const emTrabalho = Object.values(video?.sessoes ?? {}).some((s) => s.turno);
	const agora = useAgora(emTrabalho);
	const tituloDaLista = videos.find((v) => v.slug === slug)?.titulo;
	const [larguraDaTela, setLarguraDaTela] = useState(1440);

	return (
		<div testId="tela-do-video" onLayout={(e) => setLarguraDaTela(e.width ?? 1440)} style={estilo({display: 'flex', flexDirection: 'column', flexGrow: 1, minHeight: 0, width: '100%', height: '100%'}, 'TelaDoVideo')}>
			{faixa && <Faixa tom={faixa.tom} titulo={faixa.titulo} acao={faixa.acao} onFechar={faixa.onFechar}>{faixa.texto}</Faixa>}
			<Linha e={{flexGrow: 1, minHeight: 0}} nome="TelaDoVideo.corpo">
				<LateralDeVideos
					videos={videos}
					selecionado={slug}
					recolhida={ui.lateralRecolhida}
					onAlternar={() => dispatchUi({tipo: 'alternar_lateral'})}
					onSelecionar={(s) => dispatchUi({tipo: 'abrir_video', slug: s})}
					onNovoVideo={() => dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'novo'}})}
					onConfiguracoes={() => dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'configuracoes', secao: 'modelos'}})}
					gastoDaVoz={gastoDaVozNoTotal(modelo)}
				/>
				<Coluna e={{flexGrow: 1, flexShrink: 1, minWidth: 0, height: '100%', backgroundColor: cor.ground}} nome="TelaDoVideo.area">
					{modelo.videos === null ? null : videos.length === 0 ? (
						<Centrada>
							<EstadoVazio
								broto="dormindo"
								animar={amb.midia === 'vivo'}
								titulo="Crie o primeiro vídeo"
								texto="O pi conduz o vídeo do pedido à entrega, fase por fase, e para quando precisa de você. Comece pelo pedido: a feature, o repositório e a marca."
								acoes={
									<>
										<Botao familia="principal" icone="plus" onClick={() => dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'novo'}})} testId="vazio-novo-video">Novo vídeo</Botao>
										<Botao familia="comBorda" icone="book-open">Ver o guia de produção</Botao>
									</>
								}
							/>
						</Centrada>
					) : !slug ? (
						<Centrada>
							<EstadoVazio broto="ocioso" animar={amb.midia === 'vivo'} titulo="Escolha um vídeo" texto="Abra um da lateral, ou crie um novo. O pi conversa e trabalha em um vídeo por vez." />
						</Centrada>
					) : (
						<>
							{video && <CabecalhoDoVideo dados={cabecalhoDoVideo(video, tituloDaLista, agora)} resumos={resumosDasFases(video)} animar={amb.midia === 'vivo'} onPedirRevisao={() => comandos.pedirRevisao(slug)} onVerDiferenca={() => dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'diferenca'}})} />}
							{video?.carga === 'erro' ? (
								<Centrada>
									<EstadoVazio
										broto="falhou"
										animar={amb.midia === 'vivo'}
										titulo="Não deu para abrir este vídeo"
										texto={video.erroDeCarga}
										acoes={
											<>
												<Botao familia="comBorda" icone="file-json">Abrir historico.jsonl</Botao>
												<Botao familia="comBorda" icone="rotate-ccw" onClick={() => comandos.abrirVideo(slug)} testId="erro-tentar-de-novo">Tentar de novo</Botao>
											</>
										}
									/>
								</Centrada>
							) : (
								<Linha e={{flexGrow: 1, minHeight: 0}} nome="TelaDoVideo.conteudo">
									<Chat key={slug} slug={slug} video={video} comandos={comandos} dispatchUi={dispatchUi} rascunhoInicial={rascunhoInicial} />
									{video && video.carga !== 'carregando' && <PainelDoVideo key={`painel-${slug}`} slug={slug} video={video} ui={ui} dispatchUi={dispatchUi} comandos={comandos} larguraDaTela={larguraDaTela} />}
								</Linha>
							)}
						</>
					)}
				</Coluna>
			</Linha>
		</div>
	);
}

const Centrada = ({children}: {children: React.ReactNode}) => (
	<Coluna e={{flexGrow: 1, alignItems: 'center', justifyContent: 'center'}} nome="TelaDoVideo.centro">
		{children}
	</Coluna>
);
