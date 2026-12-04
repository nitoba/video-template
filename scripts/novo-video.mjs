#!/usr/bin/env bun
// Cria um vídeo novo a partir de src/videos/_modelo, registra a composição e abre o historico.jsonl (video_criado,
// autor humano: o usuário do sistema). Roda no bun porque importa o core do harness, que é TypeScript.
// Uso: bun run novo <slug> --marca <agrotrace|pectrace|checkwork> --titulo "Título do vídeo" [--estilo papel|luz] [--vertical] [--sem-narracao]
// Estilos (guia, seção "Estilos"): papel (padrão, _modelo) e luz (_modelo-luz, componentes soltos e luz da marca).
import {spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {registrar} from '../harness/core/andamento';
import {humano} from '../harness/core/autores';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const slug = args.find((a) => !a.startsWith('--'));
const opt = (k, d) => {
	const i = args.indexOf(`--${k}`);
	return i >= 0 ? args[i + 1] : d;
};
const marca = opt('marca', 'agrotrace');
const vertical = args.includes('--vertical');
const narracao = !args.includes('--sem-narracao');
const ESTILOS = {papel: '_modelo', luz: '_modelo-luz'};
const estilo = opt('estilo', 'papel');
if (!(estilo in ESTILOS)) {
	console.error(`Estilo "${estilo}" não existe. Use ${Object.keys(ESTILOS).join(' ou ')}.`);
	process.exit(1);
}
const titulo = opt('titulo', slug ? slug.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '');
if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
	console.error('Uso: bun run novo <slug-em-kebab-case> --marca agrotrace|pectrace|checkwork --titulo "Título"');
	process.exit(1);
}
const marcas = readFileSync(resolve(root, 'src/brands/index.ts'), 'utf8');
if (!new RegExp(`\\b${marca}\\b`).test(marcas.match(/BRANDS = \{([^}]*)\}/)?.[1] ?? '')) {
	console.error(`Marca "${marca}" não existe em src/brands/index.ts.`);
	process.exit(1);
}
const dir = resolve(root, 'src/videos', slug);
if (existsSync(dir)) {
	console.error(`Já existe: src/videos/${slug}`);
	process.exit(1);
}

cpSync(resolve(root, 'src/videos', ESTILOS[estilo]), dir, {recursive: true});
for (const f of readdirSync(dir)) {
	const p = resolve(dir, f);
	writeFileSync(p, readFileSync(p, 'utf8').replaceAll('__SLUG__', slug).replaceAll('__TITULO__', titulo).replaceAll('__BRAND__', marca));
}
if (vertical) {
	const tp = resolve(dir, 'timeline.json');
	writeFileSync(tp, JSON.stringify({...JSON.parse(readFileSync(tp, 'utf8')), width: 1080, height: 1920}, null, '\t') + '\n');
}
for (const sub of ['telas', 'lottie', 'voz/raw']) mkdirSync(resolve(root, 'public', slug, sub), {recursive: true});

const ident = slug.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
const UP = slug.toUpperCase().replace(/-/g, '_');
const reg = resolve(root, 'src/videos/index.ts');
let s = readFileSync(reg, 'utf8');
s = s.replace('// <imports>', `import {TOTAL as ${UP}_TOTAL} from './${slug}/story';\nimport {Video as ${ident}} from './${slug}/Video';\n// <imports>`);
s = s.replace('\t// <videos>', `\t{id: '${slug}', component: ${ident}, frames: ${UP}_TOTAL${vertical ? ', width: 1080, height: 1920' : ''}},\n\t// <videos>`);
writeFileSync(reg, s);

// O que o comando não pergunta fica com um padrão explícito, listado em `padroesAplicados` para quem pediu confirmar.
registrar(
	slug,
	{
		tipo: 'video_criado',
		por: humano(),
		briefing: {
			pedido: '',
			feature: '',
			repositorio: '',
			marca,
			titulo,
			narracao,
			publico: 'cliente final',
			duracao: 60,
			formato: vertical ? 'vertical' : 'horizontal',
			siglas: [],
			obrigatorio: [],
			padroesAplicados: [
				'pedido, feature e repositório: vazios até o briefing (briefing_atualizar)',
				narracao ? 'narração: sim (padrão do template; mude se o vídeo for sem voz)' : 'narração: não (pedido com --sem-narracao)',
				'público: cliente final (padrão da skill novo-video)',
				'duração: 60 s (a prova tem de 15 a 20 s)',
				vertical ? 'formato: vertical 1080×1920 (pedido com --vertical)' : 'formato: horizontal 1920×1080 (padrão)',
				opt('estilo') ? `estilo: ${estilo} (pedido com --estilo)` : 'estilo: papel (padrão; --estilo luz para o estilo do performance-dev)',
				opt('titulo') ? 'título: o informado em --titulo' : 'título: derivado do slug (não veio --titulo)',
				'siglas e o que tem de aparecer: nenhum até alguém dizer',
			],
		},
	},
	{raiz: root},
);

const r = spawnSync('node', [resolve(dir, 'trilha.mjs')], {stdio: 'inherit'});
if (r.status !== 0) process.exit(r.status ?? 1);
console.log(`
Vídeo criado: src/videos/${slug} (marca ${marca}, estilo ${estilo}).
Próximos passos: skill novo-video (seção "Mapa"). O briefing nasceu com padrões (veja src/videos/${slug}/ANDAMENTO.md,
gerado do historico.jsonl): complete-o com briefing_atualizar e siga para o material real e o tratamento.md, que
precisa de aprovação antes das capturas.`);
