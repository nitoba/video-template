// CheckWork (violeta e verde "check"). Tokens de design/design-system-checkwork.pen, no CHECKWORK-MONOREPO:
// escalas violet, check e ink; display Plus Jakarta Sans, UI Inter, números em JetBrains Mono.
// O app é claro (bg-page ink-50) com a sidebar escura (#15112B); a capa e o ícone usam o violet-night #0B0820.
// Regra da marca (board "02 · Cor"): violeta para decidir, verde para concluir.
import React from 'react';
import {INTER, JAKARTA, MONO} from '../core/fonts';
import {IbsLogo} from './agrotrace';
import {CHECK_FILL_PATH, CHECK_PATH, HEX_PATH, MARK_VIEWBOX} from './paths-checkwork';
import type {Brand} from './types';

/** Escalas do design system (violet, check, ink) e as superfícies do app. */
export const CW = {
	v50: '#F6F1FF', v100: '#EDE3FF', v200: '#DCC9FF', v300: '#C2A1FF', v400: '#A472FF', v500: '#8F4DFF', v600: '#7916FF', v700: '#6610DB', v800: '#530FAF', v900: '#430E8C', v950: '#290660',
	c50: '#EDFDF4', c300: '#6DEBA4', c400: '#3EE68A', c500: '#1AE06C', c600: '#0DAC4F', c700: '#0E8741',
	ink0: '#FFFFFF', ink50: '#F8F8FB', ink100: '#F1F1F6', ink200: '#E4E4EC', ink300: '#D0D0DC', ink400: '#A0A0B2', ink500: '#74748A', ink700: '#3D3D51', ink900: '#17172A', ink950: '#0D0D1A',
	sidebar: '#15112B',
	/** Fundo do ícone do app e da capa do design system. */
	night: '#0B0820',
};

/** Tema de movimento do CheckWork (tinta ink, cartão branco), para o MotionProvider dos vídeos da marca. */
export const temaCheckwork = {ink: CW.ink900, inkSoft: CW.ink500, card: CW.ink0, track: CW.ink100};

/** Logo/Mark: hexágono em degradê violeta e o check verde. `check` (0 a 1) desenha o traço. */
export const CheckMark: React.FC<{size: number; check?: number}> = ({size, check = 1}) => (
	<svg width={size} height={(size * 71) / 73} viewBox={MARK_VIEWBOX} style={{overflow: 'visible'}}>
		<defs>
			<linearGradient id="cw-hex" x1="1" y1="0" x2="0" y2="1">
				<stop offset="0" stopColor={CW.v500} />
				<stop offset="1" stopColor={CW.v600} />
			</linearGradient>
		</defs>
		<path d={HEX_PATH} fill="url(#cw-hex)" />
		<path d={CHECK_PATH} fill="none" stroke={CW.c500} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - check} />
	</svg>
);

/** Logo/Full (174 × 35 no .pen): marca + "checkwork" em Plus Jakarta Sans 800. */
export const CheckLogo: React.FC<{width: number; color?: string}> = ({width, color = '#fff'}) => {
	const h = (width * 35) / 174;
	return (
		<div style={{display: 'inline-flex', alignItems: 'center', gap: h * 0.28, width, height: h}}>
			<CheckMark size={h * 1.03} />
			<span style={{fontFamily: JAKARTA, fontWeight: 800, fontSize: h * 0.69, letterSpacing: '-0.025em', color, lineHeight: 1}}>checkwork</span>
		</div>
	);
};

export const checkwork: Brand = {
	id: 'checkwork',
	nome: 'CheckWork',
	cores: {acento: CW.v400, acentoClaro: CW.v300, acentoEscuro: CW.v600, textoClaro: '#F4F4F8', vidro: 'rgba(13,13,26,0.86)', perigo: '#DC2626', ok: CW.c600, papel: CW.ink50, papelLinha: '23,23,42'},
	tintaEscura: '121,22,255',
	ceus: {
		principal: {a: CW.night, b: CW.v800, c: CW.v950, d: CW.v400},
		alerta: {a: '#140506', b: '#5a1414', c: '#2c0a0a', d: '#ff6b6b'},
		frio: {a: '#060d1c', b: '#123d6b', c: '#0b2340', d: '#5db4ff'},
	},
	fontes: {display: JAKARTA, ui: INTER, mono: MONO},
	Logo: CheckLogo,
	logoParticulas: {paths: [HEX_PATH, CHECK_FILL_PATH], viewBox: [73, 71], cores: [CW.v400, CW.v600, CW.c500]},
	Rodape: IbsLogo,
};
