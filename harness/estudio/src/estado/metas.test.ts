import {describe, expect, it} from 'vitest';
import {montarCenario} from '../dados/telas';
import {mesmaCondicao, opcaoPadraoDeMeta, opcoesDeMeta, TIPOS_DE_META} from './metas';
import type {Estado} from './tipos-do-core';

/** O estado do vídeo do cenário padrão (a prova espera você), para variar em cima dele. */
async function estadoComParada(): Promise<Estado> {
	const {store, slug} = await montarCenario('padrao');
	return store.ler().abertos[slug]!.estado!;
}
const semParada = (e: Estado): Estado => ({...e, portoes: {}});
const porId = (o: ReturnType<typeof opcoesDeMeta>) => Object.fromEntries(o.map((x) => [x.id, x]));

describe('opções da meta', () => {
	it('cobrem exatamente as condições que o core conhece, na ordem do menu', async () => {
		const e = semParada(await estadoComParada());
		const opcoes = opcoesDeMeta({estado: {...e, comentarios: [{seq: 1, item: 'prova-31', texto: 'x', entregue: false}]}, temSessao: true});
		const tipos = opcoes.flatMap((o) => (o.condicao ? [o.condicao.tipo] : []));
		expect(tipos).toEqual([...TIPOS_DE_META]);
		expect(opcoes.map((o) => o.rotulo)).toEqual(['Até o próximo portão', 'Até a conferência ficar limpa', 'Até resolver os comentários de prova-31']);
	});

	it('com uma parada esperando, "até o próximo portão" já vale e é recusada com o motivo; as outras seguem possíveis', async () => {
		const o = porId(opcoesDeMeta({estado: await estadoComParada(), temSessao: true}));
		expect(o.proximo_portao).toMatchObject({indisponivel: 'Já há uma parada esperando você: decida nela.'});
		expect(o.proximo_portao!.condicao).toBeUndefined();
		expect(opcaoPadraoDeMeta({estado: await estadoComParada(), temSessao: true}).indisponivel).toMatch(/parada esperando/);
	});

	it('sem parada e sem conferência feita, a meta de portão e a de conferência são possíveis e levam a condição do core', async () => {
		const e = semParada(await estadoComParada());
		const o = porId(opcoesDeMeta({estado: {...e, renders: {}}, temSessao: true}));
		expect(o.proximo_portao).toMatchObject({condicao: {tipo: 'proximo_portao'}});
		expect(o.conferencia_limpa).toMatchObject({condicao: {tipo: 'conferencia_limpa'}});
	});

	it('os comentários abertos viram uma opção por item, contados; sem nenhum, a opção existe e diz por que não dá', async () => {
		const e = semParada(await estadoComParada());
		const c = (seq: number, item: string) => ({seq, item, texto: 't', entregue: false});
		const com = opcoesDeMeta({estado: {...e, comentarios: [c(1, 'a'), c(2, 'a'), c(3, 'b')]}, temSessao: true}).filter((o) => o.id.startsWith('comentarios_resolvidos'));
		expect(com.map((o) => [o.id, o.condicao, o.detalhe])).toEqual([
			['comentarios_resolvidos:a', {tipo: 'comentarios_resolvidos', item: 'a'}, '2 comentários abertos'],
			['comentarios_resolvidos:b', {tipo: 'comentarios_resolvidos', item: 'b'}, '1 comentário aberto'],
		]);
		const sem = opcoesDeMeta({estado: {...e, comentarios: []}, temSessao: true}).find((o) => o.id === 'comentarios_resolvidos');
		expect(sem).toMatchObject({indisponivel: 'Não há comentário aberto.'});
	});

	it('sem sessão do pi ou sem o vídeo aberto, nenhuma opção vale e todas dizem o porquê', async () => {
		const e = semParada(await estadoComParada());
		for (const [contexto, motivo] of [
			[{estado: e, temSessao: false}, /Comece a conversa/],
			[{estado: undefined, temSessao: true}, /ainda não abriu/],
		] as const) {
			const opcoes = opcoesDeMeta(contexto);
			expect(opcoes.every((o) => o.indisponivel && motivo.test(o.indisponivel) && o.condicao === undefined)).toBe(true);
		}
	});

	it('mesmaCondicao compara o tipo e, nos comentários, o item', () => {
		expect(mesmaCondicao({tipo: 'proximo_portao'}, {tipo: 'proximo_portao'})).toBe(true);
		expect(mesmaCondicao({tipo: 'proximo_portao'}, {tipo: 'conferencia_limpa'})).toBe(false);
		expect(mesmaCondicao({tipo: 'comentarios_resolvidos', item: 'a'}, {tipo: 'comentarios_resolvidos', item: 'a'})).toBe(true);
		expect(mesmaCondicao({tipo: 'comentarios_resolvidos', item: 'a'}, {tipo: 'comentarios_resolvidos', item: 'b'})).toBe(false);
	});
});
