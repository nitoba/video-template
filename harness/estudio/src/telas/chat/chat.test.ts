import {describe, expect, it} from 'vitest';
import {iconeDaFerramenta, partesDoTexto, resumoDosArgs} from './texto-do-pi';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {dirname} from 'node:path';

describe('texto do pi', () => {
	it('separa texto e blocos de código, mesmo com o bloco ainda aberto', () => {
		expect(partesDoTexto('Rodei assim:\n```sh\nbun run render\n```\nPronto.')).toEqual([
			{tipo: 'texto', texto: 'Rodei assim:'},
			{tipo: 'codigo', linguagem: 'sh', codigo: 'bun run render'},
			{tipo: 'texto', texto: 'Pronto.'},
		]);
		expect(partesDoTexto('Veja:\n```ts\nconst a = 1')).toEqual([
			{tipo: 'texto', texto: 'Veja:'},
			{tipo: 'codigo', linguagem: 'ts', codigo: 'const a = 1'},
		]);
		expect(partesDoTexto('só texto')).toEqual([{tipo: 'texto', texto: 'só texto'}]);
	});

	it('resume os argumentos numa linha', () => {
		expect(resumoDosArgs({alcance: 'prova'})).toBe('alcance: prova');
		expect(resumoDosArgs({path: 'src/videos/x/Video.tsx'})).toBe('src/videos/x/Video.tsx');
		expect(resumoDosArgs({marcos: ['painel', 'fecho'], n: 2})).toBe('marcos: painel, fecho · n: 2');
		expect(resumoDosArgs({})).toBe('');
		expect(resumoDosArgs({comando: 'x'.repeat(200)}).length).toBe(90);
	});

	it('todo ícone de ferramenta existe no Lucide', () => {
		const dir = join(dirname(createRequire(import.meta.url).resolve('lucide-static/package.json')), 'icons');
		for (const nome of ['render', 'conferir', 'bash', 'folha', 'write', 'edit', 'read', 'tela_capturar', 'narracao_estimar', 'achado_responder', 'item_publicar', 'portao_pedir', 'video_estado', 'revisao_pedir', 'desconhecida']) {
			expect(existsSync(join(dir, `${iconeDaFerramenta(nome)}.svg`)), nome).toBe(true);
		}
	});
});
