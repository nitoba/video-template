// Os arquivos de um vídeo que a pessoa pode apontar ao pi com "@" (ação `arquivos_listar`): o que está em `src/videos/<slug>/`
// e em `public/<slug>/` (as capturas e a trilha), como caminhos relativos à raiz do template, com barra, que o pi lê como estão.
import {existsSync, readdirSync, realpathSync} from 'node:fs';
import {isAbsolute, join, relative} from 'node:path';
import {ARQUIVOS_DO_CORE} from '../../../core/regras';

/** Um vídeo bem grande tem centenas de quadros e capturas; o menu mostra poucos de cada vez, então a lista tem teto. */
export const MAXIMO_DE_ARQUIVOS = 400;
const PROFUNDIDADE_MAXIMA = 4;

/** O slug é o nome da pasta do vídeo: nada de `..` nem de barra, para a listagem nunca sair de `src/videos/` e `public/`. */
export const slugValido = (slug: string) => /^[a-z0-9][a-z0-9._-]*$/i.test(slug) && !slug.includes('..');

/** O caminho real de `relativa` fica dentro da raiz real? Uma pasta que é link para fora (`public/<slug>` → `~`) não é listada. */
function dentroDaRaiz(raiz: string, relativa: string): boolean {
	try {
		const dentro = relative(realpathSync(raiz), realpathSync(join(raiz, relativa)));
		return dentro === '' || (!dentro.startsWith('..') && !isAbsolute(dentro));
	} catch {
		return false;
	}
}

/** Os arquivos de `pasta` (relativa à raiz), os mais rasos primeiro; pastas e arquivos que começam com ponto (`.aprovados`) ficam de fora. */
function arquivosDaPasta(raiz: string, pasta: string): string[] {
	const achados: {caminho: string; fundo: number}[] = [];
	const andar = (relativa: string, fundo: number) => {
		if (fundo > PROFUNDIDADE_MAXIMA || achados.length >= MAXIMO_DE_ARQUIVOS || !dentroDaRaiz(raiz, relativa)) return;
		let entradas;
		try {
			entradas = readdirSync(join(raiz, relativa), {withFileTypes: true});
		} catch {
			return;
		}
		for (const e of entradas.sort((a, b) => a.name.localeCompare(b.name))) {
			if (e.name.startsWith('.') || e.name === 'node_modules') continue;
			const caminho = `${relativa}/${e.name}`;
			if (e.isDirectory()) andar(caminho, fundo + 1);
			else if (e.isFile()) achados.push({caminho, fundo});
		}
	};
	andar(pasta, 0);
	return achados.sort((a, b) => a.fundo - b.fundo || a.caminho.localeCompare(b.caminho)).map((a) => a.caminho);
}

/** `undefined` se o vídeo não existe (nem `src/videos/<slug>/`). O que está solto no vídeo vem antes das capturas de `public/`. */
export function arquivosDoVideo(raiz: string, slug: string): string[] | undefined {
	if (!slugValido(slug) || !existsSync(join(raiz, 'src', 'videos', slug)) || !dentroDaRaiz(raiz, `src/videos/${slug}`)) return undefined;
	// Os arquivos que só o core lê e grava (`historico.jsonl`, `ANDAMENTO.md`) ficam de fora: apontá-los ao pi daria um veto.
	return [...arquivosDaPasta(raiz, `src/videos/${slug}`), ...arquivosDaPasta(raiz, `public/${slug}`)].filter((c) => !ARQUIVOS_DO_CORE.test(c)).slice(0, MAXIMO_DE_ARQUIVOS);
}
