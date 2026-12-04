import {describe, expect, it} from 'vitest';
import {aplicarItem, menuDoTexto} from './composer';
import {iconeDoArquivo, itensDeArquivos, MAXIMO_NO_MENU_DE_ARQUIVOS} from './arquivos-do-menu';

const CAMINHOS = [
	'src/videos/v/tratamento.md',
	'src/videos/v/timeline.json',
	'src/videos/v/Validacao.tsx',
	'public/v/telas/lista.png',
	'public/v/telas/dossie-copia.png',
];
const itens = itensDeArquivos(CAMINHOS);

describe('menu "@" do composer', () => {
	it('cada arquivo vira um item: o nome aparece, a pasta apoia e o caminho inteiro é o que entra no texto', () => {
		expect(itens[0]).toEqual({id: 'src/videos/v/tratamento.md', icone: 'file-text', rotulo: 'src/videos/v/tratamento.md', exibir: 'tratamento.md', detalhe: 'src/videos/v'});
		expect(itens[3]).toMatchObject({icone: 'image', exibir: 'lista.png', detalhe: 'public/v/telas'});
		expect(iconeDoArquivo('src/videos/v/coisa.xyz')).toBe('file');
	});

	it('digitar "@" abre o menu com os arquivos do vídeo; sem "@" ele não abre', () => {
		expect(menuDoTexto('Olha o @', undefined, itens)).toMatchObject({tipo: 'arquivos', titulo: 'Arquivos do vídeo'});
		expect(menuDoTexto('Olha o @', undefined, itens)!.itens).toHaveLength(5);
		expect(menuDoTexto('Olha o tratamento', undefined, itens)).toBeNull();
		expect(menuDoTexto('a@b.com', undefined, itens)).toBeNull();
	});

	it('o que se digita filtra pelo caminho (pasta inclusive), sem acento, e o nome que começa igual vem primeiro', () => {
		const t = menuDoTexto('Olha o @t', undefined, itens)!;
		expect(t.itens.map((i) => i.exibir).slice(0, 2)).toEqual(['tratamento.md', 'timeline.json']);
		expect(menuDoTexto('@telas', undefined, itens)!.itens.map((i) => i.exibir)).toEqual(['lista.png', 'dossie-copia.png']);
		expect(menuDoTexto('@nada-disso', undefined, itens)).toBeNull();
	});

	it('o menu mostra no máximo oito arquivos', () => {
		const muitos = itensDeArquivos(Array.from({length: 30}, (_, i) => `public/v/q${i}.png`));
		expect(menuDoTexto('@', undefined, muitos)!.itens).toHaveLength(MAXIMO_NO_MENU_DE_ARQUIVOS);
	});

	it('escolher um arquivo troca o "@" e o que se digitou pelo caminho relativo, em texto simples, e deixa um espaço', () => {
		const texto = 'Olha o @tra';
		const menu = menuDoTexto(texto, undefined, itens)!;
		expect(aplicarItem(texto, menu, menu.itens[0]!)).toBe('Olha o src/videos/v/tratamento.md ');
		const so = menuDoTexto('@', undefined, itens)!;
		expect(aplicarItem('@', so, so.itens[3]!)).toBe('public/v/telas/lista.png ');
	});

	it('o menu "/" segue igual: o comando entra como está', () => {
		const comandos = [{id: 'aprovar', icone: 'check', rotulo: '/aprovar', detalhe: 'x'}];
		const menu = menuDoTexto('/apr', comandos, itens)!;
		expect(aplicarItem('/apr', menu, menu.itens[0]!)).toBe('/aprovar ');
	});
});
