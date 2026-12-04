import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {basename, join} from 'node:path';
import Type from 'typebox';
import {ErroEsquema, Fase, interpretar} from './esquemas';
import {NOMES_FERRAMENTA} from './fases';
import {RAIZ_PADRAO} from './historico';

/** Papéis são dados: cada `harness/papeis/<nome>.md` é um papel (frontmatter + instruções). Acrescentar um papel é acrescentar um arquivo. */
export const PASTA_DOS_PAPEIS = 'harness/papeis';

/** As ferramentas do pi que um papel pode listar, além das do harness. */
export const FERRAMENTAS_DO_PI = ['read', 'grep', 'find', 'ls', 'bash', 'edit', 'write'] as const;

const MODELO = /^[a-z0-9][a-z0-9.-]*\/[A-Za-z0-9][A-Za-z0-9._:-]*$/;

const EsquemaDoPapel = Type.Object(
	{
		nome: Type.String({pattern: '^[a-z][a-z0-9-]*$'}),
		descricao: Type.String({minLength: 10}),
		fases: Type.Array(Fase, {minItems: 1}),
		/** A lista de permissão que o pi recebe em `--tools`. */
		ferramentas: Type.Array(Type.Enum([...FERRAMENTAS_DO_PI, ...NOMES_FERRAMENTA]), {minItems: 1}),
		/** Seções do guia (títulos exatos de `##`) que entram no contexto do papel. */
		guia: Type.Optional(Type.Array(Type.String({minLength: 1}))),
		/** `provedor/id`, como o pi nomeia. É o padrão do papel; quem pede pode trocar. */
		modelo: Type.String({pattern: MODELO.source}),
		/** As instruções: o texto depois do frontmatter. */
		instrucoes: Type.String({minLength: 20}),
	},
	{additionalProperties: false},
);
export type DefPapel = Type.Static<typeof EsquemaDoPapel>;

const LISTAS = new Set(['fases', 'ferramentas', 'guia']);

/** Separa o frontmatter (`chave: valor`, listas separadas por vírgula) das instruções. */
function dividir(texto: string, onde: string): {campos: Record<string, string>; corpo: string} {
	const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(texto);
	if (!m) throw new ErroEsquema(`${onde}: falta o frontmatter (um bloco "---" no começo do arquivo com nome, descricao, fases, ferramentas, guia e modelo)`);
	const campos: Record<string, string> = {};
	for (const linha of m[1]!.split(/\r?\n/)) {
		if (!linha.trim()) continue;
		const i = linha.indexOf(':');
		if (i < 1) throw new ErroEsquema(`${onde}: linha de frontmatter sem "chave: valor": "${linha}"`);
		const chave = linha.slice(0, i).trim();
		if (chave in campos) throw new ErroEsquema(`${onde}: o campo "${chave}" aparece duas vezes`);
		campos[chave] = linha.slice(i + 1).trim();
	}
	return {campos, corpo: m[2]!.trim()};
}

/** Lê um arquivo de papel. Lança `ErroEsquema` dizendo o arquivo e o campo errado. `nome` tem de ser o nome do arquivo. */
export function lerPapel(texto: string, onde: string): DefPapel {
	const {campos, corpo} = dividir(texto, onde);
	const bruto = Object.fromEntries(
		Object.entries(campos).map(([k, v]) => [k, LISTAS.has(k) ? v.split(',').map((x) => x.trim()).filter(Boolean) : v]),
	);
	const papel = interpretar(EsquemaDoPapel, {...bruto, instrucoes: corpo}, onde);
	const esperado = basename(onde).replace(/\.md$/, '');
	if (papel.nome !== esperado) throw new ErroEsquema(`${onde}: o nome do papel ("${papel.nome}") tem de ser o do arquivo ("${esperado}")`);
	return papel;
}

export type Papeis = Record<string, DefPapel>;

/** Todos os papéis da pasta `harness/papeis` da raiz. Um arquivo ruim derruba a carga: um papel meio lido seria pior que nenhum. */
export function carregarPapeis(raiz = RAIZ_PADRAO): Papeis {
	const pasta = join(raiz, PASTA_DOS_PAPEIS);
	if (!existsSync(pasta)) return {};
	const papeis: Papeis = {};
	for (const arquivo of readdirSync(pasta).filter((a) => a.endsWith('.md')).sort()) {
		const papel = lerPapel(readFileSync(join(pasta, arquivo), 'utf8'), join(PASTA_DOS_PAPEIS, arquivo));
		papeis[papel.nome] = papel;
	}
	return papeis;
}

/** O papel pelo nome, ou um erro que lista os que existem. */
export function papelPorNome(papeis: Papeis, nome: string): DefPapel {
	const papel = papeis[nome];
	if (!papel) throw new Error(`Não há o papel "${nome}". Os que existem: ${Object.keys(papeis).join(', ') || '(nenhum)'}.`);
	return papel;
}
