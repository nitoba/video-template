// Gera as 7 animações Lottie do Broto (mascote do Estúdio) a partir de partes vetoriais.
// Uso: bun harness/experimentos/broto/gerar.ts [pose ...]   (sem argumento, gera todas)
// Saída: docs/harness/amostras/mascote/lottie/broto-<pose>.json
// BROTO_ESCALA=1 gera na escala da arte de referência (usado só para comparar por sobreposição).
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {arc, Cena, E, el, fill, gr, type K, type Layer, rc, sh, spline, stroke, trim, type Vec2} from './lottie';

const AQUI = dirname(fileURLToPath(import.meta.url));
export const SAIDA = process.env.BROTO_SAIDA ?? join(AQUI, '../../../docs/harness/amostras/mascote/lottie');

const COR = {corpo: '#ECEFEA', folha: '#93ED5C', tinta: '#0B0D0B', ponto: '#ECEFEA'};
/** A arte ocupa 32..480 de 512; um pouco menor sobra margem para o pulo, a respiração e o balanço da folha. */
const ESCALA = Number(process.env.BROTO_ESCALA ?? 0.9);

// ---------- geometria (coordenadas da arte de referência, 512x512) ----------

const CHAO: Vec2 = [256, 470];
const OMBRO = {d: [383, 343] as Vec2, e: [128, 343] as Vec2};
const OLHO = {e: [205, 294] as Vec2, d: [311, 294] as Vec2};
const ROSTO_C: Vec2 = [258, 305];
const BASE_TALO: Vec2 = [242, 205];
const RAIZ_LAMINA: Vec2 = [241, 178];

/** Corpo: gota larga, um pouco mais cheia embaixo (kB maior). */
function corpoD(o: {topo: number; fundo: number; esq: number; dir: number; largo: number; kT?: number; kB?: number}) {
	const {topo, fundo, esq, dir, largo} = o;
	const kT = o.kT ?? 0.5523;
	const kB = o.kB ?? 0.62;
	const cx = (esq + dir) / 2;
	return (
		`M${cx},${topo} C${cx + kT * (dir - cx)},${topo} ${dir},${largo - kT * (largo - topo)} ${dir},${largo} ` +
		`C${dir},${largo + kB * (fundo - largo)} ${cx + kB * (dir - cx)},${fundo} ${cx},${fundo} ` +
		`C${cx - kB * (cx - esq)},${fundo} ${esq},${largo + kB * (fundo - largo)} ${esq},${largo} ` +
		`C${esq},${largo - kT * (largo - topo)} ${cx - kT * (cx - esq)},${topo} ${cx},${topo} Z`
	);
}
const CORPO_PADRAO = {topo: 196, fundo: 459, esq: 120, dir: 392, largo: 328};
const CORPO_SENTADO = {topo: 204, fundo: 472, esq: 111, dir: 400, largo: 352};

/** Lâmina da folha, de baixo à esquerda, subindo, ponta em (354,32) e descendo pela direita. */
const LAMINA_D = spline(
	[
		[233, 192, 'c'], [229, 180], [221, 165], [212, 143], [213, 118], [224, 93], [246, 67], [278, 52], [313, 45], [337, 40],
		[354, 32, 'c'], [361, 47], [360, 72], [355, 102], [343, 126], [326, 144], [301, 155], [273, 160], [257, 164, 'c'], [250, 176], [251, 192, 'c'],
	],
	true,
);
/** Nervura: crescente escura, mais grossa embaixo. */
const NERVURA_D = 'M291,96 C268,104 244,124 233,154 C232,158 238,160 240,157 C246,134 268,112 291,96 Z';

function estrelaD(R: number, q = 0.16) {
	const a = q * R;
	return `M0,${-R} Q${a},${-a} ${R},0 Q${a},${a} 0,${R} Q${-a},${a} ${-R},0 Q${-a},${-a} 0,${-R} Z`;
}

/** Raios a partir de um centro: [ângulo em graus, raio inicial, raio final]. */
function raio(c: Vec2, ang: number, r0: number, r1: number) {
	const a = (ang * Math.PI) / 180;
	const p = (r: number) => `${(c[0] + r * Math.cos(a)).toFixed(2)},${(c[1] + r * Math.sin(a)).toFixed(2)}`;
	return `M${p(r0)} L${p(r1)}`;
}

/** Paralelogramo das listras da claquete. */
function listra(cx: number, cy: number, w = 28, h = 20, desl = 14) {
	return `M${cx - w / 2 - desl / 2},${cy + h / 2} L${cx - w / 2 + desl / 2},${cy - h / 2} L${cx + w / 2 + desl / 2},${cy - h / 2} L${cx + w / 2 - desl / 2},${cy + h / 2} Z`;
}

// ---------- rig ----------

type Rig = {c: Cena; raiz: Layer; tronco: Layer; rosto: Layer};
type TroncoKeys = {s?: K[]; r?: K[]; y?: K[]; x?: K[]};
type RostoKeys = {r?: number | K[]; y?: K[]; x?: K[]};

/** keys de deslocamento em torno de um pivô viram posição absoluta */
function desloc(pivo: Vec2, y?: K[], x?: K[]): K[] | undefined {
	if (!y && !x) return undefined;
	const ts = new Set<number>([...(y ?? []).map((k) => k[0]), ...(x ?? []).map((k) => k[0])]);
	const val = (ks: K[] | undefined, t: number) => (ks?.find((k) => k[0] === t)?.[1] as number | undefined) ?? 0;
	const easeOf = (t: number) => (y?.find((k) => k[0] === t) ?? x?.find((k) => k[0] === t))?.[2];
	return [...ts].sort((a, b) => a - b).map((t) => [t, [pivo[0] + val(x, t), pivo[1] + val(y, t)], easeOf(t)] as K);
}

function rig(c: Cena, tk: TroncoKeys, rk: RostoKeys = {}): Rig {
	const raiz = c.nulo('raiz', {a: [256, 480], s: [ESCALA * 100, ESCALA * 100]});
	const tronco = c.nulo('tronco', {a: CHAO, p: desloc(CHAO, tk.y, tk.x), s: tk.s, r: tk.r}, raiz);
	const rosto = c.nulo('rosto', {a: ROSTO_C, p: desloc(ROSTO_C, rk.y, rk.x), r: rk.r}, tronco);
	return {c, raiz, tronco, rosto};
}

const corpo = (R: Rig, d = CORPO_PADRAO) => R.c.forma('corpo', [gr('corpo', [sh(corpoD(d)), fill(COR.corpo)])], undefined, R.tronco);

function pes(R: Rig, y?: K[], s?: K[]): Layer {
	const base: Vec2 = [256, 480];
	return R.c.forma(
		'pes',
		[gr('pes', [rc(213.5, 462, 43, 36, 15), rc(302.5, 462, 43, 36, 15), fill(COR.corpo)])],
		{a: base, p: desloc(base, y), s},
		R.raiz,
	);
}

type FolhaKeys = {talo?: number | K[]; lamina?: number | K[]};
/** Folha em duas camadas: o talo balança preso ao corpo e a lâmina vem atrasada (ação sobreposta). */
function folha(R: Rig, k: FolhaKeys, caida?: {arco: string; raiz: Vec2}): {talo: Layer; lamina: Layer} {
	const talo = R.c.forma(
		'talo',
		[gr('talo', [sh(caida ? caida.arco : `M242,${BASE_TALO[1]} L242,178`), stroke(COR.folha, 19)])],
		{a: BASE_TALO, r: k.talo},
		R.tronco,
	);
	const lamina = R.c.forma(
		'folha',
		[gr('veia', [sh(NERVURA_D), fill(COR.tinta)]), gr('lamina', [sh(LAMINA_D), fill(COR.folha)])],
		{a: RAIZ_LAMINA, p: caida ? caida.raiz : undefined, r: k.lamina},
		talo,
	);
	return {talo, lamina};
}

type OlhosOpts = {c?: {e: Vec2; d: Vec2}; piscar?: K[]; olhar?: {x?: K[]; y?: K[]}};
const centro = (a: Vec2, b: Vec2): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

type TipoOlho = 'pontos' | 'felizes' | 'fechados' | 'tristes';
function olhos(R: Rig, tipo: TipoOlho, o: OlhosOpts = {}): Layer {
	const ce = o.c?.e ?? OLHO.e;
	const cd = o.c?.d ?? OLHO.d;
	const um = (nm: string, ctr: Vec2, lado: 1 | -1) => {
		let itens: unknown[];
		if (tipo === 'pontos') itens = [el(ctr[0], ctr[1], 12.5), fill(COR.tinta)];
		else if (tipo === 'felizes') itens = [sh(arc(ctr[0], ctr[1] + 6, 21, 17, 200, 340)), stroke(COR.tinta, 7)];
		else if (tipo === 'fechados') itens = [sh(arc(ctr[0], ctr[1] - 12.5, 19.5, 20, 12, 168)), stroke(COR.tinta, 7)];
		else {
			const [x, y] = ctr;
			const s = lado;
			const d = `M${x - 18 * s},${y - 1} Q${x - 2 * s},${y - 3} ${x + 14 * s},${y - 14} C${x + 20 * s},${y - 9} ${x + 20 * s},${y + 6} ${x + 8 * s},${y + 12} C${x - 4 * s},${y + 17} ${x - 18 * s},${y + 11} ${x - 18 * s},${y - 1} Z`;
			itens = [sh(d), fill(COR.tinta)];
		}
		return gr(nm, itens, {a: ctr, s: o.piscar});
	};
	const c0 = centro(ce, cd);
	return R.c.forma('olhos', [um('olho-e', ce, 1), um('olho-d', cd, -1)], {a: c0, p: desloc(c0, o.olhar?.y, o.olhar?.x)}, R.rosto);
}

function boca(R: Rig, d: string, opts: {aberta?: boolean; largura?: number; s?: K[]; pivo?: Vec2} = {}): Layer {
	const itens = opts.aberta ? [sh(d), fill(COR.tinta)] : [sh(d), stroke(COR.tinta, opts.largura ?? 6.5)];
	return R.c.forma('boca', [gr('boca', itens, {a: opts.pivo ?? [258, 314], s: opts.s})], undefined, R.rosto);
}
const SORRISO = 'M241,308 C246,323 272,323 277,308';

/** Braço: cápsula pendurada no ombro; a rotação é em torno do ombro (positivo = horário). */
function braco(R: Rig, lado: 'd' | 'e', rot: number | K[]): Layer {
	const o = OMBRO[lado];
	return R.c.forma(`braco-${lado}`, [gr('braco', [rc(o[0], o[1] + 27, 30, 84, 15), fill(COR.corpo)])], {a: o, r: rot}, R.tronco);
}

function estrela(R: Rig, nm: string, c: Vec2, raioPx: number, k: {s: K[]; r?: K[]; o?: K[]}): Layer {
	return R.c.forma(
		nm,
		[gr('estrela', [sh(estrelaD(raioPx)), fill(COR.folha), stroke(COR.folha, 3)], {p: c})],
		{a: c, s: k.s, r: k.r, o: k.o},
		R.raiz,
	);
}

/** Traços de brilho (rajadas) que se desenham e se apagam: trim de 0 a 100 e depois o início sobe. */
function rajadas(R: Rig, nm: string, c: Vec2, raios: {ang: number; r0: number; r1: number; ini: number}[], dur: number, parent: Layer, ciclos: number[] = [0]): Layer {
	const grupos = raios.map((r, n) => {
		const e: K[] = [[0, 0, E.hold]];
		const s: K[] = [[0, 0, E.hold]];
		const a = Math.round(dur * 0.45);
		const b = Math.round(dur * 0.3);
		for (const base of ciclos) {
			const t0 = base + r.ini;
			e.push([t0, 0, E.out], [t0 + a, 100, E.hold], [t0 + dur + 1, 0, E.hold]);
			s.push([t0 + b, 0, E.inOut], [t0 + dur, 100, E.hold], [t0 + dur + 1, 0, E.hold]);
		}
		return gr(`${nm}-${n}`, [sh(raio(c, r.ang, r.r0, r.r1)), trim(s, e), stroke(COR.folha, 8)]);
	});
	return R.c.forma(nm, grupos, undefined, parent);
}

// ---------- poses ----------

type Pose = {nome: string; cena: Cena; ordem: Layer[]; quadroRef: number};

const dobro = (v: number): [number, number] => [v, v];
/** respiração: o corpo estica e afina (volume quase constante) em torno dos pés */
const resp = (sy: number): Vec2 => [+(100 - (sy - 100) * 0.4).toFixed(2), sy];

function ocioso(): Pose {
	const N = 90;
	const c = new Cena('broto-ocioso', N);
	const R = rig(
		c,
		{
			s: [[0, [100, 100]], [46, resp(102.4)], [N, [100, 100]]],
			r: [[0, 0], [30, 0.5], [66, -0.5], [N, 0]],
		},
		{},
	);
	const f = folha(R, {
		talo: [[0, 0], [32, 1.8], [68, -2.4], [N, 0]],
		lamina: [[0, 0], [42, 2.8], [78, -3.4], [N, 0]],
	});
	const piscar: K[] = [[0, [100, 100]], [60, [100, 100], E.in], [64, [100, 8], E.out], [70, [100, 100]], [N, [100, 100]]];
	const ol = olhos(R, 'pontos', {piscar, olhar: {x: [[0, 0], [18, 0, E.soft], [26, 2.5, E.soft], [54, 2.5, E.soft], [62, 0, E.soft], [N, 0]]}});
	const b = boca(R, SORRISO);
	const be = braco(R, 'e', [[0, 16], [46, 14.2], [N, 16]]);
	const bd = braco(R, 'd', [[0, -16], [46, -14.2], [N, -16]]);
	const cp = corpo(R);
	const p = pes(R);
	return {nome: 'ocioso', cena: c, ordem: [p, f.talo, f.lamina, cp, be, bd, b, ol], quadroRef: 0};
}

function pensando(): Pose {
	const N = 108;
	const c = new Cena('broto-pensando', N);
	const R = rig(
		c,
		{
			s: [[0, [100, 100]], [54, resp(101.2)], [N, [100, 100]]],
			r: [[0, 0.6], [54, -2.2], [N, 0.6]],
		},
		{},
	);
	const f = folha(R, {
		talo: [[0, 0], [36, 2], [80, -2], [N, 0]],
		lamina: [[0, 0], [46, 3], [88, -3], [N, 0]],
	});
	const piscar: K[] = [[0, [100, 100]], [82, [100, 100], E.in], [86, [100, 8], E.out], [92, [100, 100]], [N, [100, 100]]];
	const ol = olhos(R, 'pontos', {
		c: {e: [216, 292], d: [306, 277]},
		piscar,
		olhar: {x: [[0, 0], [24, 0], [32, 2, E.soft], [78, 2, E.soft], [90, 0, E.soft], [N, 0]], y: [[0, 0], [24, 0], [32, -2.5, E.soft], [78, -2.5, E.soft], [90, 0, E.soft], [N, 0]]},
	});
	const bd = braco(R, 'd', [[0, -16], [54, -15], [N, -16]]);
	const cp = corpo(R);
	const p = pes(R);
	// mão no queixo: traço escuro, balança de leve no pulso (fim do traço)
	const pulso: Vec2 = [213, 414];
	const mao = c.forma(
		'mao',
		[gr('mao', [sh('M169.5,376 C187.5,362 201.5,342 223.5,340 C241.5,338 252.5,356 246.5,376 C242.5,392 227.5,405 213.5,414'), stroke(COR.tinta, 7.5)])],
		{a: pulso, p: desloc(pulso, [[0, 0], [36, -2.2, E.soft], [72, 1.2, E.soft], [N, 0]]), r: [[0, 0], [54, -2.4], [N, 0]]},
		R.tronco,
	);
	const pontoC: Vec2 = [381.5, 195];
	const ponto = c.forma(
		'ponto',
		[gr('ponto', [el(pontoC[0], pontoC[1], 16), fill(COR.ponto)])],
		{
			a: pontoC,
			p: desloc(pontoC, [[0, 0], [27, -2.5, E.soft], [54, 0, E.soft], [81, -2.5, E.soft], [N, 0]]),
			s: [[0, [86, 86]], [27, [114, 114]], [54, [86, 86]], [81, [114, 114]], [N, [86, 86]]],
			o: [[0, 55], [27, 100], [54, 55], [81, 100], [N, 55]],
		},
		R.raiz,
	);
	return {nome: 'pensando', cena: c, ordem: [p, f.talo, f.lamina, cp, bd, ol, mao, ponto], quadroRef: 0};
}

function trabalhando(): Pose {
	const N = 90;
	const c = new Cena('broto-trabalhando', N);
	const R = rig(
		c,
		{
			y: [[0, 0], [24, -2], [40, -3.2], [47, 2.4, E.fall], [53, 0, E.out], [70, -1.2], [N, 0]],
			s: [[0, [100, 100]], [40, [99.2, 101.2]], [47, [101.8, 97.6], E.fall], [54, [99.6, 100.6], E.out], [62, [100, 100]], [N, [100, 100]]],
		},
		{r: -3},
	);
	const f = folha(R, {
		talo: [[0, 0], [40, -1.5], [47, 2.5], [54, -1], [66, 1], [N, 0]],
		lamina: [[0, 0], [42, -3], [50, 5.5], [58, -3.5], [70, 2], [N, 0]],
	});
	const piscar: K[] = [[0, [100, 100]], [44, [100, 100], E.out], [47, [100, 62], E.out], [52, [100, 100]], [70, [100, 100], E.in], [73, [100, 8], E.out], [78, [100, 100]], [N, [100, 100]]];
	const ol = olhos(R, 'pontos', {piscar, olhar: {x: [[0, 3]], y: [[0, 3]]}});
	const b = boca(R, SORRISO);
	const cp = corpo(R);
	const p = pes(R);
	// claquete: tábua preta com listras, vara que bate presa ao pino
	const HX = 225;
	const HY = 363;
	const mE = c.forma('mao-e', [gr('mao', [el(199, 410, 21), fill(COR.corpo)])], undefined, R.tronco);
	const mD = c.forma('mao-d', [gr('mao', [el(388, 408, 22), fill(COR.corpo)])], undefined, R.tronco);
	const tabua = c.forma(
		'tabua',
		[
			gr('listras', [sh(listra(HX + 19, 378)), sh(listra(HX + 68, 378)), sh(listra(HX + 117, 378)), fill(COR.folha)]),
			gr('tabua', [rc(294.5, 407, 163, 90, 9), fill(COR.tinta)]),
		],
		undefined,
		R.tronco,
	);
	const ganchos = c.forma(
		'ganchos',
		[
			gr('gancho-e', [sh('M178,372 C186,365 198,370 208,382'), stroke(COR.tinta, 4.5)]),
			gr('gancho-d', [sh('M376,383 C382,374 390,374 395,378'), stroke(COR.tinta, 4.5)]),
			gr('contorno-e', [sh(arc(199, 410, 21, 21, 95, 205)), stroke(COR.tinta, 4.5)]),
			gr('contorno-d', [sh(arc(388, 408, 22, 22, 25, 130)), stroke(COR.tinta, 4.5)]),
		],
		undefined,
		R.tronco,
	);
	const vara = c.forma(
		'vara',
		[
			gr('listras', [sh(listra(HX + 19, HY - 13.5, 28, 17)), sh(listra(HX + 68, HY - 13.5, 28, 17)), sh(listra(HX + 117, HY - 13.5, 28, 17)), fill(COR.folha)]),
			gr('vara', [rc(HX + 64.5, HY - 13.5, 153, 27, 6), fill(COR.tinta)]),
		],
		{
			a: [HX, HY],
			r: [[0, -14.5], [30, -16], [40, -20], [44, -20], [47, 0, E.fall], [50, -4.5, E.out], [54, 0], [66, 0], [N, -14.5]],
		},
		R.tronco,
	);
	const pino = c.forma('pino', [gr('pino', [el(HX, HY, 6.5), fill(COR.corpo)])], undefined, R.tronco);
	const C: Vec2 = [385, 345];
	const fa = rajadas(
		R,
		'faiscas',
		C,
		[
			{ang: -64, r0: 40, r1: 78, ini: 0},
			{ang: -31, r0: 40, r1: 80, ini: 1},
			{ang: 0, r0: 40, r1: 76, ini: 2},
		],
		9,
		R.tronco,
		[47],
	);
	return {nome: 'trabalhando', cena: c, ordem: [p, f.talo, f.lamina, cp, mE, mD, b, ol, tabua, ganchos, vara, pino, fa], quadroRef: 0};
}

function espera(): Pose {
	const N = 90;
	const c = new Cena('broto-espera', N);
	const R = rig(
		c,
		{
			s: [[0, [100, 100]], [45, resp(101.3)], [N, [100, 100]]],
			r: [[0, 0], [26, -1.4], [50, 0.6], [N, 0]],
		},
		{r: -2},
	);
	const f = folha(R, {
		talo: [[0, 0], [28, 2], [60, -1.6], [N, 0]],
		lamina: [[0, 0], [20, -2], [36, 3.5], [48, -3], [64, 1.8], [N, 0]],
	});
	const piscar: K[] = [[0, [100, 100]], [70, [100, 100], E.in], [74, [100, 8], E.out], [80, [100, 100]], [N, [100, 100]]];
	const ol = olhos(R, 'pontos', {piscar});
	const b = boca(R, SORRISO);
	const be = braco(R, 'e', 16);
	const bd = braco(R, 'd', [[0, -155], [10, -155], [18, -136], [26, -170], [34, -138], [42, -170], [52, -150], [62, -155], [N, -155]]);
	const cp = corpo(R);
	const p = pes(R);
	const Ct: Vec2 = [380, 266];
	const tiquesEm = (ini: number, ang: number, r0: number, r1: number) => {
		const e: K[] = [[0, 100, E.hold], [16 + ini, 100, E.out], [20 + ini, 38, E.out], [28 + ini, 100, E.out], [34 + ini, 58, E.out], [42 + ini, 100, E.hold], [N, 100]];
		return gr(`tique-${ang}`, [sh(raio(Ct, ang, r0, r1)), trim(0, e), stroke(COR.folha, 8)]);
	};
	const tiques = c.forma('tiques', [tiquesEm(0, -95, 42, 88), tiquesEm(2, -63, 38, 88), tiquesEm(4, -35, 37, 67)], undefined, R.tronco);
	return {nome: 'espera', cena: c, ordem: [p, f.talo, f.lamina, cp, be, b, ol, bd, tiques], quadroRef: 0};
}

/** subida do pulo: sai rápido, mas sem o tranco da saída exponencial pura */
const SOBE = {o: [0.25, 0.75], i: [0.4, 1]} as typeof E.out;

function comemorando(): Pose {
	const N = 60;
	const c = new Cena('broto-comemorando', N);
	const R = rig(
		c,
		{
			y: [[0, 0], [10, 0, SOBE], [25, -34, E.fall], [35, 0], [N, 0]],
			s: [
				[0, [100, 100]],
				[10, [105, 93.5], SOBE],
				[14, [97.5, 103.5]],
				[25, [99, 101]],
				[33, [98.5, 102.5], E.fall],
				[35, [104.5, 93], SOBE],
				[41, [99, 101.5]],
				[48, [100.4, 99.7]],
				[N, [100, 100]],
			],
			r: [[0, 0], [10, 1.5], [25, -2.5], [35, 0], [41, 2], [50, 0], [N, 0]],
		},
		{r: -4},
	);
	const f = folha(R, {
		talo: [[0, 0], [11, -3], [26, 2.5], [36, -4], [43, 2.5], [52, 0], [N, 0]],
		lamina: [[0, 0], [10, 5], [15, -8], [25, 4], [34, 11], [37, -7], [42, 5], [49, -2], [55, 1], [N, 0]],
	});
	const ol = olhos(R, 'felizes');
	const b = boca(R, 'M237,305 Q259,302 281,300 C281,322 272,336 258,336 C245,336 236,322 237,305 Z', {aberta: true, pivo: [259, 318]});
	const armR: K[] = [[0, -148], [10, -130], [15, -164], [25, -152], [35, -141], [40, -155], [47, -146], [N, -148]];
	const be = braco(R, 'e', armR.map(([t, v, e]) => [t, -(v as number), e] as K));
	const bd = braco(R, 'd', armR);
	const cp = corpo(R);
	// os pés acompanham o corpo no ar (um pouco abaixo, pendurados) e se encolhem no ponto mais alto
	const p = pes(R, [[0, 0], [10, 0, SOBE], [25, -31, E.fall], [35, 0], [N, 0]], [[0, [100, 100]], [10, [100, 100], SOBE], [25, [94, 94], E.fall], [35, [100, 100]], [N, [100, 100]]]);
	const estrelaK = (off: number, ang: number): {s: K[]; r: K[]; o: K[]} => ({
		s: [[0, dobro(100)], [off, dobro(100)], [off + 6, dobro(55), E.out], [off + 13, dobro(132), E.out], [off + 21, dobro(100)], [N, dobro(100)]],
		r: [[0, 0], [off + 6, -ang / 2], [off + 13, ang], [off + 28, 0], [N, 0]],
		o: [[0, 100], [off, 100], [off + 6, 55], [off + 13, 100], [N, 100]],
	});
	const e1 = estrela(R, 'estrela-1', [120, 152], 31, estrelaK(12, 14));
	const e2 = estrela(R, 'estrela-2', [412, 184], 31, estrelaK(18, -14));
	const e3 = estrela(R, 'estrela-3', [78, 232], 17, estrelaK(24, 16));
	const imp = rajadas(
		R,
		'impacto',
		[256, 470],
		[
			{ang: 62, r0: 13, r1: 29, ini: 0},
			{ang: 90, r0: 13, r1: 31, ini: 1},
			{ang: 118, r0: 13, r1: 29, ini: 2},
		],
		9,
		R.raiz,
		[11, 35],
	);
	return {nome: 'comemorando', cena: c, ordem: [imp, p, f.talo, f.lamina, cp, be, bd, b, ol, e1, e2, e3], quadroRef: 25};
}

function falhou(): Pose {
	const N = 120;
	const c = new Cena('broto-falhou', N);
	const R = rig(
		c,
		{s: [[0, [100, 100]], [28, resp(101)], [70, [100.9, 97.8]], [N, [100, 100]]]},
		{y: [[0, 0], [28, -1], [70, 3.5], [N, 0]]},
	);
	// o talo faz um arco para a direita; a lâmina pende dele (80 graus a partir da posição em pé)
	const arco = `M242,${BASE_TALO[1]} C236,150 238,108 262,94`;
	const f = folha(R, {talo: [[0, 0], [70, 3.5], [100, 1.6], [N, 0]], lamina: [[0, 80], [28, 77], [70, 91], [92, 86], [N, 80]]}, {arco, raiz: [264, 93]});
	const piscar: K[] = [[0, [100, 100]], [28, [100, 103]], [66, [100, 90]], [84, [100, 88], E.in], [90, [100, 8], E.out], [98, [100, 88]], [N, [100, 100]]];
	const ol = olhos(R, 'tristes', {c: {e: [205, 316], d: [311, 316]}, piscar});
	const b = boca(R, arc(258, 352, 22, 20, 205, 335), {largura: 8, pivo: [258, 338]});
	const be = braco(R, 'e', [[0, 10], [70, 6], [N, 10]]);
	const bd = braco(R, 'd', [[0, -10], [70, -6], [N, -10]]);
	const cp = corpo(R);
	const p = pes(R);
	return {nome: 'falhou', cena: c, ordem: [p, f.talo, f.lamina, cp, be, bd, b, ol], quadroRef: 0};
}

function dormindo(): Pose {
	const N = 120;
	const c = new Cena('broto-dormindo', N);
	const R = rig(c, {s: [[0, [100, 100]], [60, resp(102.3)], [N, [100, 100]]], r: [[0, 0.3], [60, -0.3], [N, 0.3]]}, {});
	const f = folha(R, {talo: [[0, -0.5], [64, 0.9], [N, -0.5]], lamina: [[0, 4.6], [74, 2.4], [N, 4.6]]});
	const ol = olhos(R, 'fechados', {c: {e: [202, 327], d: [313, 327]}});
	const b = boca(R, arc(258.5, 346, 19, 14, 15, 165), {largura: 7, pivo: [258, 352]});
	const cp = corpo(R, CORPO_SENTADO);
	// pernas à frente (ovais contornados) e braços em traço
	const pernas = c.forma(
		'pernas',
		[
			gr('perna-e', [el(194, 441, 36, 31), stroke(COR.tinta, 7), fill(COR.corpo)]),
			gr('perna-d', [el(318, 441, 36, 31), stroke(COR.tinta, 7), fill(COR.corpo)]),
			gr('braco-e', [sh('M155,381 C170,383 194,390 203,411'), stroke(COR.tinta, 7)]),
			gr('braco-d', [sh('M358,382 C342,384 323,391 313,410'), stroke(COR.tinta, 7)]),
		],
		undefined,
		R.tronco,
	);
	return {nome: 'dormindo', cena: c, ordem: [f.talo, f.lamina, cp, pernas, b, ol], quadroRef: 0};
}

export const POSES: Record<string, () => Pose> = {ocioso, pensando, trabalhando, espera, comemorando, falhou, dormindo};

if (import.meta.main) {
	const pedidas = process.argv.slice(2).filter((a) => !a.startsWith('-'));
	const nomes = pedidas.length ? pedidas : Object.keys(POSES);
	mkdirSync(SAIDA, {recursive: true});
	for (const nome of nomes) {
		const gerar = POSES[nome];
		if (!gerar) throw new Error(`pose desconhecida: ${nome}`);
		const pose = gerar();
		const arq = join(SAIDA, `broto-${nome}.json`);
		writeFileSync(arq, JSON.stringify(pose.cena.json(pose.ordem)));
		console.log(`${nome}: ${pose.cena.quadros} quadros (${(pose.cena.quadros / pose.cena.fps).toFixed(1)} s) -> ${arq}`);
	}
}
