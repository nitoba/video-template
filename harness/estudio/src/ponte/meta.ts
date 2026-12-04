/**
 * Metas (docs/harness/desenho.md, fluxo "Meta"): ao fim de cada turno, se a condição ainda não vale e não há portão
 * esperando, a ponte manda `SEGUE_DA_META` (que avisa que é automática). Uma meta nunca atravessa portão.
 */
import {alcanceDaFase, pedidosPendentes, type CondicaoMeta, type Estado} from '../../../core';

/** A condição vale no estado de agora? */
export function condicaoVale(estado: Estado, condicao: CondicaoMeta): boolean {
	switch (condicao.tipo) {
		case 'proximo_portao':
			// O portão que esta meta espera é o que o agente pede e deixa pendente; o vídeo inteiro entregue também a encerra.
			return pedidosPendentes(estado).length > 0 || (estado.fase === 'completo' && estado.portoes.completo?.situacao === 'aprovado');
		case 'conferencia_limpa': {
			const conferencia = estado.renders[alcanceDaFase(estado)]?.conferencia;
			return conferencia !== undefined && conferencia.pendentes.length === 0;
		}
		case 'comentarios_resolvidos':
			return !estado.comentarios.some((c) => c.item === condicao.item);
	}
}

export type Meta = {condicao: CondicaoMeta; /** O seq do histórico quando mandamos o último "segue". */ seqDoUltimoSegue?: number; semProgresso: number};

export type Decisao = {acao: 'segue'} | {acao: 'espera_portao'} | {acao: 'cumprida'} | {acao: 'desistiu'; motivo: string};

/** Quantas voltas seguidas sem nenhum evento novo no histórico a meta aguenta antes de desistir (o agente não está avançando). */
export const VOLTAS_SEM_PROGRESSO = 2;

/** O que fazer com a meta no fim de um turno. Atualiza `meta` (contagem de voltas sem progresso). */
export function decidirMeta(estado: Estado, meta: Meta): Decisao {
	if (condicaoVale(estado, meta.condicao)) return {acao: 'cumprida'};
	if (pedidosPendentes(estado).length > 0) return {acao: 'espera_portao'};
	if (meta.seqDoUltimoSegue !== undefined && estado.seq === meta.seqDoUltimoSegue) meta.semProgresso += 1;
	else meta.semProgresso = 0;
	if (meta.semProgresso >= VOLTAS_SEM_PROGRESSO) {
		return {acao: 'desistiu', motivo: `A meta parou: o agente deu ${VOLTAS_SEM_PROGRESSO} voltas seguidas sem registrar nada novo no histórico.`};
	}
	meta.seqDoUltimoSegue = estado.seq;
	return {acao: 'segue'};
}
