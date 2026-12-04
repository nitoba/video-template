// __TITULO__, no estilo "luz" (src/kit/luz.tsx; guia, seção "Estilos"). Só a direção visual vem ligada: fundo escuro
// com a luz da marca, contexto no canto, legenda que acende com a voz e a virada para o claro no marco `claro`. A
// estrutura não vem pronta: ela nasce do tratamento.md deste vídeo. Troque a cena-exemplo pelas cenas do storyboard.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {CartaoLuz, ChipLuz, CenaLuz, ContextoLuz, DerivaLuz, EASE, FONTE_LUZ, FundoLuz, LegendaLuz, LuzProvider, paletaLuz, ramp, TituloLuz, useLuz, VideoProvider} from '../../kit';
import {b, BRAND, M, T, TITULO, TRECHOS} from './story';

const PALETA = paletaLuz(BRAND);
/** 0 no escuro, 1 no claro: o claro é a resolução da história (o "depois"). Sem virada, devolva 0. */
const claro = (f: number) => ramp(f, b(M.claro) - 10, b(M.claro) + 18, EASE);

/** Cena-exemplo: um assunto no centro, num cartão solto, com o termo técnico num chip. Apague quando a primeira cena existir. */
const Exemplo: React.FC = () => {
	const {p} = useLuz();
	return (
		<AbsoluteFill>
			<TituloLuz texto={TITULO} em={b(M.inicio) + 4} y={150} size={80} />
			<CartaoLuz x={560} y={330} w={800} h={380}>
				<div style={{padding: '48px 52px', display: 'flex', flexDirection: 'column', gap: 22, alignItems: 'flex-start', fontFamily: FONTE_LUZ}}>
					<ChipLuz texto="termo técnico" />
					<div style={{fontSize: 48, fontWeight: 600, color: p.texto, lineHeight: 1.15}}>Monte as cenas a partir do tratamento.md</div>
				</div>
			</CartaoLuz>
		</AbsoluteFill>
	);
};

export const Video: React.FC = () => (
	<VideoProvider timeline={T} brand={BRAND}>
		<LuzProvider paleta={PALETA} claro={claro}>
			<AbsoluteFill>
				<FundoLuz origem={[960, 540]} />
				<CenaLuz de={M.inicio} ate={M.fecho} entra="corte">
					<DerivaLuz de={M.inicio}>
						<Exemplo />
					</DerivaLuz>
				</CenaLuz>
				<ContextoLuz texto="onde a história acontece" />
				<LegendaLuz trechos={TRECHOS} />
			</AbsoluteFill>
		</LuzProvider>
	</VideoProvider>
);
