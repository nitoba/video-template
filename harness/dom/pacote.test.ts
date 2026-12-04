import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import type {Executor} from '../core/acoes';
import {garantirPacote, htmlDoPacote, impressaoDoCodigo, pastaDosPacotes} from './pacote';

const raizes: string[] = [];
afterEach(() => {
	for (const r of raizes.splice(0)) rmSync(r, {recursive: true, force: true});
});

function raiz(): string {
	const r = mkdtempSync(join(tmpdir(), 'pacote-teste-'));
	raizes.push(r);
	mkdirSync(join(r, 'src'), {recursive: true});
	writeFileSync(join(r, 'src', 'Video.tsx'), 'export const V = () => <div />;');
	writeFileSync(join(r, 'remotion.config.ts'), '// config');
	return r;
}

type Chamada = {comando: string; args: string[]; env?: Record<string, string>; publicaExistia: boolean};

/** Um `remotion bundle` falso: escreve o `index.html` onde a CLI pediria (`--out-dir`). */
function executorDoBundle(chamadas: Chamada[], falhar = false): Executor {
	return async (comando, args, opcoes) => {
		const saida = args.find((a) => a.startsWith('--out-dir='))?.slice('--out-dir='.length) ?? '';
		const publica = args.find((a) => a.startsWith('--public-dir='))?.slice('--public-dir='.length) ?? '';
		chamadas.push({comando, args, env: opcoes.env, publicaExistia: existsSync(publica)});
		await new Promise((r) => setTimeout(r, 5));
		if (falhar) return {codigo: 1, stdout: '', stderr: 'webpack quebrou'};
		mkdirSync(saida, {recursive: true});
		writeFileSync(join(saida, 'index.html'), '<html><head><title>t</title></head><body></body></html>');
		return {codigo: 0, stdout: '', stderr: ''};
	};
}

describe('impressaoDoCodigo', () => {
	it('é a mesma enquanto o código não muda, e muda com o src/, a config do Remotion ou o plugin', () => {
		const r = raiz();
		const a = impressaoDoCodigo(r);
		expect(impressaoDoCodigo(r)).toBe(a);
		writeFileSync(join(r, 'src', 'Video.tsx'), 'export const V = () => <div>mais</div>;');
		const b = impressaoDoCodigo(r);
		expect(b).not.toBe(a);
		writeFileSync(join(r, 'remotion.config.ts'), '// outra config, bem maior');
		expect(impressaoDoCodigo(r)).not.toBe(b);
	});
	it('um arquivo novo em src/ conta', () => {
		const r = raiz();
		const a = impressaoDoCodigo(r);
		writeFileSync(join(r, 'src', 'Novo.tsx'), 'x');
		expect(impressaoDoCodigo(r)).not.toBe(a);
	});
});

describe('garantirPacote', () => {
	it('roda o remotion bundle da CLI com a config do projeto, REMOTION_ANOTAR_JSX=1, sem o cache do webpack e sem copiar a pasta public', async () => {
		const r = raiz();
		const chamadas: Chamada[] = [];
		const p = await garantirPacote(r, executorDoBundle(chamadas));
		expect(p).toMatchObject({reaproveitado: false});
		expect(p.dir.startsWith(pastaDosPacotes(r))).toBe(true);
		expect(existsSync(join(p.dir, 'index.html'))).toBe(true);
		expect(existsSync(join(p.dir, '.pronto'))).toBe(true);
		const c = chamadas[0]!;
		expect(c).toMatchObject({comando: 'bunx', env: {REMOTION_ANOTAR_JSX: '1'}, publicaExistia: true});
		expect(c.args).toEqual(expect.arrayContaining(['remotion', 'bundle', 'src/index.ts', '--bundle-cache=false', '--disable-git-source']));
		// a pasta public vazia que ele usou não sobra, nem sobra pasta provisória
		expect(readdirSync(pastaDosPacotes(r))).toEqual([p.dir.split('/').pop()]);
	});

	it('o segundo pedido com o mesmo código reaproveita o pacote do disco, sem rodar nada', async () => {
		const r = raiz();
		const chamadas: Chamada[] = [];
		const a = await garantirPacote(r, executorDoBundle(chamadas));
		const b = await garantirPacote(r, executorDoBundle(chamadas));
		expect(b).toEqual({dir: a.dir, reaproveitado: true, ms: 0});
		expect(chamadas).toHaveLength(1);
	});

	it('dois pedidos ao mesmo tempo esperam o mesmo bundle', async () => {
		const r = raiz();
		const chamadas: Chamada[] = [];
		const [a, b] = await Promise.all([garantirPacote(r, executorDoBundle(chamadas)), garantirPacote(r, executorDoBundle(chamadas))]);
		expect(a.dir).toBe(b.dir);
		expect(chamadas).toHaveLength(1);
	});

	it('o código mudou: faz outro pacote e apaga o antigo', async () => {
		const r = raiz();
		const chamadas: Chamada[] = [];
		const a = await garantirPacote(r, executorDoBundle(chamadas));
		writeFileSync(join(r, 'src', 'Video.tsx'), 'export const V = () => <div>novo</div>;');
		const b = await garantirPacote(r, executorDoBundle(chamadas));
		expect(b.dir).not.toBe(a.dir);
		expect(chamadas).toHaveLength(2);
		expect(existsSync(a.dir)).toBe(false);
		expect(readdirSync(pastaDosPacotes(r))).toHaveLength(1);
	});

	it('o bundle que falha lança com o fim da saída e não deixa pacote pela metade', async () => {
		const r = raiz();
		await expect(garantirPacote(r, executorDoBundle([], true))).rejects.toThrow(/remotion bundle falhou \(código 1\):\nwebpack quebrou/);
		expect(readdirSync(pastaDosPacotes(r))).toEqual([]);
		// e o próximo pedido tenta de novo
		const chamadas: Chamada[] = [];
		await garantirPacote(r, executorDoBundle(chamadas));
		expect(chamadas).toHaveLength(1);
	});
});

describe('htmlDoPacote', () => {
	it('injeta, antes de tudo no <head>, os globais que o renderizador do Remotion põe, com o quadro inicial', () => {
		const r = raiz();
		const dir = join(r, 'pacote');
		mkdirSync(dir);
		writeFileSync(join(dir, 'index.html'), '<html><head><title>t</title></head><body></body></html>');
		const html = htmlDoPacote(dir, 126);
		expect(html.indexOf('window.remotion_initialFrame = 126')).toBeGreaterThan(0);
		expect(html.indexOf('window.remotion_initialFrame')).toBeLessThan(html.indexOf('<title>'));
		expect(html).toContain("window.remotion_inputProps = '{}'");
		expect(html).toContain('window.remotion_audioEnabled = false');
		expect(readFileSync(join(dir, 'index.html'), 'utf8')).not.toContain('remotion_initialFrame');
	});
});
