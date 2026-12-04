// Anota o JSX do projeto para o `elemento_no_ponto`: em cada elemento, `data-src="arquivo:linha:coluna"` (1-based, caminho
// relativo à raiz do repositório) e, quando a tag é um componente, `data-jsx="NomeDoComponente"`. Só serve para achar, no DOM de um quadro, qual JSX desenhou um ponto.
//
// É um loader do webpack (o Remotion daqui usa webpack + esbuild-loader, não Babel). Ele roda antes do esbuild e só insere texto
// no fim da lista de atributos de cada elemento: a linha dos elementos não muda, então as mensagens de erro e o Studio
// continuam apontando para onde o humano escreveu. O TypeScript já está no projeto e entende TSX, por isso não há dependência nova.
//
// Fica desligado no render: o `remotion.config.ts` só o liga com o Studio (modo `development`) ou com
// `REMOTION_ANOTAR_JSX=1`, que o `elemento_no_ponto` usa ao gerar o pacote dele.
import {isAbsolute, relative} from 'node:path';
import ts from 'typescript';

/** O elemento que abre um canvas (Canvas, SkiaCanvas, ThreeCanvas...): o que está dentro dele não vira DOM. */
const ABRE_CANVAS = /(^|\.)\w*Canvas$/;

/** Pacotes de cena do three: um arquivo que importa daqui só tem elementos do three (`<mesh>`), que não são DOM. */
const CENA_DO_THREE = /^(three|three\/.*|@react-three\/.*)$/;

const nomeDaTag = (no) => no.tagName.getText();

function importaCenaDoThree(sf) {
	return sf.statements.some((s) => ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier) && CENA_DO_THREE.test(s.moduleSpecifier.text));
}

/**
 * Devolve o código com `data-src` em cada elemento JSX, ou o mesmo texto se não houver nenhum para anotar.
 * `arquivo` é o caminho do arquivo (absoluto ou relativo à `raiz`); o valor gravado é relativo à `raiz`.
 * Elementos dentro de um `*Canvas` ficam de fora (o reconciliador do three e o do Skia não aceitam atributo desconhecido).
 */
export function anotarJsx(codigo, arquivo, raiz = process.cwd()) {
	const jsx = /\.jsx$/.test(arquivo) ? ts.ScriptKind.JSX : ts.ScriptKind.TSX;
	const sf = ts.createSourceFile(arquivo, codigo, ts.ScriptTarget.Latest, true, jsx);
	if (importaCenaDoThree(sf)) return codigo;
	const rel = (isAbsolute(arquivo) ? relative(raiz, arquivo) : arquivo).replaceAll('\\', '/');

	/** @type {{em: number; texto: string}[]} */
	const insercoes = [];
	const visitar = (no, dentroDeCanvas) => {
		let filho = dentroDeCanvas;
		if (ts.isJsxElement(no)) {
			if (!dentroDeCanvas) marcar(no.openingElement);
			if (ABRE_CANVAS.test(nomeDaTag(no.openingElement))) filho = true;
		} else if (ts.isJsxSelfClosingElement(no) && !dentroDeCanvas) marcar(no);
		ts.forEachChild(no, (c) => visitar(c, filho));
	};
	const marcar = (abertura) => {
		const {line, character} = sf.getLineAndCharacterOfPosition(abertura.getStart(sf));
		// No fim dos atributos: um `{...props}` antes não leva o `data-src` de quem usa o componente por cima do deste elemento.
		// O nome do componente vai junto (`data-jsx`): o fiber só sabe o nome da função, que numa biblioteca é interno
		// (`RegularSequenceRefForwardingFunction` por `<Sequence>`). Elemento do DOM (`div`) não precisa: a tag já o diz.
		const tag = nomeDaTag(abertura);
		const componente = /^[A-Z]/.test(tag) || tag.includes('.') ? ` data-jsx="${tag}"` : '';
		insercoes.push({em: abertura.attributes.end, texto: ` data-src="${rel}:${line + 1}:${character + 1}"${componente}`});
	};
	visitar(sf, false);
	if (!insercoes.length) return codigo;

	let saida = codigo;
	for (const {em, texto} of insercoes.sort((a, b) => b.em - a.em)) saida = saida.slice(0, em) + texto + saida.slice(em);
	return saida;
}

/** O loader do webpack. As opções: `raiz` (o repositório). */
export default function loaderAnotarJsx(codigo) {
	const {raiz} = this.getOptions?.() ?? {};
	return anotarJsx(codigo, this.resourcePath, raiz ?? this.rootContext);
}

/**
 * A regra do webpack que põe o loader antes do esbuild, só nos `.tsx`/`.jsx` do `src/` do projeto.
 * `caminhoDoLoader` é o caminho deste arquivo.
 */
export function regraDeAnotacao(raiz, caminhoDoLoader) {
	return {
		test: /\.[jt]sx$/,
		enforce: 'pre',
		include: [`${raiz}/src`],
		use: [{loader: caminhoDoLoader, options: {raiz}}],
	};
}
