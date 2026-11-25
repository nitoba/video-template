// Instala componentes do registro RemoCN (https://remocn.dev) sem o CLI do shadcn: bun run remocn screenshot-tour
// Grava cada arquivo do registro byte a byte em src/<target>, com as dependências do registro (@remocn/*).
// Por que não `npx shadcn add`: o CLI troca literais " " por "" (split(" ") vira split("")), e instala pacotes
// @remotion/* numa versão diferente da do `remotion` do projeto.
import {execFileSync} from 'node:child_process';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';

const RAIZ = join(dirname(new URL(import.meta.url).pathname), '..');
const nomes = process.argv.slice(2).map((n) => n.replace(/^@remocn\//, ''));
if (nomes.length === 0) {
	console.error('Uso: bun run remocn <componente>...   (ex.: bun run remocn screenshot-tour caption-karaoke)');
	process.exit(1);
}

const pkg = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8'));
const instalados = {...pkg.dependencies, ...pkg.devDependencies};
const versaoRemotion = instalados.remotion;

const vistos = new Set();
const npm = new Set();
const gravados = [];

const instalar = async (nome) => {
	if (vistos.has(nome)) return;
	vistos.add(nome);
	const res = await fetch(`https://remocn.dev/r/${nome}.json`);
	if (!res.ok) throw new Error(`${nome}: o registro respondeu ${res.status}`);
	const item = await res.json();
	for (const dep of item.registryDependencies ?? []) {
		if (!dep.startsWith('@remocn/')) throw new Error(`${nome}: dependência fora do registro RemoCN: ${dep}`);
		await instalar(dep.slice('@remocn/'.length));
	}
	for (const dep of item.dependencies ?? []) npm.add(dep);
	for (const f of item.files ?? []) {
		if (!f.target || f.target.includes('..')) throw new Error(`${nome}: arquivo sem destino válido: ${f.path}`);
		const destino = join(RAIZ, 'src', f.target);
		mkdirSync(dirname(destino), {recursive: true});
		writeFileSync(destino, f.content);
		gravados.push(`src/${f.target}`);
	}
};

for (const nome of nomes) await instalar(nome);

// Pacotes @remotion/* sempre na versão exata do `remotion` do projeto; os demais, só se faltarem.
const faltando = [...npm]
	.map((d) => d.replace(/@[^@/]+$/, ''))
	.filter((d) => !instalados[d])
	.map((d) => (d.startsWith('@remotion/') ? `${d}@${versaoRemotion}` : d));
if (faltando.length > 0) execFileSync('bun', ['add', '--exact', ...faltando], {cwd: RAIZ, stdio: 'inherit'});

console.log(`RemoCN: ${[...vistos].join(', ')}`);
console.log(`${gravados.length} arquivos gravados em src/components/remocn e src/lib/remocn*.`);
if (faltando.length > 0) console.log(`Pacotes adicionados: ${faltando.join(', ')}`);
