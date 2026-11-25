// Piloto RemoCN: três componentes do registro (src/components/remocn) com captura real e a marca Agrotrace.
// Não é um vídeo de feature: serve para julgar se os componentes entram no kit. Tempos da folha em segundos (beat 30).
import type {Caption} from '@remotion/captions';
import React from 'react';
import {AbsoluteFill, Sequence, staticFile} from 'remotion';
import {CaptionKaraoke} from '@/components/remocn/caption-karaoke';
import {RollingNumber} from '@/components/remocn/rolling-number';
import {ScreenshotTour} from '@/components/remocn/screenshot-tour';
import {agrotrace as marca} from '../../brands/agrotrace';
import {Paper} from '../../kit';

const TOUR = 300;
const NUMERO = 120;
export const TOTAL = TOUR + NUMERO;

// Regiões em pixels da captura (2880x1800).
const PARADAS = [
	{x: 369, y: 470, width: 2124, height: 286, label: 'Liga a validação do programa'},
	{x: 369, y: 866, width: 402, height: 74, label: 'Sete verificações ativas'},
	{x: 819, y: 1271, width: 1674, height: 181, label: 'RAT ausente gera alerta alto'},
];

// Fala 3 da Validação com tempos aproximados (proporcionais ao tamanho da palavra), não medidos na voz.
const legenda = (texto: string, iniMs: number, fimMs: number): Caption[] => {
	const palavras = texto.split(' ');
	const total = palavras.reduce((s, p) => s + p.length + 1, 0);
	let t = iniMs;
	return palavras.map((p, i) => {
		const dur = ((p.length + 1) / total) * (fimMs - iniMs);
		const c: Caption = {text: i === 0 ? p : ` ${p}`, startMs: t, endMs: t + dur, timestampMs: t + dur / 2, confidence: 1};
		t += dur;
		return c;
	});
};
const FALA = legenda('A conferência só acontece na exportação, quando o zip vai para a JBS.', 600, 4600);

export const Video: React.FC = () => (
	<AbsoluteFill>
		<Paper color={marca.cores.papel} />
		<Sequence durationInFrames={TOUR}>
			<ScreenshotTour
				src={staticFile('exemplo-validacao/cms/03-verificacoes.jpg')}
				screenshotWidth={2880}
				screenshotHeight={1800}
				stops={PARADAS}
				framesPerStop={70}
				theme="light"
				background="transparent"
				accent={marca.cores.acentoEscuro}
				fontFamily={marca.fontes.ui}
			/>
			{/* A interface é clara: a legenda vai num cartão de papel, sem a sombra pensada para vídeo escuro. */}
			<AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 56}}>
				<CaptionKaraoke
					captions={FALA}
					fontSize={50}
					fontWeight={600}
					shadow={false}
					color="rgba(31,58,14,0.45)"
					activeColor="#1f3a0e"
					style={{fontFamily: marca.fontes.ui, maxWidth: 1500, background: marca.cores.papel, padding: '14px 32px', borderRadius: 18, boxShadow: '0 10px 30px rgba(31,58,14,0.18)'}}
				/>
			</AbsoluteFill>
		</Sequence>
		<Sequence from={TOUR} durationInFrames={NUMERO}>
			{/* O RollingNumber é um AbsoluteFill centrado: o rótulo vai abaixo do centro, não no fluxo. */}
			<RollingNumber from={0} to={3736} fontSize={220} color={marca.cores.acentoEscuro} />
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', paddingTop: 330}}>
				<div style={{fontFamily: marca.fontes.ui, fontSize: 44, color: '#1f3a0e'}}>atendimentos concluídos</div>
			</AbsoluteFill>
		</Sequence>
	</AbsoluteFill>
);
