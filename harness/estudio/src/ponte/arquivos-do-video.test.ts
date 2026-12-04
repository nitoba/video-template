import {mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {arquivosDoVideo, MAXIMO_DE_ARQUIVOS, slugValido} from './arquivos-do-video';

const raizes: string[] = [];
afterEach(() => raizes.splice(0).forEach((r) => rmSync(r, {recursive: true, force: true})));

function template(arquivos: string[]): string {
	const raiz = mkdtempSync(join(tmpdir(), 'estudio-arquivos-'));
	raizes.push(raiz);
	for (const a of arquivos) {
		mkdirSync(join(raiz, a, '..'), {recursive: true});
		writeFileSync(join(raiz, a), 'x');
	}
	return raiz;
}

describe('arquivos do vídeo', () => {
	it('lista o que está em src/videos/<slug>/ e as capturas de public/<slug>/, relativos à raiz, o vídeo antes das capturas', () => {
		const raiz = template([
			'src/videos/v/tratamento.md',
			'src/videos/v/timeline.json',
			'src/videos/v/sub/fundo.ts',
			'public/v/telas/lista.png',
			'public/v/voz/f01.wav',
			'src/videos/outro/nao-entra.md',
			'public/outro/nao-entra.png',
		]);
		expect(arquivosDoVideo(raiz, 'v')).toEqual([
			'src/videos/v/timeline.json',
			'src/videos/v/tratamento.md',
			'src/videos/v/sub/fundo.ts',
			'public/v/telas/lista.png',
			'public/v/voz/f01.wav',
		]);
	});

	it('pastas e arquivos que começam com ponto (.aprovados) e node_modules ficam de fora', () => {
		const raiz = template(['src/videos/v/a.md', 'src/videos/v/.aprovados/abc.md', 'src/videos/v/.segredo', 'src/videos/v/node_modules/x/y.js']);
		expect(arquivosDoVideo(raiz, 'v')).toEqual(['src/videos/v/a.md']);
	});

	it('o historico.jsonl e o ANDAMENTO.md, que só o core lê, ficam de fora (apontá-los ao pi daria um veto)', () => {
		const raiz = template(['src/videos/v/historico.jsonl', 'src/videos/v/ANDAMENTO.md', 'src/videos/v/narracao.json']);
		expect(arquivosDoVideo(raiz, 'v')).toEqual(['src/videos/v/narracao.json']);
	});

	it('um vídeo sem capturas em public/ lista só o que tem; um vídeo que não existe devolve undefined', () => {
		const raiz = template(['src/videos/v/a.md']);
		expect(arquivosDoVideo(raiz, 'v')).toEqual(['src/videos/v/a.md']);
		expect(arquivosDoVideo(raiz, 'fantasma')).toBeUndefined();
	});

	it('o slug não sai de src/videos: barra e ".." não valem', () => {
		const raiz = template(['src/videos/v/a.md', 'segredo.txt']);
		for (const ruim of ['..', '../v', 'v/..', '', '/etc', 'a/b']) {
			expect(slugValido(ruim), ruim).toBe(false);
			expect(arquivosDoVideo(raiz, ruim), ruim).toBeUndefined();
		}
		expect(slugValido('validacao-atendimentos-2')).toBe(true);
	});

	it('uma pasta do vídeo que é link para fora do template não é seguida', () => {
		const raiz = template(['src/videos/v/a.md']);
		const longe = template(['segredo.txt', 'sub/outro.txt']);
		mkdirSync(join(raiz, 'public'));
		symlinkSync(longe, join(raiz, 'public', 'v'), 'dir'); // public/v aponta para fora
		symlinkSync(longe, join(raiz, 'src', 'videos', 'v', 'fora'), 'dir'); // e um link dentro da pasta do vídeo também
		expect(arquivosDoVideo(raiz, 'v')).toEqual(['src/videos/v/a.md']);
		const ligado = template(['public/w/q.png']);
		mkdirSync(join(ligado, 'src'));
		symlinkSync(longe, join(ligado, 'src', 'videos'), 'dir'); // src/videos inteira fora
		expect(arquivosDoVideo(ligado, 'sub')).toBeUndefined();
	});

	it('um vídeo com milhares de arquivos tem teto', () => {
		const raiz = template(Array.from({length: MAXIMO_DE_ARQUIVOS + 50}, (_, i) => `public/v/q${i}.png`).concat('src/videos/v/a.md'));
		expect(arquivosDoVideo(raiz, 'v')!.length).toBe(MAXIMO_DE_ARQUIVOS);
	});
});
