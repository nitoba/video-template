// O seletor de pastas do sistema (no Linux, o portal do desktop: o mesmo diálogo do GNOME ou do KDE). O GPUIX o expõe como
// `promptForPaths` no renderizador nativo; no modo terminal das capturas ele não existe, e então o campo fica só com a digitação.
import {useGpuix} from '@gpuix/react';
import type {PathPromptOptions} from '@gpuix/react';

type ComSeletor = {promptForPaths?: (opcoes?: PathPromptOptions | null) => Promise<string[] | null>};

/** Abre o seletor só de pastas e devolve a escolhida, ou `undefined` se a pessoa cancelou ou não há seletor. */
export async function escolherPasta(renderizador: ComSeletor | null | undefined, rotulo = 'Usar esta pasta'): Promise<string | undefined> {
	if (!renderizador?.promptForPaths) return undefined;
	const caminhos = await renderizador.promptForPaths({directories: true, files: false, multiple: false, prompt: rotulo});
	return caminhos?.[0];
}

/** A função que abre o seletor, ou `undefined` quando esta janela não tem seletor (o botão "Escolher…" nem aparece). */
export function useEscolherPasta(): ((rotulo?: string) => Promise<string | undefined>) | undefined {
	const {renderer} = useGpuix();
	const r = renderer as ComSeletor | null;
	return r?.promptForPaths ? (rotulo) => escolherPasta(r, rotulo) : undefined;
}
