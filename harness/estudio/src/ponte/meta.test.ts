import {describe, expect, it} from 'vitest';
import {reduzir} from '../../../core';
import {agente, ATE_A_PROVA, ATE_O_TRATAMENTO, montar, TRATAMENTO, type Passo} from '../../../core/fixtures';
import {condicaoVale, decidirMeta, VOLTAS_SEM_PROGRESSO, type Meta} from './meta';

const estado = (passos: Passo[]) => reduzir(montar(passos), 'x');
const PEDIU_O_TRATAMENTO: Passo[] = [...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato: TRATAMENTO, por: agente}];

describe('condicaoVale', () => {
	it('proximo_portao vale quando há um portão esperando', () => {
		expect(condicaoVale(estado(ATE_O_TRATAMENTO), {tipo: 'proximo_portao'})).toBe(false);
		expect(condicaoVale(estado(PEDIU_O_TRATAMENTO), {tipo: 'proximo_portao'})).toBe(true);
	});

	it('conferencia_limpa vale quando o render vigente foi conferido e todos os achados foram respondidos', () => {
		const sem = estado(ATE_A_PROVA);
		expect(condicaoVale(sem, {tipo: 'conferencia_limpa'})).toBe(false);
		const render: Passo[] = [...ATE_A_PROVA, {tipo: 'render_feito', alcance: 'prova', artefato: {caminho: 'out/x.mp4', hash: 'b'}, por: agente}];
		expect(condicaoVale(estado(render), {tipo: 'conferencia_limpa'})).toBe(false);
		const achado = {id: 'a1', origem: 'conferir' as const, tipo: 'texto', em: 1, texto: 'corta'};
		const conferido: Passo[] = [...render, {tipo: 'conferencia_feita', render: 10, achados: [achado], por: agente}];
		expect(condicaoVale(estado(conferido), {tipo: 'conferencia_limpa'})).toBe(false);
		const respondido: Passo[] = [...conferido, {tipo: 'achado_respondido', conferencia: 11, achado: 'a1', resposta: 'ok', por: agente}];
		expect(condicaoVale(estado(respondido), {tipo: 'conferencia_limpa'})).toBe(true);
	});

	it('comentarios_resolvidos vale quando o item não tem comentário aberto', () => {
		const base: Passo[] = [...ATE_O_TRATAMENTO, {tipo: 'item_publicado', item: 'tela-1', tipoItem: 'tela', titulo: 't', artefatos: [], sessao: 's1', por: agente}];
		const comentado: Passo[] = [...base, {tipo: 'comentario', item: 'tela-1', texto: 'troca a cor'}];
		expect(condicaoVale(estado(base), {tipo: 'comentarios_resolvidos', item: 'tela-1'})).toBe(true);
		expect(condicaoVale(estado(comentado), {tipo: 'comentarios_resolvidos', item: 'tela-1'})).toBe(false);
		expect(condicaoVale(estado(comentado), {tipo: 'comentarios_resolvidos', item: 'outro'})).toBe(true);
	});
});

describe('decidirMeta', () => {
	const meta = (): Meta => ({condicao: {tipo: 'proximo_portao'}, semProgresso: 0});

	it('cumprida quando a condição vale', () => {
		expect(decidirMeta(estado(PEDIU_O_TRATAMENTO), meta())).toEqual({acao: 'cumprida'});
	});

	it('uma meta nunca atravessa um portão: com portão esperando, ela espera mesmo que a condição seja outra', () => {
		const m: Meta = {condicao: {tipo: 'conferencia_limpa'}, semProgresso: 0};
		expect(decidirMeta(estado(PEDIU_O_TRATAMENTO), m)).toEqual({acao: 'espera_portao'});
	});

	it('segue enquanto o histórico anda, e desiste depois de voltas sem nenhum evento novo', () => {
		const m = meta();
		const parado = estado(ATE_O_TRATAMENTO);
		expect(decidirMeta(parado, m)).toEqual({acao: 'segue'});
		expect(decidirMeta(estado([...ATE_O_TRATAMENTO, {tipo: 'decisao', texto: 'a'}]), m)).toEqual({acao: 'segue'});
		expect(m.semProgresso).toBe(0);
		const mesmo = estado([...ATE_O_TRATAMENTO, {tipo: 'decisao', texto: 'a'}]);
		let ultima = decidirMeta(mesmo, m);
		for (let i = 1; i < VOLTAS_SEM_PROGRESSO; i++) ultima = decidirMeta(mesmo, m);
		expect(ultima.acao).toBe('desistiu');
	});
});
