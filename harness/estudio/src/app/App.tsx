// A raiz do app do Estúdio: liga a ponte (o core e o pi), o store de tela e a interface às telas. Abre na tela do vídeo.
//
// O PONTO ÚNICO PARA TROCAR A PONTE é `criarPonte()` logo abaixo. Por padrão é a ponte de roteiro (vídeos e conversa de
// mentira, sem core, sem pi e sem rede, em `src/ponte/roteiro.ts` e `src/dados/telas.ts`). `ESTUDIO_PONTE=real` escolhe a
// ponte real (`src/ponte/ponte-real.ts`), que fala com o core e com o pi pelo pi-acp, e os arquivos do disco do repositório.
import {useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore} from 'react';
import {criarComandos} from '../estado/comandos';
import {criarStore} from '../estado/store';
import type {Ponte} from '../ponte/contrato';
import {arquivosDoDisco, RAIZ_DO_REPOSITORIO, type Arquivos} from '../estado/arquivos';
import {criarPonteDeRoteiro} from '../ponte/roteiro';
import {ARQUIVOS_DE_EXEMPLO, novoRoteiro} from '../dados/telas';
import {AMBIENTE_PADRAO, ProvedorDeAmbiente, type AmbienteDasTelas} from '../telas/contexto';
import {Estudio} from '../telas/estudio';
import {MedidorDaJanela} from '../telas/medidor';
import {reduzirUi, uiInicial} from '../telas/ui';
import {ProvedorDeConfiguracao, detectaMovimentoReduzido} from '../gpuix/configuracao';

export interface PonteEscolhida {
	ponte: Ponte;
	/** De onde as telas leem o render, as imagens e o texto do tratamento. */
	arquivos: Arquivos;
	/** Os arquivos são os do disco, na pasta do template que a ponte diz estar usando (ela muda quando o dono troca a pasta). */
	doDisco?: boolean;
}

/** Escolhe a ponte do app. Único lugar que sabe qual ponte existe. A real só é carregada quando pedida (ela sobe o pi-acp). */
export function criarPonte(env: Record<string, string | undefined> = process.env): PonteEscolhida {
	if (env.ESTUDIO_PONTE === 'real') {
		const {criarPonteReal} = require('../ponte/ponte-real') as typeof import('../ponte/ponte-real');
		return {ponte: criarPonteReal({raiz: RAIZ_DO_REPOSITORIO}), arquivos: arquivosDoDisco(), doDisco: true};
	}
	// `ESTUDIO_PRIMEIRO_USO=1`: o roteiro nasce sem `estudio.json` (a janela de verificação confere o primeiro uso).
	const configuracao = env.ESTUDIO_PRIMEIRO_USO === '1' ? {primeiroUso: {concluido: false}} : undefined;
	// `ESTUDIO_RECUSAR=aprovar`: o roteiro recusa essa ação com um erro (a janela de verificação confere a faixa de erro).
	const recusar = env.ESTUDIO_RECUSAR ? {[env.ESTUDIO_RECUSAR]: `Recusada de propósito (ESTUDIO_RECUSAR=${env.ESTUDIO_RECUSAR}).`} : undefined;
	return {ponte: criarPonteDeRoteiro(novoRoteiro(), {ritmoDaAbertura: 0.002, configuracao, recusar}), arquivos: ARQUIVOS_DE_EXEMPLO};
}

export interface AppProps {
	/** Injetar uma ponte (testes, janela de verificação); sem ela, `criarPonte()`. */
	ponte?: Ponte;
	ambiente?: Partial<AmbienteDasTelas>;
	/** O vídeo que abre primeiro. */
	slugInicial?: string;
}

export function App({ponte: ponteDada, ambiente, slugInicial = 'validacao-atendimentos-2'}: AppProps) {
	const escolhida = useMemo(() => (ponteDada ? {ponte: ponteDada, arquivos: ARQUIVOS_DE_EXEMPLO} : criarPonte()), [ponteDada]);
	const ponte = escolhida.ponte;
	const store = useMemo(() => criarStore(), []);
	const comandos = useMemo(() => criarComandos(ponte, store), [ponte, store]);
	const modelo = useSyncExternalStore(store.assinar, store.ler);
	const [ui, dispatchUi] = useReducer(reduzirUi, slugInicial, uiInicial);

	useEffect(() => {
		const parar = ponte.assinar((m) => store.despachar(m));
		void ponte.enviar({tipo: 'listar'});
		void ponte.enviar({tipo: 'config_ler'});
		return () => {
			parar();
			void ponte.fechar();
		};
	}, [ponte, store]);

	// O que vale uma vez, quando as preferências chegam: a largura do painel, e o primeiro uso se não há `estudio.json`.
	const configAplicada = useRef(false);
	useEffect(() => {
		if (!modelo.config || configAplicada.current) return;
		configAplicada.current = true;
		const larguraGravada = modelo.config.config.larguraDoPainel;
		if (larguraGravada !== undefined) dispatchUi({tipo: 'largura_do_painel', aba: 'video', largura: larguraGravada});
		if (!modelo.config.arquivoExiste) dispatchUi({tipo: 'primeiro_uso', ativo: true});
	}, [modelo.config]);
	// O que vale ao vivo, cada vez que a ponte diz: o Broto.
	const mostrarBroto = modelo.config?.config.mostrarBroto;
	useEffect(() => {
		if (mostrarBroto !== undefined) dispatchUi({tipo: 'mostrar_broto', valor: mostrarBroto});
	}, [mostrarBroto]);
	// O movimento: o do sistema se lê uma vez (é um processo, não se faz a cada quadro); as Configurações mandam por cima.
	const [sistemaReduz] = useState(() => detectaMovimentoReduzido());
	const movimento = modelo.config?.config.movimento ?? 'sistema';
	const movimentoReduzido = movimento === 'reduzido' || (movimento === 'sistema' && sistemaReduz);

	// O primeiro vídeo da lista abre sozinho quando o vídeo pedido não existe.
	useEffect(() => {
		if (!ui.slug || modelo.videos === null) return;
		if (!modelo.videos.some((v) => v.slug === ui.slug)) {
			const primeiro = modelo.videos.find((v) => !v.legado);
			dispatchUi({tipo: 'abrir_video', slug: primeiro?.slug ?? '', manterDialogo: true});
		}
	}, [modelo.videos, ui.slug]);

	// Na ponte real, os arquivos acompanham a pasta do template em uso: trocá-la nas Configurações muda de onde saem render e imagens.
	const raizEmUso = modelo.config?.raiz;
	const arquivos = useMemo(() => (escolhida.doDisco && raizEmUso ? arquivosDoDisco(raizEmUso) : escolhida.arquivos), [escolhida, raizEmUso]);
	const amb: AmbienteDasTelas = {...AMBIENTE_PADRAO, arquivos, ...ambiente};
	return (
		<ProvedorDeAmbiente valor={amb}>
			<ProvedorDeConfiguracao valor={{movimentoReduzido, mostrarBroto: ui.mostrarBroto}}>
				<MedidorDaJanela />
				<Estudio modelo={modelo} ui={{...ui, slug: ui.slug || undefined}} dispatchUi={dispatchUi} comandos={comandos} />
			</ProvedorDeConfiguracao>
		</ProvedorDeAmbiente>
	);
}
