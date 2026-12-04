import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {textoDoComentario, type Estado} from './estado';
import {defDaFase, fasesDa, NOMES_FERRAMENTA, type NomeFerramenta} from './fases';
import {descreverPortao, rotuloDaFase} from './andamento';
import {comoAvancar} from './regras';

export const CAMINHO_DO_GUIA = 'docs/guia-de-producao.md';

/**
 * O texto de uma seção `##` do guia (com as `###` dentro dela, até o próximo `##`), pelo título exato. `null` quando não
 * existe. Linhas de dentro de um bloco de código não contam como título.
 */
export function secaoDoGuia(guia: string, titulo: string): string | null {
	const linhas = guia.split('\n');
	let dentroDeCodigo = false;
	let inicio = -1;
	let fim = linhas.length;
	for (let i = 0; i < linhas.length; i++) {
		const linha = linhas[i]!;
		if (linha.startsWith('```')) dentroDeCodigo = !dentroDeCodigo;
		if (dentroDeCodigo || !linha.startsWith('## ')) continue;
		if (inicio >= 0) {
			fim = i;
			break;
		}
		if (linha.slice(3).trim() === titulo) inicio = i;
	}
	return inicio < 0 ? null : linhas.slice(inicio, fim).join('\n').trimEnd();
}

const CICLO_DO_AGENTE =
	'Ciclo de cada rodada: escrever a cena, `bun run tipos`, `folha` dos marcos, olhar a folha, corrigir, `render`, `conferir`. Só termine quando todo achado da conferência tiver resposta (`achado_responder`). Na fase `completo`, antes de pedir a aprovação, chame `revisao_pedir`: quem construiu o vídeo não o julga, e `portao_pedir("completo")` só vale depois dessa revisão.';

export type OpcoesDoContexto = {
	raiz: string;
	/** As ferramentas que existem de fato, para listar as da fase. Sem isso, todas as de `NOMES_FERRAMENTA`. */
	ferramentas?: readonly NomeFerramenta[];
};

/** O que o agente precisa saber ao começar um turno nesta fase: portão, pendências, ferramentas e as seções do guia. */
export function contextoDaFase(e: Estado, {raiz, ferramentas = NOMES_FERRAMENTA}: OpcoesDoContexto): string {
	const def = defDaFase(e.fase);
	const portao = e.portoes[e.fase];
	const doGuia = readFileSync(join(raiz, CAMINHO_DO_GUIA), 'utf8');

	const partes = [
		`# Vídeo ${e.slug}: fase "${e.fase}" (${rotuloDaFase(e.fase)})`,
		`Portão da fase: ${def.portao ? (portao ? descreverPortao(e.fase, portao) : 'ainda não pedido') : 'a fase não tem portão; conclui-se sozinha'}.`,
		`Como avançar: ${comoAvancar(e.fase)}`,
		`Ferramentas desta fase: ${ferramentas.filter((f) => fasesDa(f).includes(e.fase)).join(', ') || '(nenhuma)'}.`,
	];
	if (fasesDa('render').includes(e.fase)) partes.push(CICLO_DO_AGENTE);
	if (e.comentarios.length) {
		partes.push(['Comentários abertos:', ...e.comentarios.map((c) => `- #${c.seq} em ${c.item}${c.alvo ? ` (quadro ${c.alvo.quadro}, ${c.alvo.marco})` : ''}: ${textoDoComentario(c)}`)].join('\n'));
	}
	for (const titulo of def.guia) {
		partes.push(secaoDoGuia(doGuia, titulo) ?? `(a seção "${titulo}" não está em ${CAMINHO_DO_GUIA}; avise quem mantém o guia)`);
	}
	return partes.join('\n\n');
}
