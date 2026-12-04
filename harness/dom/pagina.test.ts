// `pagina/medir.js` num Chrome de verdade (pelo Bun: ver teste/chrome-bun.ts), com HTML controlado. Layout, overflow, estilo calculado e
// `elementsFromPoint` são do navegador, não de um DOM de mentira. Sem Bun ou sem o chrome-headless-shell do Remotion, o bloco é pulado.
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {beforeAll, describe, expect, it} from 'vitest';
import {localizarChrome} from '../navegador/chrome';

const TEM_BUN = spawnSync('bun', ['--version']).status === 0;
const TEM_CHROME = localizarChrome() !== null;

type Achado = {tipo: string; src: string | null; componente: string | null; texto: string; razao?: number; minimo?: number; cadeia: {src: string; componente: string | null}[]};
type Ponto = {tag: string; desenho: string | null; vazio: boolean; cadeia: {src: string; componente: string | null}[]} | null;

const MEDIR = 'window.__hd.medirQuadro({largura: 1000, altura: 600})';
const caixa = (estilo: string, texto: string, extra = '') => `<div ${extra} style="position:absolute;font:20px sans-serif;${estilo}">${texto}</div>`;

// Cada caso: o HTML e o que avaliar nele. Todos rodam num Chrome só, numa chamada.
const CASOS: Record<string, {html: string; expressao: string}> = {
	cortado: {
		html: caixa('left:100px;top:100px;width:200px;height:40px;overflow:hidden;white-space:nowrap;color:#000;background:#fff', 'um texto muito comprido que passa da caixa de duzentos pixels', 'data-src="src/videos/x/V.tsx:10:5"'),
		expressao: MEDIR,
	},
	cabe: {html: caixa('left:100px;top:100px;width:400px;height:40px;overflow:hidden;white-space:nowrap;color:#000;background:#fff', 'cabe folgado'), expressao: MEDIR},
	escondidoPorInteiro: {
		// Um rolo: o texto está todo fora da caixa (escondido, não cortado).
		html: `<div style="position:absolute;left:100px;top:100px;width:200px;height:40px;overflow:hidden;background:#fff"><div style="position:absolute;top:200px;font:20px sans-serif;color:#000">fora da janela</div></div>`,
		expressao: MEDIR,
	},
	contrasteBaixo: {html: caixa('left:100px;top:100px;color:#aaa;background:#fff', 'cinza claro', 'data-src="src/videos/x/V.tsx:20:3"'), expressao: MEDIR},
	contrasteBom: {html: caixa('left:100px;top:100px;color:#000;background:#fff', 'preto no branco'), expressao: MEDIR},
	grandeAindaPassa: {html: caixa('left:100px;top:100px;font-size:40px;color:#888;background:#fff', 'grande 3,5:1'), expressao: MEDIR},
	grandeFalha: {html: caixa('left:100px;top:100px;font-size:40px;color:#bbb;background:#fff', 'grande 1,9:1', 'data-src="src/videos/x/V.tsx:30:3"'), expressao: MEDIR},
	fundoTranslucido: {
		// Branco sobre preto a 50% sobre branco = branco sobre cinza #808080: cerca de 4:1, abaixo de 4,5.
		html: `<div style="position:absolute;left:0;top:0;width:1000px;height:600px;background:#fff"></div>${caixa('left:100px;top:100px;color:#fff;background:rgba(0,0,0,.5)', 'sobre cinza')}`,
		expressao: MEDIR,
	},
	fundoComDegrade: {html: caixa('left:100px;top:100px;color:#ddd;background:linear-gradient(#fff,#eee)', 'sobre degradê'), expressao: MEDIR},
	fundoComCanvasAtras: {html: `<canvas style="position:absolute;left:0;top:0" width="1000" height="600"></canvas>${caixa('left:100px;top:100px;color:#ddd', 'sobre canvas')}`, expressao: MEDIR},
	meioDoFade: {html: caixa('left:100px;top:100px;color:#aaa;background:#fff;opacity:.6', 'entrando'), expressao: MEDIR},
	nasMargens: {html: caixa('left:10px;top:300px;color:#000;background:#fff', 'colado na borda', 'data-src="src/videos/x/V.tsx:40:3"'), expressao: MEDIR},
	noCentro: {html: caixa('left:400px;top:300px;color:#000;background:#fff', 'no centro'), expressao: MEDIR},
	passaDaBorda: {html: caixa('left:960px;top:300px;white-space:nowrap;color:#000;background:#fff', 'este texto sai pela direita do quadro'), expressao: MEDIR},
	subidaPeloDom: {
		html: `<div data-src="src/videos/x/V.tsx:5:3" data-jsx="Card" style="position:absolute;left:100px;top:100px;width:300px;height:100px"><section><span style="font:20px sans-serif">dentro do card</span></section></div>`,
		expressao: 'window.__hd.elementoNoPonto(120, 115)',
	},
	subidaPeloFiber: {
		// O fiber do React, imitado: o componente não repassa o `data-src` ao DOM, mas ele está nas props do fiber.
		html: `<div id="alvo" style="position:absolute;left:100px;top:100px;width:300px;height:100px">x</div><script>
			document.getElementById('alvo')['__reactFiber$teste'] = {
				memoizedProps: {'data-src': 'src/kit/Card.tsx:12:5'}, type: 'div',
				return: {memoizedProps: {'data-src': 'src/videos/x/V.tsx:142:7', 'data-jsx': 'CardValidacao'}, type: function CardInterno() {},
					return: {memoizedProps: {}, type: function SemAnotacao() {}, return: {memoizedProps: {'data-src': 'src/videos/x/V.tsx:90:3'}, type: function Pagina() {}, return: null}}},
			};
		</script>`,
		expressao: 'window.__hd.elementoNoPonto(150, 130)',
	},
	veuPorCima: {
		html: `<div data-src="src/videos/x/V.tsx:7:3" style="position:absolute;left:0;top:0;width:1000px;height:600px;background:#ccc"></div><div style="position:absolute;left:0;top:0;width:1000px;height:600px"></div>`,
		expressao: 'window.__hd.elementoNoPonto(500, 300)',
	},
	canvasDeUmComponente: {
		html: `<div id="dono" data-src="src/videos/x/V.tsx:95:4" data-jsx="Liquido" style="position:absolute;left:100px;top:100px;width:300px;height:300px"><canvas width="300" height="300"></canvas></div>`,
		expressao: 'window.__hd.elementoNoPonto(200, 200)',
	},
	razoes: {html: '', expressao: 'JSON.stringify([window.__hd.razao([0,0,0,1],[255,255,255,1]), window.__hd.razao([119,119,119,1],[255,255,255,1])])'},
};

let r: Record<string, unknown> = {};

beforeAll(() => {
	if (!TEM_BUN || !TEM_CHROME) return;
	const nomes = Object.keys(CASOS);
	const saida = spawnSync('bun', [join(import.meta.dirname, 'teste', 'chrome-bun.ts')], {input: JSON.stringify({largura: 1000, altura: 600, casos: nomes.map((n) => CASOS[n])}), encoding: 'utf8', timeout: 90_000});
	const corpo = JSON.parse(saida.stdout.trim().split('\n').pop() ?? '{}') as {resultados?: unknown[]; erro?: string};
	if (!corpo.resultados) throw new Error(`o Chrome de teste falhou: ${corpo.erro ?? saida.stderr}`);
	r = Object.fromEntries(nomes.map((n, i) => [n, corpo.resultados?.[i]]));
}, 100_000);

const achados = (caso: string) => r[caso] as Achado[];
const doTipo = (caso: string, tipo: string) => achados(caso).filter((a) => a.tipo === tipo);

describe.skipIf(!TEM_BUN || !TEM_CHROME)('pagina/medir.js num Chrome de verdade', () => {
	describe('texto cortado', () => {
		it('acha texto que passa da caixa com overflow escondido, com o data-src da caixa', () => {
			const [a, ...resto] = doTipo('cortado', 'texto_cortado');
			expect(resto).toEqual([]);
			expect(a).toMatchObject({src: 'src/videos/x/V.tsx:10:5'});
			expect(a?.texto).toContain('fica cortado');
			expect(a?.texto).toMatch(/largura \d+ > 200/);
		});
		it('não acha quando o texto cabe', () => expect(doTipo('cabe', 'texto_cortado')).toEqual([]));
		it('não conta como cortado o texto que está todo fora da caixa (rolo, carrossel)', () => expect(doTipo('escondidoPorInteiro', 'texto_cortado')).toEqual([]));
	});

	describe('contraste (WCAG)', () => {
		it('calcula a razão: preto no branco 21:1, #777 no branco 4,48:1', () => {
			const [preto, cinza] = JSON.parse(r.razoes as string) as number[];
			expect(preto).toBeCloseTo(21, 5);
			expect(cinza).toBeCloseTo(4.48, 1);
		});
		it('acha cinza claro no branco, com a razão, o mínimo e o data-src', () => {
			const [a] = doTipo('contrasteBaixo', 'contraste_baixo');
			expect(a).toMatchObject({src: 'src/videos/x/V.tsx:20:3', minimo: 4.5});
			expect(a?.razao).toBeCloseTo(2.32, 1);
		});
		it('não acha texto com contraste bom', () => expect(doTipo('contrasteBom', 'contraste_baixo')).toEqual([]));
		it('texto grande pede só 3:1', () => {
			expect(doTipo('grandeAindaPassa', 'contraste_baixo')).toEqual([]);
			expect(doTipo('grandeFalha', 'contraste_baixo')[0]).toMatchObject({minimo: 3, src: 'src/videos/x/V.tsx:30:3'});
		});
		it('compõe o fundo translúcido sobre o que está atrás dele', () => {
			const [a] = doTipo('fundoTranslucido', 'contraste_baixo');
			expect(a?.razao).toBeGreaterThan(3.8);
			expect(a?.razao).toBeLessThan(4.5);
		});
		it('não chuta quando o fundo é degradê ou canvas: sem achado', () => {
			expect(doTipo('fundoComDegrade', 'contraste_baixo')).toEqual([]);
			expect(doTipo('fundoComCanvasAtras', 'contraste_baixo')).toEqual([]);
		});
		it('ignora o texto no meio de um fade (opacidade menor que 0,98)', () => expect(doTipo('meioDoFade', 'contraste_baixo')).toEqual([]));
	});

	describe('área segura', () => {
		it('acha texto dentro da margem de 3%, com o retângulo e o data-src', () => {
			const [a] = doTipo('nasMargens', 'fora_da_area_segura');
			expect(a).toMatchObject({src: 'src/videos/x/V.tsx:40:3'});
			expect(a?.texto).toContain('margem de segurança de 30x18 px');
		});
		it('não acha texto no centro', () => expect(doTipo('noCentro', 'fora_da_area_segura')).toEqual([]));
		it('texto que sai pela borda é dito como borda do quadro', () => expect(doTipo('passaDaBorda', 'fora_da_area_segura')[0]?.texto).toContain('passa da borda do quadro'));
	});

	describe('elemento no ponto: a subida até o data-src', () => {
		const ponto = (caso: string) => r[caso] as Ponto;
		it('sobe do elemento sem atributo até o ancestral com data-src, e leva o nome do componente', () => {
			expect(ponto('subidaPeloDom')?.tag).toBe('span');
			expect(ponto('subidaPeloDom')?.cadeia).toEqual([{src: 'src/videos/x/V.tsx:5:3', componente: 'Card'}]);
		});
		it('pelo fiber do React, traz a cadeia inteira, do mais fundo ao mais alto, com o nome que o JSX escreveu', () => {
			expect(ponto('subidaPeloFiber')?.cadeia).toEqual([
				{src: 'src/kit/Card.tsx:12:5', componente: 'div'},
				{src: 'src/videos/x/V.tsx:142:7', componente: 'CardValidacao'},
				{src: 'src/videos/x/V.tsx:90:3', componente: 'Pagina'},
			]);
		});
		it('um véu por cima (div vazia, sem dono) não é o ponto: vale o que está sob ele', () => {
			expect(ponto('veuPorCima')?.cadeia[0]?.src).toBe('src/videos/x/V.tsx:7:3');
		});
		it('conteúdo de canvas aponta o componente que o segura', () => {
			const p = ponto('canvasDeUmComponente');
			expect(p).toMatchObject({tag: 'canvas', desenho: 'canvas'});
			expect(p?.cadeia[0]).toEqual({src: 'src/videos/x/V.tsx:95:4', componente: 'Liquido'});
		});
	});
});
