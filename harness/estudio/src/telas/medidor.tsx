// Só para a verificação em janela: com `ESTUDIO_MEDIDAS=<arquivo>`, grava a cada 250 ms quantos quadros a janela já pintou
// (o contador do overlay de depuração do GPUIX). Quem lê é `scripts/janela-telas.ts`, para provar que o Broto e o Indicador
// animam de verdade: parados, a janela quase não pinta; animando, pinta perto de 30 quadros por segundo.
import {useEffect} from 'react';
import {useGpuix} from '@gpuix/react';

export function MedidorDaJanela() {
	const {renderer} = useGpuix();
	useEffect(() => {
		const arquivo = process.env.ESTUDIO_MEDIDAS;
		if (!arquivo || !renderer?.getDebugFrameOverlayStats) return;
		renderer.setDebugFrameOverlay?.('minimal');
		const id = setInterval(() => {
			const st = renderer.getDebugFrameOverlayStats?.();
			if (st) void Bun.write(arquivo, JSON.stringify({t: Date.now(), frames: st.frames}));
		}, 250);
		return () => clearInterval(id);
	}, [renderer]);
	return null;
}
