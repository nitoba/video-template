// O pacote (bundle) do Remotion com `data-src`, que o Chrome do `elemento_no_ponto` e da conferência abre. Um por estado do código:
// a impressão digital cobre `src/`, a configuração do Remotion e o plugin, então só se refaz quando algo disso muda (~15 s a frio).
// Sai do `remotion bundle` da própria CLI, com a config do projeto, para ser o mesmo código que o render usa, só com o plugin ligado.
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {join, relative} from 'node:path';
import type {Executor} from '../core/acoes';

const PRONTO = '.pronto';
const RAIZES = ['remotion.config.ts', 'package.json', 'tsconfig.json', 'harness/dom/anotar-jsx.mjs'];

function arquivosDe(pasta: string, lista: string[] = []): string[] {
	if (!existsSync(pasta)) return lista;
	for (const e of readdirSync(pasta, {withFileTypes: true})) {
		const caminho = join(pasta, e.name);
		if (e.isDirectory()) arquivosDe(caminho, lista);
		else lista.push(caminho);
	}
	return lista;
}

/** Quando o código muda, o pacote muda: tamanho e data de cada arquivo de `src/` e dos arquivos de configuração. */
export function impressaoDoCodigo(raiz: string): string {
	const h = createHash('sha1');
	const todos = [...arquivosDe(join(raiz, 'src')), ...RAIZES.map((r) => join(raiz, r)).filter(existsSync)].sort();
	for (const f of todos) {
		const s = statSync(f);
		h.update(`${relative(raiz, f)}:${s.size}:${Math.floor(s.mtimeMs)}\n`);
	}
	return h.digest('hex').slice(0, 12);
}

export type Pacote = {dir: string; reaproveitado: boolean; ms: number};

/** Os pacotes que estão sendo feitos neste processo: duas ferramentas ao mesmo tempo esperam o mesmo. */
const fazendo = new Map<string, Promise<Pacote>>();

export function pastaDosPacotes(raiz: string): string {
	return join(raiz, 'node_modules', '.cache', 'harness-dom');
}

/** O pacote do código de agora: reaproveita o do disco ou roda `remotion bundle` com `REMOTION_ANOTAR_JSX=1`. */
export function garantirPacote(raiz: string, executar: Executor, aoEscrever?: (linha: string) => void): Promise<Pacote> {
	const base = pastaDosPacotes(raiz);
	const dir = join(base, `pacote-${impressaoDoCodigo(raiz)}`);
	if (existsSync(join(dir, PRONTO))) return Promise.resolve({dir, reaproveitado: true, ms: 0});
	const andamento = fazendo.get(dir);
	if (andamento) return andamento;
	const p = construir(raiz, base, dir, executar, aoEscrever).finally(() => fazendo.delete(dir));
	fazendo.set(dir, p);
	return p;
}

async function construir(raiz: string, base: string, dir: string, executar: Executor, aoEscrever?: (linha: string) => void): Promise<Pacote> {
	const t0 = performance.now();
	mkdirSync(base, {recursive: true});
	const provisorio = `${dir}.${process.pid}.tmp`;
	const publicaVazia = `${provisorio}-public`;
	rmSync(provisorio, {recursive: true, force: true});
	mkdirSync(publicaVazia, {recursive: true});
	try {
		// `--bundle-cache=false`: o cache do webpack é um só por modo e este pacote tem outra config; sem isto cada pacote nosso apagaria o cache do render.
		// A pasta `public` (centenas de MB) não entra: o servidor local a serve direto da raiz.
		const r = await executar(
			'bunx',
			['remotion', 'bundle', 'src/index.ts', `--out-dir=${provisorio}`, `--public-dir=${publicaVazia}`, '--bundle-cache=false', '--disable-git-source', '--disable-ask-ai', '--log=error'],
			{cwd: raiz, aoEscrever, env: {REMOTION_ANOTAR_JSX: '1'}},
		);
		if (r.codigo !== 0 || !existsSync(join(provisorio, 'index.html'))) {
			throw new Error(`remotion bundle falhou (código ${r.codigo}):\n${(r.stderr || r.stdout).slice(-1500)}`);
		}
		writeFileSync(join(provisorio, PRONTO), new Date().toISOString());
		if (existsSync(dir)) rmSync(provisorio, {recursive: true, force: true});
		else renameSync(provisorio, dir);
	} finally {
		rmSync(publicaVazia, {recursive: true, force: true});
		rmSync(provisorio, {recursive: true, force: true});
	}
	// Só o pacote de agora fica: os outros são de código que já mudou.
	for (const e of readdirSync(base)) if (e.startsWith('pacote-') && join(base, e) !== dir) rmSync(join(base, e), {recursive: true, force: true});
	return {dir, reaproveitado: false, ms: Math.round(performance.now() - t0)};
}

/** Lê o `index.html` do pacote e injeta, antes de qualquer script, o que o renderizador do Remotion põe na página (`setPropsAndEnv`). */
export function htmlDoPacote(dir: string, quadroInicial: number): string {
	const html = readFileSync(join(dir, 'index.html'), 'utf8');
	const globais = `<script>
window.remotion_puppeteerTimeout = 60000;
window.remotion_isMainTab = true;
window.remotion_mediaCacheSizeInBytes = 100 * 1024 * 1024;
window.remotion_initialMemoryAvailable = 1024 * 1024 * 1024;
window.remotion_sampleRate = 48000;
window.process = window.process || {};
window.process.env = window.process.env || {};
window.process.env.NODE_ENV = 'production';
window.remotion_broadcastChannel = new BroadcastChannel('remotion-video-frame-extraction');
window.remotion_inputProps = '{}';
window.remotion_initialFrame = ${quadroInicial};
window.remotion_attempt = 1;
window.remotion_proxyPort = 0;
window.remotion_audioEnabled = false;
window.remotion_videoEnabled = true;
window.remotion_logLevel = 'error';
window.alert = window.confirm = () => false;
</script>`;
	return html.includes('<head>') ? html.replace('<head>', `<head>${globais}`) : globais + html;
}
