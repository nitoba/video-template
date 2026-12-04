export function anotarJsx(codigo: string, arquivo: string, raiz?: string): string;
export default function loaderAnotarJsx(this: {resourcePath: string; rootContext: string; getOptions?: () => {raiz?: string}}, codigo: string): string;
export function regraDeAnotacao(
	raiz: string,
	caminhoDoLoader: string,
): {test: RegExp; enforce: 'pre'; include: string[]; use: {loader: string; options: {raiz: string}}[]};
