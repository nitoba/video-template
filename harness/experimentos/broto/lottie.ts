// Construtores mínimos de Lottie (esquema Bodymovin). Só o que o Broto usa:
// camadas de forma e nulas, grupos, caminhos, preenchimento, traço, trim path e chaves com bézier.

export type Vec2 = [number, number];
export type Ease = {o: Vec2; i: Vec2} | 'hold';
/** Chave: [quadro, valor, curva do trecho que sai dela]. */
export type K = [number, number | number[], Ease?];

/** Curvas do projeto (guia de produção, seção 5). Nada linear. */
export const E = {
	/** saída exponencial: chega rápido e assenta devagar */
	out: {o: [0.16, 1], i: [0.3, 1]} as Ease,
	/** ida e volta, com parada nas pontas (respiração, balanço) */
	soft: {o: [0.45, 0], i: [0.55, 1]} as Ease,
	inOut: {o: [0.65, 0], i: [0.35, 1]} as Ease,
	/** mola com overshoot curto */
	spring: {o: [0.34, 1.6], i: [0.64, 1]} as Ease,
	/** queda: acelera até o fim */
	fall: {o: [0.55, 0], i: [1, 0.45]} as Ease,
	/** entrada: parte devagar e termina firme */
	in: {o: [0.5, 0], i: [0.8, 0.7]} as Ease,
	hold: 'hold' as Ease,
};

type Prop = {a: 0 | 1; k: unknown};

const isKeys = (v: unknown): v is K[] => Array.isArray(v) && Array.isArray(v[0]);
const arr = (v: number | number[]) => (Array.isArray(v) ? v : [v]);

/** Propriedade estática ou animada. `pad` completa o vetor (posição/escala 3D de camada). */
export function prop(v: number | number[] | K[], pad?: number[]): Prop {
	if (!isKeys(v)) {
		const a = arr(v as number | number[]);
		return {a: 0, k: pad ? [...a, ...pad.slice(a.length)] : Array.isArray(v) ? a : (v as number)};
	}
	const keys = v as K[];
	if (keys.length === 1) return prop(keys[0][1] as number | number[], pad);
	for (let n = 1; n < keys.length; n++) {
		if (keys[n][0] <= keys[n - 1][0]) throw new Error(`chaves fora de ordem: ${keys[n - 1][0]} -> ${keys[n][0]}`);
	}
	const k = keys.map(([t, val, ease], n) => {
		const s0 = arr(val);
		const s = pad ? [...s0, ...pad.slice(s0.length)] : s0;
		const kf: Record<string, unknown> = {t, s};
		if (n < keys.length - 1) {
			if (ease === 'hold') kf.h = 1;
			else {
				const e = ease ?? E.soft;
				const d = s.length;
				kf.o = {x: Array(d).fill(e.o[0]), y: Array(d).fill(e.o[1])};
				kf.i = {x: Array(d).fill(e.i[0]), y: Array(d).fill(e.i[1])};
			}
		}
		return kf;
	});
	return {a: 1, k};
}

// ---------- caminhos ----------

export type PathData = {i: Vec2[]; o: Vec2[]; v: Vec2[]; c: boolean};

/** Lê um caminho SVG absoluto (M L C Q Z) para o formato do Lottie. */
export function path(d: string): PathData {
	const tok = d.match(/[MLCQZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) ?? [];
	const V: Vec2[] = [];
	const IN: Vec2[] = [];
	const OUT: Vec2[] = [];
	let closed = false;
	let n = 0;
	const num = () => Number(tok[n++]);
	let cmd = '';
	while (n < tok.length) {
		if (/[MLCQZ]/i.test(tok[n])) cmd = tok[n++].toUpperCase();
		if (cmd === 'Z') {
			closed = true;
			continue;
		}
		if (cmd === 'M') {
			const p: Vec2 = [num(), num()];
			V.push(p);
			IN.push(p);
			OUT.push(p);
			cmd = 'L';
		} else if (cmd === 'L') {
			const p: Vec2 = [num(), num()];
			V.push(p);
			IN.push(p);
			OUT.push(p);
		} else if (cmd === 'C') {
			const c1: Vec2 = [num(), num()];
			const c2: Vec2 = [num(), num()];
			const p: Vec2 = [num(), num()];
			OUT[OUT.length - 1] = c1;
			V.push(p);
			IN.push(c2);
			OUT.push(p);
		} else if (cmd === 'Q') {
			const q: Vec2 = [num(), num()];
			const p: Vec2 = [num(), num()];
			const p0 = V[V.length - 1];
			OUT[OUT.length - 1] = [p0[0] + (2 / 3) * (q[0] - p0[0]), p0[1] + (2 / 3) * (q[1] - p0[1])];
			V.push(p);
			IN.push([p[0] + (2 / 3) * (q[0] - p[0]), p[1] + (2 / 3) * (q[1] - p[1])]);
			OUT.push(p);
		}
	}
	if (closed && V.length > 1) {
		const f = V[0];
		const l = V[V.length - 1];
		if (Math.abs(f[0] - l[0]) < 1e-6 && Math.abs(f[1] - l[1]) < 1e-6) {
			IN[0] = IN[IN.length - 1];
			V.pop();
			IN.pop();
			OUT.pop();
		}
	}
	const rel = (a: Vec2, v: Vec2): Vec2 => [+(a[0] - v[0]).toFixed(3), +(a[1] - v[1]).toFixed(3)];
	return {
		i: IN.map((a, k) => rel(a, V[k])),
		o: OUT.map((a, k) => rel(a, V[k])),
		v: V.map((p) => [+p[0].toFixed(3), +p[1].toFixed(3)] as Vec2),
		c: closed,
	};
}

type Pt = [number, number] | [number, number, 'c'];

/** Curva suave (Catmull-Rom) por pontos; ponto com 'c' vira quina. Devolve caminho SVG. */
export function spline(pts: Pt[], closed = true, tension = 1): string {
	const n = pts.length;
	const at = (i: number) => pts[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
	const h = (i: number): [Vec2, Vec2] => {
		const p = at(i);
		if (p[2] === 'c') return [[p[0], p[1]], [p[0], p[1]]];
		const a = at(i - 1);
		const b = at(i + 1);
		const tx = ((b[0] - a[0]) / 6) * tension;
		const ty = ((b[1] - a[1]) / 6) * tension;
		return [[p[0] - tx, p[1] - ty], [p[0] + tx, p[1] + ty]];
	};
	let d = `M${pts[0][0]},${pts[0][1]}`;
	const last = closed ? n : n - 1;
	for (let i = 0; i < last; i++) {
		const [, out] = h(i);
		const [inn] = h(i + 1);
		const q = at(i + 1);
		d += ` C${out[0].toFixed(2)},${out[1].toFixed(2)} ${inn[0].toFixed(2)},${inn[1].toFixed(2)} ${q[0]},${q[1]}`;
	}
	return d + (closed ? ' Z' : '');
}

/** Arco elíptico como caminho aberto (graus, y para baixo, 0° = direita). */
export function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number): string {
	const steps = Math.max(1, Math.ceil(Math.abs(a1 - a0) / 90));
	const da = ((a1 - a0) / steps) * (Math.PI / 180);
	const k = (4 / 3) * Math.tan(da / 4);
	let a = a0 * (Math.PI / 180);
	const pt = (t: number): Vec2 => [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
	const dv = (t: number): Vec2 => [-rx * Math.sin(t), ry * Math.cos(t)];
	let d = `M${pt(a)[0].toFixed(2)},${pt(a)[1].toFixed(2)}`;
	for (let s = 0; s < steps; s++) {
		const b = a + da;
		const p0 = pt(a);
		const p1 = pt(b);
		const d0 = dv(a);
		const d1 = dv(b);
		d += ` C${(p0[0] + k * d0[0]).toFixed(2)},${(p0[1] + k * d0[1]).toFixed(2)} ${(p1[0] - k * d1[0]).toFixed(2)},${(p1[1] - k * d1[1]).toFixed(2)} ${p1[0].toFixed(2)},${p1[1].toFixed(2)}`;
		a = b;
	}
	return d;
}

// ---------- formas ----------

export const hex = (h: string): number[] => {
	const n = parseInt(h.replace('#', ''), 16);
	return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, 1];
};

export const sh = (d: string | PathData) => ({ty: 'sh', ks: {a: 0, k: typeof d === 'string' ? path(d) : d}});
/** Caminho animado entre chaves de mesmo número de vértices. */
export const shA = (frames: [number, string, Ease?][]) => ({
	ty: 'sh',
	ks: {
		a: 1,
		k: frames.map(([t, d, ease], n) => {
			const kf: Record<string, unknown> = {t, s: [path(d)]};
			if (n < frames.length - 1) {
				const e = ease ?? E.soft;
				if (e === 'hold') kf.h = 1;
				else {
					kf.o = {x: [e.o[0]], y: [e.o[1]]};
					kf.i = {x: [e.i[0]], y: [e.i[1]]};
				}
			}
			return kf;
		}),
	},
});
export const el = (cx: number, cy: number, rx: number, ry = rx) => ({ty: 'el', d: 1, p: prop([cx, cy]), s: prop([rx * 2, ry * 2])});
export const rc = (cx: number, cy: number, w: number, h: number, r: number) => ({ty: 'rc', d: 1, p: prop([cx, cy]), s: prop([w, h]), r: prop(r)});
export const fill = (color: string, o: number | K[] = 100) => ({ty: 'fl', c: prop(hex(color)), o: prop(o), r: 1});
export const stroke = (color: string, w: number, o: number | K[] = 100) => ({ty: 'st', c: prop(hex(color)), o: prop(o), w: prop(w), lc: 2, lj: 2, ml: 4});
/** Trim path (percentuais). Vai depois dos caminhos e antes do traço no mesmo grupo. */
export const trim = (s: number | K[], e: number | K[]) => ({ty: 'tm', s: prop(s), e: prop(e), o: prop(0), m: 1});

export type T = {a?: Vec2; p?: Vec2 | K[]; s?: Vec2 | K[]; r?: number | K[]; o?: number | K[]};

const trShape = (t: T = {}) => ({
	ty: 'tr',
	a: prop(t.a ?? [0, 0]),
	p: prop(t.p ?? t.a ?? [0, 0]),
	s: prop(t.s ?? [100, 100]),
	r: prop(t.r ?? 0),
	o: prop(t.o ?? 100),
	sk: prop(0),
	sa: prop(0),
});

/** Grupo: os itens ficam "de cima para baixo"; o último item do array é a transformação. */
export const gr = (nm: string, items: unknown[], t?: T) => ({ty: 'gr', nm, it: [...items, trShape(t)], np: items.length, cix: 2, bm: 0, ix: 1, mn: nm, hd: false});

// ---------- camadas ----------

export type Layer = Record<string, unknown> & {ind: number};

export class Cena {
	layers: Layer[] = [];
	private n = 0;
	constructor(
		readonly nome: string,
		readonly quadros: number,
		readonly largura = 512,
		readonly altura = 512,
		readonly fps = 30,
	) {}

	private ks(t: T = {}) {
		const a = t.a ?? [0, 0];
		return {
			o: prop(t.o ?? 100),
			r: prop(t.r ?? 0),
			p: prop(t.p ?? a, [0, 0, 0]),
			a: prop(a, [0, 0, 0]),
			s: prop(t.s ?? [100, 100], [100, 100, 100]),
		};
	}

	/** Camada nula (só transformação). Com `a` e sem `p`, o pivô fica parado no lugar (posição = âncora). */
	nulo(nm: string, t?: T, parent?: Layer): Layer {
		const L: Layer = {ddd: 0, ind: ++this.n, ty: 3, nm, sr: 1, ks: this.ks(t), ao: 0, ip: 0, op: this.quadros, st: 0, bm: 0};
		if (parent) L.parent = parent.ind;
		this.layers.push(L);
		return L;
	}

	forma(nm: string, shapes: unknown[], t?: T, parent?: Layer): Layer {
		const L: Layer = {ddd: 0, ind: ++this.n, ty: 4, nm, sr: 1, ks: this.ks(t), ao: 0, shapes, ip: 0, op: this.quadros, st: 0, bm: 0};
		if (parent) L.parent = parent.ind;
		this.layers.push(L);
		return L;
	}

	/** Ordem de empilhamento: a lista recebida vai de trás para frente. */
	json(ordemTrasParaFrente: Layer[]) {
		const topo = [...ordemTrasParaFrente].reverse();
		const resto = this.layers.filter((l) => !ordemTrasParaFrente.includes(l));
		return {
			v: '5.7.0',
			fr: this.fps,
			ip: 0,
			op: this.quadros,
			w: this.largura,
			h: this.altura,
			nm: this.nome,
			ddd: 0,
			assets: [],
			layers: [...topo, ...resto],
		};
	}
}
