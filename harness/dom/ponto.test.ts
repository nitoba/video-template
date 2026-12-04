import {describe, expect, it} from 'vitest';
import {descreverAlvo, descreverElemento, lerFonte, resolverPonto, textoDoPonto, type PontoDaPagina} from './ponto';

const ponto = (cadeia: PontoDaPagina['cadeia'], extra: Partial<PontoDaPagina> = {}): PontoDaPagina => ({tag: 'div', desenho: null, vazio: false, cadeia, ...extra});

describe('lerFonte', () => {
	it('lê arquivo:linha:coluna e o nome do componente', () => {
		expect(lerFonte('src/videos/x/Video.tsx:142:7', 'CardValidacao')).toEqual({arquivo: 'src/videos/x/Video.tsx', linha: 142, coluna: 7, componente: 'CardValidacao'});
	});
	it('sem nome, o componente é ?; texto que não é data-src vira null', () => {
		expect(lerFonte('a.tsx:1:2', null)?.componente).toBe('?');
		expect(lerFonte('sem linha', 'X')).toBeNull();
	});
});

describe('resolverPonto: qual JSX o agente deve editar', () => {
	const cadeia = [
		{src: 'src/kit/Card.tsx:12:5', componente: 'div'},
		{src: 'src/videos/x/Video.tsx:142:7', componente: 'CardValidacao'},
		{src: 'src/videos/x/Video.tsx:90:3', componente: 'Pagina'},
	];

	it('o mais fundo dentro de src/videos/<slug>/ vence o kit; o mais fundo de todos continua na resposta', () => {
		const r = resolverPonto(ponto(cadeia), 'x', {x: 10, y: 20});
		expect(r.elemento).toEqual({arquivo: 'src/videos/x/Video.tsx', linha: 142, coluna: 7, componente: 'CardValidacao'});
		expect(r.maisFundo).toMatchObject({arquivo: 'src/kit/Card.tsx', linha: 12});
		expect(r.cadeia).toHaveLength(3);
		expect(r.pixel).toEqual({x: 10, y: 20});
	});

	it('de outro vídeo não conta como o do vídeo: sem nada em src/videos/<slug>/, vale o mais fundo', () => {
		expect(resolverPonto(ponto(cadeia), 'outro').elemento).toMatchObject({arquivo: 'src/kit/Card.tsx'});
	});

	it('um ponto sem nenhum JSX do projeto não tem elemento', () => {
		const r = resolverPonto(ponto([], {tag: 'body', vazio: true}), 'x');
		expect(r.elemento).toBeNull();
		expect(textoDoPonto(r, 12)).toMatch(/não há nada desenhado/);
	});
});

describe('as frases que o agente lê', () => {
	it('"Video.tsx:142, `<CardValidacao>`, quadro 126" (o elemento, o quadro e o marco)', () => {
		const elemento = {arquivo: 'src/videos/x/Video.tsx', linha: 142, coluna: 7, componente: 'CardValidacao'};
		expect(descreverElemento(elemento)).toBe('Video.tsx:142, `<CardValidacao>`');
		expect(descreverAlvo({quadro: 126, x: 0.4, y: 0.4, marco: 'painel', elemento})).toBe('Video.tsx:142, `<CardValidacao>`, quadro 126, marco painel');
		expect(descreverAlvo({quadro: 126, x: 0.4, y: 0.4, marco: ''})).toBe('quadro 126');
	});

	it('o texto da ferramenta traz arquivo:linha:coluna, o mais fundo e a cadeia (no máximo 6 níveis)', () => {
		const muitos = Array.from({length: 9}, (_, i) => ({src: `src/videos/x/V.tsx:${i + 1}:1`, componente: `N${i}`}));
		const t = textoDoPonto(resolverPonto(ponto(muitos), 'x', {x: 960, y: 540}), 126);
		expect(t).toContain('No quadro 126, o ponto (960, 540) é V.tsx:1, `<N0>` em src/videos/x/V.tsx:1:1.');
		expect(t).toMatch(/> \.\.\.$/);
		expect(t.match(/ > /g)).toHaveLength(6); // cinco entre os seis níveis e mais um das reticências
	});

	it('canvas: diz que o conteúdo não é DOM e aponta o componente que o segura', () => {
		const r = resolverPonto(ponto([{src: 'src/kit/skia.tsx:22:2', componente: 'SkiaCanvas'}, {src: 'src/videos/x/Video.tsx:95:4', componente: 'Liquido'}], {tag: 'canvas', desenho: 'canvas'}), 'x');
		const t = textoDoPonto(r, 120);
		expect(t).toContain('Video.tsx:95, `<Liquido>`');
		expect(t).toContain('cai num <canvas>');
		expect(t).toContain('O JSX mais fundo é skia.tsx:22');
	});
});
