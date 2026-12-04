// As metas que o Estúdio oferece para definir: uma lista tipada das condições que o core conhece (`CondicaoMeta`), cada uma com
// o que a pessoa lê e, quando não vale agora, o motivo. A regra de quando a condição já vale é a da ponte (`condicaoVale`): uma
// meta que já vale seria encerrada no fim do turno sem o pi ter seguido. "Uma meta nunca atravessa um portão" é da ponte (ela
// para de mandar "segue" com um pedido esperando você); aqui só não se oferece o que o portão já cumpre.
import {condicaoVale} from '../ponte/meta';
import {textoDaMeta} from './derivados';
import type {CondicaoMeta, Estado} from './tipos-do-core';

/** Os tipos de condição do core, na ordem em que o menu os mostra. */
export const TIPOS_DE_META = ['proximo_portao', 'conferencia_limpa', 'comentarios_resolvidos'] as const satisfies readonly CondicaoMeta['tipo'][];

/** O que o menu precisa saber do vídeo aberto. */
export interface ContextoDaMeta {
	/** O histórico do vídeo; sem ele (carregando, legado) nada se define. */
	estado: Estado | undefined;
	/** Há uma sessão do pi viva neste vídeo: é nela que a meta vale. */
	temSessao: boolean;
}

export type OpcaoDeMeta = {
	/** Estável: serve de `testId` e de chave. */
	id: string;
	/** "Até o próximo portão". */
	rotulo: string;
	/** O que a condição espera, em palavras de quem não conhece o histórico. */
	detalhe: string;
} & ({condicao: CondicaoMeta; indisponivel?: undefined} | {condicao?: undefined; indisponivel: string});

/** As duas condições são a mesma meta (o mesmo tipo e, nos comentários, o mesmo item)? */
export const mesmaCondicao = (a: CondicaoMeta, b: CondicaoMeta): boolean =>
	a.tipo === b.tipo && (a.tipo !== 'comentarios_resolvidos' || (b.tipo === 'comentarios_resolvidos' && a.item === b.item));

const inicial = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);
const rotuloDe = (c: CondicaoMeta) => inicial(textoDaMeta(c));

const SEM_SESSAO = 'Comece a conversa com o pi: a meta vale na sessão dele.';

/** As opções do menu "Meta", uma por condição (a de comentários, uma por item com comentário aberto). */
export function opcoesDeMeta({estado, temSessao}: ContextoDaMeta): OpcaoDeMeta[] {
	const bloqueio = !estado ? 'O vídeo ainda não abriu.' : !temSessao ? SEM_SESSAO : undefined;
	const opcao = (id: string, condicao: CondicaoMeta, detalhe: string, jaVale: string): OpcaoDeMeta => {
		const rotulo = rotuloDe(condicao);
		const indisponivel = bloqueio ?? (estado && condicaoVale(estado, condicao) ? jaVale : undefined);
		return indisponivel ? {id, rotulo, detalhe: indisponivel, indisponivel} : {id, rotulo, detalhe, condicao};
	};
	const portao = opcao('proximo_portao', {tipo: 'proximo_portao'}, 'o pi segue sozinho e para na próxima aprovação', 'Já há uma parada esperando você: decida nela.');
	const conferencia = opcao('conferencia_limpa', {tipo: 'conferencia_limpa'}, 'o pi segue, confere e corrige até não sobrar achado', 'A conferência já está limpa.');

	const porItem = new Map<string, number>();
	for (const c of estado?.comentarios ?? []) porItem.set(c.item, (porItem.get(c.item) ?? 0) + 1);
	const comentarios: OpcaoDeMeta[] =
		porItem.size === 0
			? [{id: 'comentarios_resolvidos', rotulo: 'Até resolver os comentários', detalhe: bloqueio ?? 'Não há comentário aberto.', indisponivel: bloqueio ?? 'Não há comentário aberto.'}]
			: [...porItem].map(([item, n]) =>
					opcao(`comentarios_resolvidos:${item}`, {tipo: 'comentarios_resolvidos', item}, `${n} ${n === 1 ? 'comentário aberto' : 'comentários abertos'}`, 'Esses comentários já estão resolvidos.'),
				);
	return [portao, conferencia, ...comentarios];
}

/** A opção que o `/meta` escolhe sozinho: até o próximo portão, a meta de todo dia. */
export const opcaoPadraoDeMeta = (c: ContextoDaMeta): OpcaoDeMeta => opcoesDeMeta(c)[0]!;
