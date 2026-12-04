// Auxiliar das seções de telas inteiras: monta um cenário do roteiro (`dados/telas.ts`) e desenha o Estúdio nele, em mídia
// estática (sem ffmpeg nem Chrome), com a interface local. Começa vazio e preenche no segundo quadro: o cenário toca o
// roteiro com um relógio de mentira, o que é assíncrono.
import {useEffect, useReducer, useState} from 'react';
import {comandosMudos} from '../../estado/comandos';
import {ARQUIVOS_COM_TRATAMENTO_MUDADO, ARQUIVOS_DE_EXEMPLO, montarCenario, type Cenario, type CenarioPronto} from '../../dados/telas';
import {ProvedorDeConfiguracao} from '../../gpuix/configuracao';
import {ProvedorDeAmbiente} from '../../telas/contexto';
import {Estudio, type EstudioProps} from '../../telas/estudio';
import {reduzirUi, uiInicial, type Ui} from '../../telas/ui';
import {Caixa} from '../../componentes/base';
import {cor} from '../../tema/tokens';

export interface TelaDeCenarioProps extends Partial<Omit<EstudioProps, 'modelo' | 'ui' | 'dispatchUi'>> {
	cenario: Cenario;
	/** Quanto tempo de mentira o roteiro toca (ms). */
	ms?: number;
	ui?: Partial<Ui>;
	/** Mexe no cenário depois de montado (uma ação, um snapshot). */
	depois?: (c: CenarioPronto) => Promise<void>;
	arquivosComTratamentoMudado?: boolean;
}

export function TelaDeCenario({cenario, ms, ui: uiDada, depois, arquivosComTratamentoMudado, ...resto}: TelaDeCenarioProps) {
	const [pronto, setPronto] = useState<CenarioPronto | null>(null);
	useEffect(() => {
		let vivo = true;
		void montarCenario(cenario, ms).then(async (c) => {
			await depois?.(c);
			if (vivo) setPronto({...c, modelo: c.store.ler()});
		});
		return () => {
			vivo = false;
		};
	}, [cenario]);
	const [ui, dispatchUi] = useReducer(reduzirUi, undefined, () => ({...uiInicial(), ...uiDada}));
	useEffect(() => {
		if (pronto && ui.slug === undefined && cenario !== 'vazio') dispatchUi({tipo: 'abrir_video', slug: pronto.slug});
	}, [pronto]);
	if (!pronto) return <Caixa e={{flexGrow: 1, backgroundColor: cor.ground}} nome="TelaDeCenario.carregando" />;
	const slug = ui.slug ?? (cenario === 'vazio' ? undefined : pronto.slug);
	return (
		<ProvedorDeAmbiente valor={{arquivos: arquivosComTratamentoMudado ? ARQUIVOS_COM_TRATAMENTO_MUDADO : ARQUIVOS_DE_EXEMPLO, midia: 'estatico', agora: () => pronto.agora, urlDoProduto: 'localhost:4200/#/operacoes/validacao'}}>
			<ProvedorDeConfiguracao valor={{movimentoReduzido: true, mostrarBroto: ui.mostrarBroto}}>
				<Estudio modelo={pronto.modelo} ui={{...ui, slug}} dispatchUi={dispatchUi} comandos={comandosMudos} estatico {...resto} />
			</ProvedorDeConfiguracao>
		</ProvedorDeAmbiente>
	);
}
