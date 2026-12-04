// O Estúdio inteiro numa árvore: a tela do vídeo (ou o primeiro uso) com os diálogos por cima (novo vídeo, paleta,
// configurações, diferença, tratamento grande) e os atalhos de janela. Pura em relação à ponte: lê o modelo, devolve
// pedidos pelos `comandos` e pelo `dispatchUi`. O `App` liga isto à ponte e ao store; a galeria liga a um cenário.
import {useEffect, useMemo} from 'react';
import {Caixa} from '../componentes/base';
import type {Comandos} from '../estado/comandos';
import {paradasPendentesDe, sessaoAtivaDe, videosDaLateral} from '../estado/derivados';
import type {ModeloDeTela} from '../estado/modelo';
import {useAmbiente} from './contexto';
import {aoTeclar, comandoDaTecla, type ComandoDeTecla} from './atalhos';
import {podePedirRevisao} from '../componentes/moldura/logica';
import {Configuracoes} from './dialogos/configuracoes';
import {DiferencaDoDialogo} from './dialogos/diferenca';
import {NovoVideoDialogo} from './dialogos/novo-video';
import {Paleta} from './dialogos/paleta';
import {itensDaPaleta} from './dialogos/paleta-logica';
import {TratamentoGrande} from './dialogos/tratamento-grande';
import {MODELOS_DO_CHAT} from './chat/chat';
import {PrimeiroUso, type SituacaoDoPrimeiroUso} from './primeiro-uso';
import {TelaDoVideo, type FaixaDoApp} from './tela-do-video';
import type {AcaoUi, Ui} from './ui';

export interface EstudioProps {
	modelo: ModeloDeTela;
	ui: Ui;
	dispatchUi: (a: AcaoUi) => void;
	comandos: Comandos;
	faixa?: FaixaDoApp;
	/** Diálogos desenhados no quadro (galeria) em vez da camada de janela. */
	estatico?: boolean;
	rascunhoInicial?: string;
	situacaoDoPrimeiroUso?: SituacaoDoPrimeiroUso;
	/** O passo em que o primeiro uso abre (galeria). */
	passoDoPrimeiroUso?: 1 | 2 | 3;
	/** Estado inicial dos diálogos, para a galeria. */
	inicialDoNovo?: React.ComponentProps<typeof NovoVideoDialogo>['inicial'];
	inicialDaPaleta?: React.ComponentProps<typeof Paleta>['inicial'];
	modoDaDiferenca?: 'lado' | 'unificado';
	salvoInicial?: boolean;
}

/** A faixa do erro que a ponte devolveu a uma ação: no topo da janela, com a mensagem dela, até a pessoa dispensar. */
export const faixaDaFalha = (modelo: ModeloDeTela, comandos: Pick<Comandos, 'dispensarFalha'>): FaixaDoApp | undefined =>
	modelo.falha ? {tom: 'perigo', titulo: modelo.falha.titulo, texto: modelo.falha.texto, onFechar: comandos.dispensarFalha} : undefined;

export function Estudio({modelo, ui, dispatchUi, comandos, faixa, estatico, rascunhoInicial, situacaoDoPrimeiroUso, passoDoPrimeiroUso, inicialDoNovo, inicialDaPaleta, modoDaDiferenca, salvoInicial}: EstudioProps) {
	const amb = useAmbiente();
	const slug = ui.slug;
	const video = slug ? modelo.abertos[slug] : undefined;
	const lateral = videosDaLateral(modelo);
	const d = ui.dialogo;
	// O pi tem login: achado. Sem login e com pi: conectar. Sem pi: não encontrado. Antes de a ponte responder, o padrão.
	const situacaoPelaPonte: SituacaoDoPrimeiroUso | undefined = modelo.config ? (modelo.config.provedores.length > 0 ? 'encontrado' : modelo.config.piEncontrado ? 'padrao' : 'naoEncontrado') : undefined;
	const marcas = useMemo(() => amb.arquivos.idsDeMarca?.(), [amb.arquivos]);
	// Trocar a pasta do template fecha as sessões vivas: as Configurações avisam quantas são e em que vídeos o pi está trabalhando.
	const sessoesDoPi = useMemo(() => {
		const vivas = Object.values(modelo.abertos).flatMap((v) => Object.values(v.sessoes).filter((s) => s.viva && !s.papel).map((s) => ({titulo: v.estado?.briefing.titulo ?? v.slug, trabalhando: s.turno !== null})));
		return {vivas: vivas.length, trabalhando: vivas.filter((x) => x.trabalhando).map((x) => x.titulo)};
	}, [modelo.abertos]);

	// Abrir um vídeo da lateral (ou da paleta) pede o snapshot dele, uma vez.
	useEffect(() => {
		if (slug && !estatico && !modelo.abertos[slug] && modelo.videos?.some((v) => v.slug === slug)) comandos.abrirVideo(slug);
	}, [slug, modelo.videos, estatico]);

	/** Um comando do humano, venha da tecla ou da paleta. */
	const rodar = (comando: ComandoDeTecla) => {
		switch (comando) {
			case 'paleta':
				return dispatchUi({tipo: 'paleta', aberta: !ui.paleta});
			case 'novo':
				return dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'novo'}});
			case 'painel':
				return dispatchUi({tipo: 'alternar_painel'});
			case 'lateral':
				return dispatchUi({tipo: 'alternar_lateral'});
			case 'configuracoes':
				return dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'configuracoes', secao: 'modelos'}});
			case 'aba-video':
				return dispatchUi({tipo: 'aba', aba: 'video'});
			case 'aba-produto':
				return dispatchUi({tipo: 'aba', aba: 'produto'});
		}
		if (!slug) return;
		if (comando === 'aprovar') {
			const p = paradasPendentesDe(video)[0];
			if (p) comandos.aprovar(slug, p.pedido);
		} else if (comando === 'revisar') {
			if (video?.estado && podePedirRevisao({fase: video.estado.fase, legado: false})) comandos.pedirRevisao(slug);
		} else if (comando === 'modelo') {
			const atual = sessaoAtivaDe(video)?.modelo.id;
			if (!atual) return;
			const i = MODELOS_DO_CHAT.findIndex((m) => m.modelo.id === atual);
			comandos.trocarModelo(slug, MODELOS_DO_CHAT[(i + 1) % MODELOS_DO_CHAT.length]!.modelo);
		} else if (comando === 'parar') {
			if (sessaoAtivaDe(video)?.turno) comandos.parar(slug);
		}
	};

	useEffect(() => {
		if (estatico) return;
		return aoTeclar((e) => {
			const comando = comandoDaTecla(e);
			if (comando) return rodar(comando);
			// Esc fecha o detalhe do item no painel, se nada mais está aberto por cima.
			if ((e.key ?? '').toLowerCase() === 'escape' && ui.itemAberto && !ui.paleta && !ui.dialogo) dispatchUi({tipo: 'fechar_item'});
		});
	}, [estatico, ui.paleta, ui.dialogo, ui.itemAberto, ui.painelRecolhido, ui.lateralRecolhida, slug, video]);

	const executarDaPaleta = (id: string) => {
		const [tipo, resto] = id.split(':') as [string, string];
		if (tipo === 'video') return dispatchUi({tipo: 'abrir_video', slug: resto});
		const comando: ComandoDeTecla | undefined = {aprovar: 'aprovar', revisar: 'revisar', novo: 'novo', painel: 'painel', config: 'configuracoes', modelo: 'modelo'}[resto] as ComandoDeTecla | undefined;
		if (comando) rodar(comando);
	};

	const tratamento = d?.tipo === 'tratamento' ? video?.itens.find((i) => i.id === d.item) : undefined;
	const fecharDialogo = () => dispatchUi({tipo: 'dialogo', dialogo: undefined});

	return (
		<Caixa e={{position: 'relative', display: 'flex', flexDirection: 'column', flexGrow: 1, minHeight: 0, width: '100%', height: '100%'}} nome="Estudio" testId="estudio">
			{ui.primeiroUso ? (
				<PrimeiroUso
					situacao={situacaoDoPrimeiroUso ?? situacaoPelaPonte}
					passoInicial={passoDoPrimeiroUso}
					provedores={modelo.config?.provedores}
					pastaInicial={modelo.config?.raiz}
					onProcurar={comandos.lerConfig}
					onValidarPasta={comandos.validarPasta}
					onConcluir={async (e) => {
						// As mesmas preferências das Configurações: o que o primeiro uso escolhe é o que elas passam a mostrar.
						const r = await comandos.gravarConfig({modelo: e.modelo, raciocinio: e.raciocinio, pastaDoTemplate: e.pasta, primeiroUso: {concluido: true, modelo: e.modelo, ...(e.provedor && {provedor: e.provedor})}});
						if (r.ok) dispatchUi({tipo: 'primeiro_uso', ativo: false});
						return r;
					}}
				/>
			) : (
				<TelaDoVideo modelo={modelo} ui={ui} dispatchUi={dispatchUi} comandos={comandos} faixa={faixa ?? faixaDaFalha(modelo, comandos)} rascunhoInicial={rascunhoInicial} />
			)}
			<NovoVideoDialogo
				aberto={d?.tipo === 'novo'}
				onMudar={(a) => !a && fecharDialogo()}
				slugsExistentes={lateral.map((v) => v.slug)}
				legados={lateral.filter((v) => v.legado).map((v) => v.slug)}
				marcas={marcas}
				onCriar={comandos.criarVideo}
				onCriado={(s) => dispatchUi({tipo: 'abrir_video', slug: s})}
				estatico={estatico}
				inicial={inicialDoNovo}
			/>
			<Paleta aberta={ui.paleta} onFechar={() => dispatchUi({tipo: 'paleta', aberta: false})} itens={itensDaPaleta(modelo, slug)} onExecutar={executarDaPaleta} estatico={estatico} inicial={inicialDaPaleta} />
			<Configuracoes
				aberta={d?.tipo === 'configuracoes'}
				secao={d?.tipo === 'configuracoes' ? d.secao : 'modelos'}
				onSecao={(secao) => dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'configuracoes', secao}})}
				onFechar={fecharDialogo}
				mostrarBroto={ui.mostrarBroto}
				onMostrarBroto={(valor) => (dispatchUi({tipo: 'mostrar_broto', valor}), comandos.gravarConfig({mostrarBroto: valor}))}
				estatico={estatico}
				salvoInicial={salvoInicial}
				config={modelo.config}
				onGravar={comandos.gravarConfig}
				onValidarPasta={comandos.validarPasta}
				sessoes={sessoesDoPi}
			/>
			<DiferencaDoDialogo aberta={d?.tipo === 'diferenca'} onFechar={fecharDialogo} video={video} arquivos={amb.arquivos} onPedirNova={(fase) => slug && comandos.enviar(slug, `Peça uma nova aprovação do ${fase}.`, 'agora')} estatico={estatico} modoInicial={modoDaDiferenca} />
			<TratamentoGrande
				aberto={d?.tipo === 'tratamento'}
				onFechar={fecharDialogo}
				titulo={tratamento?.titulo ?? 'Tratamento'}
				texto={tratamento?.artefatos[0] ? amb.arquivos.texto(tratamento.artefatos[0].caminho) : undefined}
				estatico={estatico}
			/>
		</Caixa>
	);
}
