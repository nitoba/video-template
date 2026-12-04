import ts from 'typescript';
import {afterEach, describe, expect, it, vi} from 'vitest';
import loaderAnotarJsx, {anotarJsx, regraDeAnotacao} from './anotar-jsx.mjs';

const RAIZ = '/repo';
const anotar = (codigo: string, arquivo = '/repo/src/videos/x/Video.tsx') => anotarJsx(codigo, arquivo, RAIZ);

describe('anotarJsx: data-src em cada elemento', () => {
	it('põe arquivo:linha:coluna (1-based, relativo à raiz) em elementos do DOM, com a tag intacta', () => {
		const saida = anotar(`export const V = () => (\n\t<div className="a">\n\t\t<span>oi</span>\n\t</div>\n);\n`);
		expect(saida).toContain('<div className="a" data-src="src/videos/x/Video.tsx:2:2">');
		expect(saida).toContain('<span data-src="src/videos/x/Video.tsx:3:3">oi</span>');
	});

	it('componente leva também data-jsx com o nome escrito no JSX; elemento do DOM não', () => {
		const saida = anotar(`const V = () => <><Card x={1} /><Ui.Botao /><b /></>;`);
		expect(saida).toContain('<Card x={1} data-src="src/videos/x/Video.tsx:1:19" data-jsx="Card" />');
		expect(saida).toContain('data-jsx="Ui.Botao"');
		expect(saida).toMatch(/<b data-src="[^"]+" \/>/);
		expect(saida).not.toMatch(/<b [^>]*data-jsx/);
	});

	it('não mexe nas linhas: o código anotado tem as mesmas linhas, e o `data-src` vem depois de um spread', () => {
		const codigo = `const V = (p) => (\n\t<div\n\t\t{...p}\n\t\tstyle={{color: 'red'}}\n\t>\n\t\t{p.a ? <i /> : null}\n\t</div>\n);`;
		const saida = anotar(codigo);
		expect(saida.split('\n')).toHaveLength(codigo.split('\n').length);
		expect(saida).toMatch(/\{\.\.\.p\}\n\t\tstyle=\{\{color: 'red'\}\} data-src="src\/videos\/x\/Video\.tsx:2:2"\n\t>/);
		expect(saida).toContain('<i data-src="src/videos/x/Video.tsx:6:10" />');
	});

	it('o resultado ainda é TSX válido (genéricos, fragmentos, expressões)', () => {
		const saida = anotar(`const L = <T,>(p: {a: T[]}) => <ul>{p.a.map((x, i) => <Item<T> key={i} v={x} />)}</ul>;`);
		const r = ts.transpileModule(saida, {reportDiagnostics: true, fileName: 'Video.tsx', compilerOptions: {jsx: ts.JsxEmit.ReactJSX}});
		expect(r.diagnostics).toEqual([]);
		expect(saida).toContain('<Item<T> key={i} v={x} data-src=');
	});

	it('o que está dentro de um Canvas (three, Skia) fica de fora: o Canvas é marcado, os filhos não', () => {
		const saida = anotar(`const V = () => <div><ThreeCanvas camera={{fov: 35}}><group><mesh /></group></ThreeCanvas><SkiaCanvas><Circle cx={1} /></SkiaCanvas></div>;`);
		expect(saida).toContain('<ThreeCanvas camera={{fov: 35}} data-src=');
		expect(saida).toContain('<SkiaCanvas data-src=');
		expect(saida).toContain('<group><mesh /></group>');
		expect(saida).toContain('<Circle cx={1} />');
	});

	it('um arquivo de cena do three (importa three ou @react-three) não é tocado', () => {
		const codigo = `import {useFrame} from '@react-three/fiber';\nconst P = () => <points><bufferGeometry /></points>;`;
		expect(anotar(codigo)).toBe(codigo);
		const codigo2 = `import * as THREE from 'three';\nconst P = () => <mesh />;`;
		expect(anotar(codigo2)).toBe(codigo2);
	});

	it('sem JSX devolve o mesmo texto', () => {
		const codigo = `export const total = 1 + 2;`;
		expect(anotar(codigo)).toBe(codigo);
	});
});

describe('o loader e a regra do webpack', () => {
	it('o loader usa o caminho do arquivo e a raiz das opções', () => {
		const saida = loaderAnotarJsx.call({resourcePath: '/repo/src/Root.tsx', rootContext: '/outra', getOptions: () => ({raiz: RAIZ})}, 'const R = () => <div />;');
		expect(saida).toContain('data-src="src/Root.tsx:1:17"');
	});

	it('a regra roda antes do esbuild (pre) e só em tsx/jsx do src/ do projeto', () => {
		const regra = regraDeAnotacao('/repo', '/repo/harness/dom/anotar-jsx.mjs');
		expect(regra).toMatchObject({enforce: 'pre', include: ['/repo/src'], use: [{loader: '/repo/harness/dom/anotar-jsx.mjs', options: {raiz: '/repo'}}]});
		expect(regra.test.test('Video.tsx') && regra.test.test('x.jsx')).toBe(true);
		expect(regra.test.test('x.ts')).toBe(false);
	});
});

describe('remotion.config.ts: o plugin só entra no Studio e no pacote do elemento_no_ponto, nunca no render', () => {
	type Config = {mode: string; resolve: Record<string, unknown>; module: {rules: unknown[]}};
	afterEach(() => {
		vi.unstubAllEnvs();
		vi.resetModules();
		vi.doUnmock('@remotion/cli/config');
		vi.doUnmock('@remotion/skia/enable');
	});

	/** Carrega o remotion.config.ts de verdade, com o `Config` do Remotion trocado por um que guarda o `overrideWebpackConfig`. */
	async function overrideDoProjeto() {
		let override: ((c: Config) => Config) | undefined;
		const Config = new Proxy({}, {get: (_a, nome) => (nome === 'overrideWebpackConfig' ? (f: typeof override) => void (override = f) : () => {})});
		vi.resetModules();
		vi.doMock('@remotion/cli/config', () => ({Config}));
		vi.doMock('@remotion/skia/enable', () => ({enableSkia: (c: Config) => c}));
		await import('../../remotion.config');
		if (!override) throw new Error('o remotion.config.ts não registrou overrideWebpackConfig');
		return override;
	}
	const regrasDoLoader = (c: Config) => c.module.rules.filter((r) => JSON.stringify(r).includes('anotar-jsx.mjs'));
	const base = (mode: string): Config => ({mode, resolve: {}, module: {rules: [{test: /\.tsx?$/}]}});

	it('no render (modo production, sem a variável) o loader não entra', async () => {
		vi.stubEnv('REMOTION_ANOTAR_JSX', '');
		const aplicar = await overrideDoProjeto();
		const config = aplicar(base('production'));
		expect(regrasDoLoader(config)).toEqual([]);
		expect(config.module.rules).toHaveLength(1);
	});

	it('no Studio (modo development) o loader entra', async () => {
		vi.stubEnv('REMOTION_ANOTAR_JSX', '');
		expect(regrasDoLoader((await overrideDoProjeto())(base('development')))).toHaveLength(1);
	});

	it('o pacote do elemento_no_ponto liga o loader no modo production com REMOTION_ANOTAR_JSX=1', async () => {
		vi.stubEnv('REMOTION_ANOTAR_JSX', '1');
		expect(regrasDoLoader((await overrideDoProjeto())(base('production')))).toHaveLength(1);
	});

	it('o alias @ continua, nos dois casos', async () => {
		const aplicar = await overrideDoProjeto();
		expect(aplicar(base('production')).resolve).toMatchObject({alias: {'@': expect.stringMatching(/src$/)}});
	});
});
