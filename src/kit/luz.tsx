// Estilo "luz" (aprovado no vídeo performance-dev, 12/2026): um assunto no centro cercado de vazio, a cor na luz
// desfocada do fundo, componentes soltos (cartões, chips, terminais) em vez de telas inteiras, títulos grandes que
// entram com desfoque de movimento e a legenda que acende palavra por palavra. Princípios tirados de vídeos do
// Google; as cores saem sempre da marca (paletaLuz), nunca das referências. Guia: seção "Estilos".
import React, {createContext, useContext} from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import type {Brand} from '../brands/types';
import {GOOGLE_SANS, GOOGLE_SANS_CODE} from '../core/fonts';
import {OUT, ramp, useB, useBrand} from './timeline';

export const FONTE_LUZ = GOOGLE_SANS;
export const FONTE_LUZ_MONO = GOOGLE_SANS_CODE;

const rgb = (hex: string) => hex.replace('#', '').match(/\w\w/g)!.map((h) => parseInt(h, 16));
/** Mistura duas cores hex (u = 0 → a, u = 1 → c). */
export const misturar = (a: string, c: string, u: number) => {
	const pa = rgb(a);
	const pc = rgb(c);
	return `#${pa.map((v, i) => Math.round(v + (pc[i] - v) * u).toString(16).padStart(2, '0')).join('')}`;
};
export const comAlfa = (hex: string, a: number) => `rgba(${rgb(hex).join(',')},${a})`;

/**
 * A paleta do estilo, derivada da marca. Cada papel tem um significado fixo no vídeo inteiro:
 * `luz` = espera e base; `alerta` = limite, falha, o "antes"; `medio` = trabalho em andamento;
 * `acento` = o que importa agora e o "depois"; o claro (`papel` e `tinta`) é a resolução.
 */
export type PaletaLuz = {
	fundo: string;
	luz: string;
	luzFunda: string;
	acento: string;
	acentoClaro: string;
	acentoEscuro: string;
	medio: string;
	suave: string;
	alerta: string;
	alertaFundo: string;
	texto: string;
	textoSuave: string;
	neutro: string;
	papel: string;
	tinta: string;
	tintaSuave: string;
	antes: string;
};
export const paletaLuz = (brand: Brand, ajustes: Partial<PaletaLuz> = {}): PaletaLuz => {
	const {cores, ceus, logoParticulas} = brand;
	const tinta = misturar(ceus.principal.a, ceus.principal.c, 0.5);
	return {
		fundo: ceus.principal.a,
		luz: ceus.principal.b,
		luzFunda: ceus.principal.c,
		acento: cores.acento,
		acentoClaro: cores.acentoClaro,
		acentoEscuro: cores.acentoEscuro,
		medio: logoParticulas.cores[1],
		suave: logoParticulas.cores[2],
		alerta: ceus.alerta.d,
		alertaFundo: ceus.alerta.b,
		texto: cores.textoClaro,
		textoSuave: comAlfa(cores.textoClaro, 0.72),
		neutro: misturar(ceus.principal.a, cores.acentoEscuro, 0.35),
		papel: cores.papel,
		tinta,
		tintaSuave: comAlfa(tinta, 0.66),
		antes: misturar(cores.perigo, '#000000', 0.18),
		...ajustes,
	};
};

type Ctx = {p: PaletaLuz; claro: (f: number) => number};
const LuzCtx = createContext<Ctx | null>(null);

/**
 * Liga o estilo. `claro(f)` diz, para cada quadro, quanto o vídeo já virou para o claro (0 = escuro, 1 = claro);
 * sem ele o vídeo fica escuro do começo ao fim.
 */
export const LuzProvider: React.FC<{paleta: PaletaLuz; claro?: (f: number) => number; children: React.ReactNode}> = ({paleta, claro = () => 0, children}) => (
	<LuzCtx.Provider value={{p: paleta, claro}}>{children}</LuzCtx.Provider>
);
/** A paleta, o quanto o quadro atual está claro e a cor de texto certa para ele. */
export const useLuz = () => {
	const ctx = useContext(LuzCtx);
	const brand = useBrand();
	const f = useCurrentFrame();
	const p = ctx?.p ?? paletaLuz(brand);
	const claro = ctx ? ctx.claro(f) : 0;
	return {p, claro, texto: misturar(p.texto, p.tinta, claro), realce: misturar(p.acentoClaro, p.acentoEscuro, claro)};
};

/** Campo de luz desfocado que respira: a cor de cada estado mora aqui (função pura do quadro). */
export const CampoLuz: React.FC<{x: number; y: number; w: number; h: number; cor: string; forca: number; fase?: number; blend?: 'screen' | 'normal'}> = ({x, y, w, h, cor, forca, fase = 0, blend = 'screen'}) => {
	const f = useCurrentFrame();
	if (forca <= 0.002) return null;
	const resp = 1 + 0.06 * Math.sin((f / 30) * ((2 * Math.PI) / 6) + fase);
	const dx = 18 * Math.sin((f / 30) * 0.35 + fase);
	return (
		<div
			style={{
				position: 'absolute',
				left: x - (w * resp) / 2 + dx,
				top: y - (h * resp) / 2,
				width: w * resp,
				height: h * resp,
				background: `radial-gradient(ellipse at center, ${cor} 0%, transparent 68%)`,
				opacity: Math.min(1, forca),
				mixBlendMode: blend,
			}}
		/>
	);
};

/**
 * O fundo do estilo: a base escura com a luz baixa no horizonte; quando `claro` sobe, o papel da marca se abre em
 * círculo a partir de `origem` (o objeto que "resolve" a história) e a luz vira o acento claro.
 */
export const FundoLuz: React.FC<{origem?: [number, number]; children?: React.ReactNode}> = ({origem = [960, 540], children}) => {
	const {p, claro} = useLuz();
	const escuro = 1 - claro;
	return (
		<AbsoluteFill style={{background: p.fundo, overflow: 'hidden'}}>
			<CampoLuz x={960} y={1180} w={2600} h={900} cor={p.luz} forca={0.75 * escuro} />
			<CampoLuz x={420} y={980} w={1400} h={700} cor={p.luzFunda} forca={0.9 * escuro} fase={2} />
			{children}
			{claro > 0 && <AbsoluteFill style={{background: p.papel, clipPath: `circle(${claro * 2400}px at ${origem[0]}px ${origem[1]}px)`}} />}
			<CampoLuz x={1400} y={1000} w={2200} h={900} cor={p.acentoClaro} forca={0.55 * claro} blend="normal" fase={1} />
			<CampoLuz x={300} y={-60} w={1600} h={700} cor={p.suave} forca={0.8 * claro} blend="normal" fase={3} />
		</AbsoluteFill>
	);
};

/** Título em kinetic type: palavra por palavra, de 135% a 100% com desfoque de movimento. `em`/`sai` em quadros. */
export const TituloLuz: React.FC<{texto: string; em: number; sai?: number; y: number; size: number; cor?: string; destaque?: string[]; corDestaque?: string; peso?: number}> = ({
	texto,
	em,
	sai,
	y,
	size,
	cor,
	destaque = [],
	corDestaque,
	peso = 600,
}) => {
	const f = useCurrentFrame();
	const luz = useLuz();
	const palavras = texto.split(' ');
	const saida = sai === undefined ? 0 : ramp(f, sai, sai + 10, OUT);
	if (f < em || saida >= 1) return null;
	return (
		<div
			style={{
				position: 'absolute',
				left: 0,
				right: 0,
				top: y,
				display: 'flex',
				justifyContent: 'center',
				gap: size * 0.26,
				fontFamily: FONTE_LUZ,
				fontWeight: peso,
				fontSize: size,
				letterSpacing: -size * 0.025,
				lineHeight: 1,
				opacity: 1 - saida,
				filter: saida > 0 ? `blur(${saida * 16}px)` : undefined,
				transform: `translateY(${-saida * 24}px)`,
			}}
		>
			{palavras.map((p, i) => {
				const u = ramp(f, em + i * 4, em + i * 4 + 9, OUT);
				return (
					<span
						key={i}
						style={{
							display: 'inline-block',
							color: destaque.includes(p) ? (corDestaque ?? luz.realce) : (cor ?? luz.texto),
							opacity: u,
							transform: `translateX(${(1 - u) * 46}px) scale(${1 + 0.35 * (1 - u)})`,
							filter: u < 1 ? `blur(${(1 - u) * 14}px)` : undefined,
						}}
					>
						{p}
					</span>
				);
			})}
		</div>
	);
};

/** Onde estamos: o logo da marca e o lugar (ex.: "ambiente de desenvolvimento"), fixos no canto. `ate` em quadros. */
export const ContextoLuz: React.FC<{texto: string; ate?: number}> = ({texto, ate}) => {
	const f = useCurrentFrame();
	const brand = useBrand();
	const {texto: cor} = useLuz();
	const u = ramp(f, 0, 14, OUT);
	const sai = ate === undefined ? 0 : ramp(f, ate - 20, ate, OUT);
	return (
		<div style={{position: 'absolute', left: 72, top: 60, display: 'flex', alignItems: 'center', gap: 22, opacity: (0.5 + 0.4 * u) * (1 - sai), transform: `translateY(${(1 - u) * -10}px)`}}>
			<brand.Logo width={220} color={cor} />
			<div style={{width: 1, height: 30, background: cor, opacity: 0.35}} />
			<div style={{fontFamily: FONTE_LUZ, fontSize: 34, fontWeight: 500, color: cor, opacity: 0.9}}>{texto}</div>
		</div>
	);
};

export type TransicaoLuz = 'zoom' | 'recuo' | 'chicoteE' | 'chicoteD' | 'corte';

/**
 * Uma cena entre dois marcos (em tempos da música), com entrada e saída que dizem a intenção: chicote = próximo
 * assunto do mesmo nível (as duas cenas se empurram); zoom = entrar no detalhe; recuo = sair para o todo.
 */
export const CenaLuz: React.FC<{de: number; ate: number; entra?: TransicaoLuz; sai?: TransicaoLuz; children: React.ReactNode}> = ({de, ate, entra = 'zoom', sai = 'corte', children}) => {
	const f = useCurrentFrame();
	const b = useB();
	const A = b(de);
	const Z = b(ate);
	const chicote = (x: TransicaoLuz) => x === 'chicoteE' || x === 'chicoteD';
	const preE = chicote(entra) ? 6 : entra === 'corte' ? 0 : 4;
	const posS = chicote(sai) ? 8 : 0;
	if (f < A - preE || f >= Z + posS) return null;
	const e = entra === 'corte' ? 1 : ramp(f, A - preE, A + 16, OUT);
	const s = sai === 'corte' ? 0 : ramp(f, chicote(sai) ? Z - 8 : Z - 9, chicote(sai) ? Z + posS : Z - 1, (x) => x * x);
	const ent = 1 - e;
	let tx = 0;
	let sc = 1;
	let blur = 0;
	let op = 1;
	if (entra === 'zoom') [sc, blur, op] = [sc * (1 + 0.08 * ent), blur + 14 * ent, op * e];
	if (entra === 'recuo') [sc, blur, op] = [sc * (1 - 0.1 * ent), blur + 10 * ent, op * e];
	if (entra === 'chicoteE') [tx, blur, op] = [tx + 900 * ent, blur + 18 * ent, op * Math.min(1, e * 1.6)];
	if (entra === 'chicoteD') [tx, blur, op] = [tx - 900 * ent, blur + 18 * ent, op * Math.min(1, e * 1.6)];
	if (sai === 'zoom') [sc, blur, op] = [sc * (1 + 0.12 * s), blur + 14 * s, op * (1 - s)];
	if (sai === 'recuo') [sc, blur, op] = [sc * (1 - 0.12 * s), blur + 12 * s, op * (1 - s)];
	if (sai === 'chicoteE') [tx, blur, op] = [tx - 900 * s, blur + 18 * s, op * (1 - s)];
	if (sai === 'chicoteD') [tx, blur, op] = [tx + 900 * s, blur + 18 * s, op * (1 - s)];
	return <AbsoluteFill style={{opacity: op, transform: `translateX(${tx}px) scale(${sc})`, filter: blur > 0.3 ? `blur(${Math.min(blur, 18)}px)` : undefined}}>{children}</AbsoluteFill>;
};

/** A câmera nunca para: o plano fica um pouco inclinado e respira. `de` em tempos da música. */
export const DerivaLuz: React.FC<{de: number; inclina?: number; children: React.ReactNode}> = ({de, inclina = 4, children}) => {
	const f = useCurrentFrame();
	const b = useB();
	const t = (f - b(de)) / 30;
	const s = 0.985 + 0.003 * t;
	const ry = inclina * Math.sin(t * 0.35 + 0.6) * 0.8;
	const rx = 2.5 + 1.2 * Math.sin(t * 0.5);
	return (
		<AbsoluteFill style={{perspective: 2000, perspectiveOrigin: '50% 45%'}}>
			<AbsoluteFill style={{transform: `scale(${s}) rotateX(${rx}deg) rotateY(${ry}deg)`, transformStyle: 'preserve-3d'}}>{children}</AbsoluteFill>
		</AbsoluteFill>
	);
};

/** Cartão escuro arredondado, solto no espaço. Mantenha 58 px de margem das bordas (área segura). */
export const CartaoLuz: React.FC<{x: number; y: number; w: number; h: number; borda?: string; style?: React.CSSProperties; children?: React.ReactNode}> = ({x, y, w, h, borda, style, children}) => {
	const {p} = useLuz();
	return (
		<div
			style={{
				position: 'absolute',
				left: x,
				top: y,
				width: w,
				height: h,
				borderRadius: 32,
				background: `linear-gradient(180deg, ${comAlfa(misturar(p.fundo, p.acentoEscuro, 0.22), 0.92)}, ${comAlfa(misturar(p.fundo, p.acentoEscuro, 0.08), 0.94)})`,
				border: `1px solid ${borda ?? comAlfa(p.acentoClaro, 0.16)}`,
				boxShadow: '0 40px 80px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.05)',
				overflow: 'hidden',
				...style,
			}}
		>
			{children}
		</div>
	);
};

/** Chip de termo técnico em mono: o nome de verdade na tela, a explicação na fala. */
export const ChipLuz: React.FC<{texto: string; cor?: string; fundo?: string; size?: number}> = ({texto, cor, fundo, size = 30}) => {
	const {p} = useLuz();
	const c = cor ?? p.acentoClaro;
	return (
		<span style={{display: 'inline-block', padding: `${size * 0.4}px ${size * 0.8}px`, borderRadius: 99, background: fundo ?? comAlfa(p.acento, 0.12), border: `1px solid ${comAlfa(c.startsWith('#') ? c : p.acentoClaro, 0.34)}`, color: c, fontFamily: FONTE_LUZ_MONO, fontSize: size, whiteSpace: 'nowrap'}}>
			{texto}
		</span>
	);
};

// ---------- Legenda que acende palavra por palavra ----------

export type FalaLuz = {ini: number; fim: number; texto: string; voz?: string};
export type TrechoLuz = {ini: number; fim: number; texto: string; voz?: string};

/**
 * Quebra cada fala em trechos de até `max` caracteres (no máximo duas linhas) e reparte o tempo pelo número de
 * letras. `paraTela` troca o que a voz lê pelo que a tela mostra (tags [curious] saem; "á pê í" vira "API").
 */
export const trechosDaNarracao = (falas: FalaLuz[], paraTela: [RegExp, string][] = [], max = 70): TrechoLuz[] => {
	const telar = (t: string) => [[/\[[^\]]+\]\s*/g, ''] as [RegExp, string], ...paraTela].reduce((s, [r, v]) => s.replace(r, v), t);
	return falas.flatMap((fala) => {
		const texto = telar(fala.texto);
		const partes = texto.match(/[^.?!;]+[.?!;]*\s*/g) ?? [texto];
		const blocos: string[] = [];
		for (const p of partes.map((x) => x.trim()).filter(Boolean)) {
			const ultimo = blocos[blocos.length - 1];
			if (ultimo && `${ultimo} ${p}`.length <= max) blocos[blocos.length - 1] = `${ultimo} ${p}`;
			else blocos.push(p);
		}
		const total = blocos.reduce((s, x) => s + x.length, 0);
		const dur = fala.fim - fala.ini;
		let acc = 0;
		return blocos.map((x) => {
			const ini = fala.ini + (acc / total) * dur;
			acc += x.length;
			return {ini, fim: fala.ini + (acc / total) * dur, texto: x, voz: fala.voz};
		});
	});
};
/** Para o `conferir` (story.ts › LEGENDAS): [início, fim, texto] em segundos. */
export const legendasDosTrechos = (trechos: TrechoLuz[]): [number, number, string][] => trechos.map((t) => [t.ini, t.fim + 0.35, t.texto]);

/** A legenda: nasce apagada (32%) e acende no ritmo da fala; `vozQuePergunta` ganha a cor suave da marca. */
export const LegendaLuz: React.FC<{trechos: TrechoLuz[]; vozQuePergunta?: string}> = ({trechos, vozQuePergunta = 'R'}) => {
	const f = useCurrentFrame();
	const {p, claro, texto} = useLuz();
	const t = f / 30;
	const atual = trechos.find((x) => t >= x.ini - 0.1 && t < x.fim + 0.35);
	if (!atual) return null;
	const entra = ramp(t, atual.ini - 0.1, atual.ini + 0.15);
	const sai = ramp(t, atual.fim + 0.15, atual.fim + 0.35);
	const palavras = atual.texto.split(' ');
	const total = atual.texto.length;
	const prog = (t - atual.ini) / Math.max(0.1, atual.fim - atual.ini);
	const cor = atual.voz === vozQuePergunta ? misturar(p.suave, p.acentoEscuro, claro) : texto;
	let acc = 0;
	return (
		<div
			style={{
				position: 'absolute',
				left: 120,
				right: 120,
				bottom: 70,
				textAlign: 'center',
				textWrap: 'balance',
				fontFamily: FONTE_LUZ,
				fontWeight: 500,
				fontSize: 58,
				lineHeight: 1.18,
				letterSpacing: -0.6,
				wordSpacing: 2,
				opacity: entra * (1 - sai),
				transform: `translateY(${(1 - entra) * 10}px)`,
				textShadow: claro < 0.5 ? '0 2px 18px rgba(0,0,0,0.55)' : undefined,
			}}
		>
			{palavras.map((w, i) => {
				const lim = acc / total;
				acc += w.length + 1;
				const acende = interpolate(prog, [lim - 0.04, lim + 0.02], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
				return (
					<span key={i} style={{color: cor, opacity: 0.32 + 0.68 * acende}}>
						{w}
						{i < palavras.length - 1 ? ' ' : ''}
					</span>
				);
			})}
		</div>
	);
};
