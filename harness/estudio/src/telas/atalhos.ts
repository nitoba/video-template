// Os atalhos de janela: o GPUIX entrega o `onKeyDown` da janela na partida (`iniciar`), então a raiz passa `emitirTecla` e o
// shell das telas se inscreve aqui. O GPUIX não entrega Shift nas teclas, então todo atalho é Ctrl (ou Cmd) + uma tecla.
import type {EventPayload} from '@gpuix/react';

type Ouvinte = (e: EventPayload) => void;
const ouvintes = new Set<Ouvinte>();

export const emitirTecla: Ouvinte = (e) => {
	for (const o of [...ouvintes]) o(e);
};

export function aoTeclar(o: Ouvinte): () => void {
	ouvintes.add(o);
	return () => void ouvintes.delete(o);
}

/** `Ctrl K` (ou Cmd K no macOS). */
export const ehCtrl = (e: EventPayload, tecla: string): boolean => (e.key ?? '').toLowerCase() === tecla && Boolean(e.modifiers?.ctrl || e.modifiers?.cmd);

export type ComandoDeTecla = 'paleta' | 'novo' | 'painel' | 'lateral' | 'aprovar' | 'revisar' | 'modelo' | 'configuracoes' | 'aba-video' | 'aba-produto' | 'parar';

/** A tabela única: a tecla, o rótulo que a paleta e as dicas mostram, e o comando. */
export const ATALHOS: readonly {tecla: string; rotulo: string; comando: ComandoDeTecla}[] = [
	{tecla: 'k', rotulo: 'Ctrl K', comando: 'paleta'},
	{tecla: 'n', rotulo: 'Ctrl N', comando: 'novo'},
	{tecla: '\\', rotulo: 'Ctrl \\', comando: 'painel'},
	{tecla: 'b', rotulo: 'Ctrl B', comando: 'lateral'},
	{tecla: 'enter', rotulo: 'Ctrl Enter', comando: 'aprovar'},
	{tecla: 'r', rotulo: 'Ctrl R', comando: 'revisar'},
	{tecla: 'm', rotulo: 'Ctrl M', comando: 'modelo'},
	{tecla: ',', rotulo: 'Ctrl ,', comando: 'configuracoes'},
	{tecla: '1', rotulo: 'Ctrl 1', comando: 'aba-video'},
	{tecla: '2', rotulo: 'Ctrl 2', comando: 'aba-produto'},
	{tecla: '.', rotulo: 'Ctrl .', comando: 'parar'},
];

export const atalhoDe = (comando: ComandoDeTecla): string => ATALHOS.find((a) => a.comando === comando)!.rotulo;

/** O comando que a tecla pede, se for um atalho (Ctrl ou Cmd mais a tecla). */
export function comandoDaTecla(e: EventPayload): ComandoDeTecla | undefined {
	return ATALHOS.find((a) => ehCtrl(e, a.tecla))?.comando;
}
