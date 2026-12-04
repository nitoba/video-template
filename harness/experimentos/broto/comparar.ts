// Compara um quadro de cada pose com a arte aprovada, por sobreposição (vermelho = só a referência,
// ciano = só o Lottie, branco = coincide). Gera o Lottie em escala 1 numa pasta temporária.
// Uso: bun harness/experimentos/broto/comparar.ts <saida.png> [pose ...]
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {capturar} from './cdp';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, '../../..');
const REF = join(RAIZ, 'docs/harness/amostras/mascote');
const LOTTIE_JS = join(RAIZ, 'node_modules/lottie-web/build/player/lottie.min.js');

const [saida, ...pedidas] = process.argv.slice(2);
if (!saida) throw new Error('uso: comparar.ts <saida.png> [pose ...]');
const QUADROS: Record<string, number> = {ocioso: 0, pensando: 0, trabalhando: 0, espera: 0, comemorando: 25, falhou: 0, dormindo: 0};
const poses = pedidas.length ? pedidas : Object.keys(QUADROS);

const tmp = mkdtempSync(join(tmpdir(), 'broto-'));
const g = Bun.spawnSync(['bun', join(AQUI, 'gerar.ts'), ...poses], {env: {...process.env, BROTO_ESCALA: '1', BROTO_SAIDA: tmp}});
if (g.exitCode !== 0) throw new Error(g.stderr.toString());

const T = 340;
const linhas = poses
	.map((p, n) => {
		const dados = readFileSync(join(tmp, `broto-${p}.json`), 'utf8');
		return `<div class="l"><div class="c"><img src="file://${REF}/broto-${p}.png"></div>
<div class="c" id="m${n}"></div>
<div class="c sob"><div class="v"><img class="ref" src="file://${REF}/broto-${p}.png"></div><div class="v mix" id="o${n}"></div></div></div>
<script>(function(){var d=${dados};
['m${n}','o${n}'].forEach(function(id){var a=lottie.loadAnimation({container:document.getElementById(id),renderer:'svg',loop:false,autoplay:false,animationData:JSON.parse(JSON.stringify(d))});a.goToAndStop(${QUADROS[p]},true);});})();</script>`;
	})
	.join('\n');

const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#121512;font:0}
.l{display:flex;height:${T}px}
.c{width:${T}px;height:${T}px;position:relative;background:#121512;overflow:hidden}
.c img,.c svg{position:absolute;inset:0;width:${T}px;height:${T}px}
.c>div{width:${T}px;height:${T}px}
.sob{background:#000}
.v{position:absolute;inset:0;mix-blend-mode:screen}
.ref{filter:url(#vermelho)}
.mix{filter:url(#ciano)}
</style>
<svg width="0" height="0"><filter id="vermelho"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"/></filter>
<filter id="ciano"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter></svg>
<script>${readFileSync(LOTTIE_JS, 'utf8')}</script>
${linhas}`;
const arq = join(tmp, 'comparar.html');
writeFileSync(arq, html);
mkdirSync(dirname(resolve(saida)), {recursive: true});
await capturar(arq, resolve(saida), T * 3, T * poses.length);
console.log(`ok: ${resolve(saida)}`);
