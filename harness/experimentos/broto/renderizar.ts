// Gera os Lottie, renderiza cada pose em PNG com transparência (192x192), confere o fechamento do laço
// e monta a folha de contato e a prévia em MP4.
// Uso: bun harness/experimentos/broto/renderizar.ts [pose ...]   (sem argumento, todas as poses)
//      --sem-previa  pula folha.png e previa.mp4
import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {capturar} from './cdp';
import {POSES} from './gerar';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../../..');
const MASCOTE = join(RAIZ, 'docs/harness/amostras/mascote');
const FRAMES = join(MASCOTE, 'frames');
const ENTRADA = join(AQUI, 'remotion/index.ts');
const CONFIG = join(AQUI, 'remotion/remotion.config.ts');
const LADO = 192;
const ESCALA = LADO / 512;

const args = process.argv.slice(2);
const previa = !args.includes('--sem-previa');
const nomes = args.filter((a) => !a.startsWith('-'));
const poses = nomes.length ? nomes : Object.keys(POSES);

function remotion(argv: string[]) {
	const r = Bun.spawnSync([join(RAIZ, 'node_modules/.bin/remotion'), ...argv, `--config=${CONFIG}`, '--log=error'], {cwd: RAIZ, stdout: 'inherit', stderr: 'inherit'});
	if (r.exitCode !== 0) throw new Error(`remotion ${argv[0]} falhou`);
}

const g = Bun.spawnSync(['bun', join(AQUI, 'gerar.ts'), ...Object.keys(POSES)], {stdout: 'inherit', stderr: 'inherit'});
if (g.exitCode !== 0) throw new Error('gerar.ts falhou');

const tmp = mkdtempSync(join(tmpdir(), 'broto-seq-'));
const relatorio: string[] = [];
for (const pose of poses) {
	const lottie = JSON.parse(readFileSync(join(MASCOTE, `lottie/broto-${pose}.json`), 'utf8')) as {op: number};
	const N = lottie.op;
	const dir = join(tmp, pose);
	remotion(['render', ENTRADA, `broto-${pose}`, '--sequence', '--image-format=png', `--scale=${ESCALA}`, `--output=${dir}`]);
	const arqs = readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
	if (arqs.length !== N + 1) throw new Error(`${pose}: esperava ${N + 1} quadros, vieram ${arqs.length}`);
	const bytes = arqs.map((f) => readFileSync(join(dir, f)));
	const saida = join(FRAMES, pose);
	rmSync(saida, {recursive: true, force: true});
	mkdirSync(saida, {recursive: true});
	for (let n = 0; n < N; n++) writeFileSync(join(saida, `${String(n).padStart(4, '0')}.png`), bytes[n]);
	relatorio.push(`${pose}: ${N} quadros, ${(N / 30).toFixed(1)} s`);
}
console.log(relatorio.join('\n'));

// O quadro N (um a mais, só para prova) tem de ser igual ao 0: é o que fecha o laço sem emenda.
console.log('fechamento do laço:');
const lacos = Bun.spawnSync(['uv', 'run', '--quiet', '--with', 'pillow', '--with', 'numpy', 'python', join(AQUI, 'conferir.py'), '--laco', tmp], {stdout: 'inherit', stderr: 'inherit'});
if (lacos.exitCode !== 0) throw new Error('algum laço não fecha');

if (previa && !nomes.length) {
	// folha de contato: uma linha por pose, 8 quadros espaçados, sobre #121512
	const linhas = Object.keys(POSES)
		.map((pose) => {
			const N = readdirSync(join(FRAMES, pose)).length;
			const cel = Array.from({length: 8}, (_, i) => {
				const q = String(Math.round((i * N) / 8)).padStart(4, '0');
				return `<img src="file://${join(FRAMES, pose, q)}.png">`;
			}).join('');
			return `<div class="l"><span>${pose}</span>${cel}</div>`;
		})
		.join('');
	const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#121512}.l{display:flex;align-items:center;height:${LADO}px}
span{width:130px;padding-left:14px;box-sizing:border-box;color:#9AA39A;font:15px system-ui,sans-serif}
img{width:${LADO}px;height:${LADO}px}</style>${linhas}`;
	const arq = join(tmp, 'folha.html');
	writeFileSync(arq, html);
	await capturar(arq, join(FRAMES, 'folha.png'), 130 + 8 * LADO, 7 * LADO, 800);
	remotion(['render', ENTRADA, 'previa', '--codec=h264', `--output=${join(FRAMES, 'previa.mp4')}`]);
	console.log(`folha: ${join(FRAMES, 'folha.png')}\nprévia: ${join(FRAMES, 'previa.mp4')}`);
}
rmSync(tmp, {recursive: true, force: true});
if (!existsSync(FRAMES)) throw new Error('sem frames');
