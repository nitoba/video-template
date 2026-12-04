// A alça do painel do vídeo: uma faixa de 4 px na borda esquerda que se arrasta para alargar ou estreitar. O GPUIX só entrega o
// movimento do mouse a quem está debaixo dele, então, enquanto se arrasta, a alça ganha uma área larga que acompanha o ponteiro
// (ele nunca sai de baixo dela num movimento normal). Soltar, ou um movimento sem o botão apertado, termina o arrasto.
import {useRef, useState} from 'react';
import {estilo} from '../../tema/estilo';
import {cor} from '../../tema/tokens';
import {larguraDoArrasto, limitar} from './largura';

export const LARGURA_DA_ALCA = 4;
const AREA_DO_ARRASTO = 600;

export interface AlcaDoPainelProps {
	largura: number;
	limites: {minimo: number; maximo: number};
	/** A cada movimento, com a largura já dentro dos limites. */
	onMudar: (largura: number) => void;
	/** Ao soltar, com a largura final (é a hora de gravar). */
	onFim: (largura: number) => void;
}

export function AlcaDoPainel({largura, limites, onMudar, onFim}: AlcaDoPainelProps) {
	const inicio = useRef<{x: number; largura: number; atual: number} | null>(null);
	const [arrastando, setArrastando] = useState(false);

	const terminar = () => {
		const i = inicio.current;
		if (!i) return;
		inicio.current = null;
		setArrastando(false);
		onFim(i.atual);
	};
	const aoApertar = (e: {x?: number; button?: number}) => {
		if (e.x === undefined || (e.button !== undefined && e.button !== 0)) return;
		inicio.current = {x: e.x, largura, atual: largura};
		setArrastando(true);
	};
	const aoMover = (e: {x?: number; pressedButton?: number}) => {
		const i = inicio.current;
		if (!i || e.x === undefined) return;
		if (e.pressedButton !== 0) return terminar();
		const nova = limitar(larguraDoArrasto(i.largura, i.x, e.x), limites);
		if (nova === i.atual) return;
		i.atual = nova;
		onMudar(nova);
	};

	return (
		<div
			testId="painel-alca"
			onMouseDown={aoApertar}
			onMouseMove={aoMover}
			onMouseUp={terminar}
			style={estilo({position: 'relative', width: LARGURA_DA_ALCA, height: '100%', flexShrink: 0, cursor: 'col-resize', backgroundColor: arrastando ? cor.accentBorder : 'transparent', hover: {backgroundColor: arrastando ? cor.accentBorder : cor.tintHover}}, 'PainelDoVideo.alca')}
		>
			{arrastando && <div testId="painel-alca-area" onMouseMove={aoMover} onMouseUp={terminar} style={estilo({position: 'absolute', left: -AREA_DO_ARRASTO / 2, top: 0, width: AREA_DO_ARRASTO, height: '100%'}, 'PainelDoVideo.alcaArea')} />}
		</div>
	);
}
