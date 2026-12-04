// Os comandos de "/" do composer. Cada um é uma ação do Estúdio sobre a ponte, nunca texto para o pi: o pi-acp não fecha o turno
// de um comando de extensão (docs/harness/desenho.md, registro de decisões), então `/revisar` mandado como mensagem deixava a
// sessão ocupada para sempre. O que não está neste registro é conversa e segue como mensagem, como sempre.
import type {Fase, Modelo} from './tipos-do-core';
import type {Comandos} from './comandos';
import type {OpcaoDeMeta} from './metas';
import {podePedirRevisao} from '../componentes/moldura/logica';

/** O que o composer precisa saber do vídeo aberto para decidir o que cada comando faz. */
export interface ContextoDoComando {
	slug: string;
	fase: Fase | undefined;
	/** O pedido da parada mais antiga que espera você, se houver. */
	pedidoPendente: number | undefined;
	/** A meta que o `/meta` define: a opção padrão do menu "Meta" (até o próximo portão), com o motivo quando não dá. */
	meta: OpcaoDeMeta;
	comandos: Pick<Comandos, 'aprovar' | 'pedirRevisao' | 'definirMeta'>;
	/** Mostra o andamento do vídeo (o painel aberto no feed); a ponte não tem uma ação só para isso. */
	mostrarEstado(): void;
}

export interface ComandoDoComposer {
	id: 'revisar' | 'aprovar' | 'estado' | 'meta';
	icone: string;
	/** O que entra no texto: "/aprovar". */
	rotulo: string;
	detalhe: string;
	/** O comando só vale quando o vídeo está onde ele faz sentido; fora disso o menu não o oferece e digitá-lo mostra o `motivo`. */
	vale(c: ContextoDoComando): boolean;
	/** Por que não vale agora, em uma frase para a pessoa ("Não há parada esperando você."). */
	motivo(c: ContextoDoComando): string;
	/** A ação na ponte. */
	rodar(c: ContextoDoComando): void;
	/**
	 * Só nos comandos que aceitam um argumento depois do nome (o `/revisar provedor/id` do pi). Devolve a ação, ou o motivo de recusar
	 * o argumento. Sem isto, o comando não leva argumento e um texto depois do nome é recusado (nunca vai ao pi como conversa).
	 */
	comArgumento?(c: ContextoDoComando, argumento: string): {rodar(): void} | {motivo: string};
}

/** `provedor/id`, como o pi escreve um modelo ("anthropic/claude-opus-5-5"). */
function modeloDoArgumento(argumento: string): Modelo | undefined {
	const m = /^([\w.-]+)\/(\S+)$/.exec(argumento);
	return m ? {provedor: m[1]!, id: m[2]!} : undefined;
}

export const COMANDOS_DO_COMPOSER: readonly ComandoDoComposer[] = [
	{
		id: 'aprovar',
		icone: 'check',
		rotulo: '/aprovar',
		detalhe: 'aprova a parada pendente',
		vale: (c) => c.pedidoPendente !== undefined,
		motivo: () => 'Não há parada esperando você.',
		rodar: (c) => c.comandos.aprovar(c.slug, c.pedidoPendente!),
	},
	{
		id: 'revisar',
		icone: 'scan-eye',
		rotulo: '/revisar',
		detalhe: 'pede a revisão de contexto limpo',
		vale: (c) => podePedirRevisao({fase: c.fase, legado: false}),
		motivo: () => 'A revisão só existe nas fases prova e completo.',
		rodar: (c) => c.comandos.pedirRevisao(c.slug),
		comArgumento(c, argumento) {
			const modelo = modeloDoArgumento(argumento);
			if (!modelo) return {motivo: `/revisar aceita só o modelo do revisor, como provedor/id (anthropic/claude-opus-5-5); "${argumento}" não é um.`};
			return {rodar: () => c.comandos.pedirRevisao(c.slug, modelo)};
		},
	},
	{
		id: 'estado',
		icone: 'list-checks',
		rotulo: '/estado',
		detalhe: 'mostra o andamento do vídeo',
		vale: () => true,
		motivo: () => '',
		rodar: (c) => c.mostrarEstado(),
	},
	{
		id: 'meta',
		icone: 'target',
		rotulo: '/meta',
		detalhe: 'o pi segue sozinho até o próximo portão',
		vale: (c) => c.meta.condicao !== undefined,
		motivo: (c) => c.meta.indisponivel ?? '',
		rodar: (c) => c.comandos.definirMeta(c.slug, c.meta.condicao!),
	},
];

/** Os itens do menu "/": só os comandos que valem agora. */
export const itensDoMenuDeComandos = (c: ContextoDoComando) => COMANDOS_DO_COMPOSER.filter((x) => x.vale(c)).map(({id, icone, rotulo, detalhe}) => ({id, icone, rotulo, detalhe}));

/** `texto`: não é comando, vai como mensagem. `recusado`: é um comando que não vale agora, e não vai a lugar nenhum; `motivo` diz por quê. */
export type Roteado = {tipo: 'texto'} | {tipo: 'comando'} | {tipo: 'recusado'; motivo: string};

/** Comandos de extensão que o pi tem no terminal e o Estúdio faz por outro caminho: como texto, deixariam o turno aberto para sempre. */
const SO_DO_TERMINAL: Record<string, string> = {
	'/video': 'O /video é do pi no terminal. No Estúdio, troque de vídeo pela lateral e crie um pelo botão "Novo vídeo".',
};

/**
 * Roda o comando que o texto escolhe, se escolher algum. O comando é reconhecido pelo nome (a primeira palavra), com ou sem argumento:
 * um comando do registro nunca segue como texto para o pi. Um argumento que ele não aceita é recusado aqui, com o motivo.
 */
export function rotearTexto(texto: string, c: ContextoDoComando): Roteado {
	const [nome = '', ...resto] = texto.trim().split(/\s+/);
	const rotulo = nome.toLowerCase();
	const argumento = resto.join(' ');
	const doTerminal = SO_DO_TERMINAL[rotulo];
	if (doTerminal) return {tipo: 'recusado', motivo: doTerminal};
	const comando = COMANDOS_DO_COMPOSER.find((x) => x.rotulo === rotulo);
	if (!comando) return {tipo: 'texto'};
	if (!comando.vale(c)) return {tipo: 'recusado', motivo: comando.motivo(c)};
	if (!argumento) {
		comando.rodar(c);
		return {tipo: 'comando'};
	}
	if (!comando.comArgumento) return {tipo: 'recusado', motivo: `${comando.rotulo} não leva argumento: mande só "${comando.rotulo}".`};
	const r = comando.comArgumento(c, argumento);
	if ('motivo' in r) return {tipo: 'recusado', motivo: r.motivo};
	r.rodar();
	return {tipo: 'comando'};
}
