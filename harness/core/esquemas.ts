import Type from 'typebox';
import Value from 'typebox/value';

/** Os esquemas são a fonte dos tipos: `Static<typeof X>`. Valide só nas fronteiras (arquivo lido, argumento de ferramenta). */

// Arquivos que já existem

/** `piloto-remocn` só tem fps, width, height e beat; o resto é opcional para que ele também passe. */
export const Timeline = Type.Object({
	fps: Type.Number(),
	width: Type.Number(),
	height: Type.Number(),
	/** Quadros por tempo (batida). Os marcos estão em tempos: quadro = marco * beat. */
	beat: Type.Number(),
	bpm: Type.Optional(Type.Number()),
	scenes: Type.Optional(Type.Array(Type.Object({id: Type.String(), duration: Type.Number()}))),
	transitions: Type.Optional(Type.Array(Type.Unknown())),
	marks: Type.Optional(Type.Record(Type.String(), Type.Number())),
});
export type Timeline = Type.Static<typeof Timeline>;

/** `voz` é a letra da voz do dueto (ver `Narracao.vozes`); `tomada` é a letra da tomada escolhida, que o mixer lê. Os dois são opcionais. */
export const Fala = Type.Object({
	n: Type.Integer(),
	ini: Type.Number(),
	fim: Type.Number(),
	texto: Type.String(),
	voz: Type.Optional(Type.String()),
	tomada: Type.Optional(Type.String()),
});
export type Fala = Type.Static<typeof Fala>;

/** `vozes` liga cada letra de voz ao id de uma voz do Gemini (`{"R": "pt-br-training-12"}`); sem ele valem as vozes de `CONFIG_DA_NARRACAO`. */
export const Narracao = Type.Object({beatBase: Type.Number(), falas: Type.Array(Fala), vozes: Type.Optional(Type.Record(Type.String(), Type.String()))});
export type Narracao = Type.Static<typeof Narracao>;

// Fases, custos, briefing

export const Fase = Type.Union([
	Type.Literal('pedido'),
	Type.Literal('pasta'),
	Type.Literal('material'),
	Type.Literal('tratamento'),
	Type.Literal('telas'),
	Type.Literal('prova'),
	Type.Literal('narracao'),
	Type.Literal('completo'),
]);
export type Fase = Type.Static<typeof Fase>;

/** A voz é cobrada em dólares (tokens de áudio e de texto do Gemini); o Lottie, em créditos. */
export const Custo = Type.Union([
	Type.Object({servico: Type.Literal('gemini'), dolares: Type.Number()}),
	Type.Object({servico: Type.Literal('lottie'), creditos: Type.Number()}),
]);
export type Custo = Type.Static<typeof Custo>;

export const Briefing = Type.Object({
	pedido: Type.String(),
	feature: Type.String(),
	repositorio: Type.String(),
	marca: Type.String(),
	titulo: Type.String(),
	narracao: Type.Boolean(),
	publico: Type.String(),
	duracao: Type.Number(),
	formato: Type.Union([Type.Literal('horizontal'), Type.Literal('vertical')]),
	siglas: Type.Array(Type.Object({escrita: Type.String(), falada: Type.String()})),
	obrigatorio: Type.Array(Type.String()),
	/** Legado: não há mais orçamento por vídeo (decisão de 26/11/2026). Históricos antigos o têm e continuam válidos; nada novo o preenche. */
	orcamento: Type.Optional(Type.Union([Custo, Type.Null()])),
	padroesAplicados: Type.Array(Type.String()),
});
export type Briefing = Type.Static<typeof Briefing>;

// Eventos

const Modelo = Type.Object({provedor: Type.String(), id: Type.String()});
export type Modelo = Type.Static<typeof Modelo>;

/** O nome de um papel. Os papéis são dados (`harness/papeis/<nome>.md`): acrescentar um é acrescentar um arquivo, não mudar este esquema. */
const Papel = Type.String({minLength: 1});
export type Papel = Type.Static<typeof Papel>;

const Sessao = Type.Object({
	id: Type.String(),
	modelo: Modelo,
	papel: Type.Optional(Papel),
	origem: Type.Union([Type.Literal('estudio'), Type.Literal('terminal')]),
	/** Só na sessão de um papel que julga um render (o revisor): o render que ela abriu para ver. O veredito só vale para ele. */
	render: Type.Optional(Type.Object({seq: Type.Integer({minimum: 1}), hash: Type.String()})),
});
export type Sessao = Type.Static<typeof Sessao>;

export const Autor = Type.Union([
	Type.Object({tipo: Type.Literal('humano'), nome: Type.String()}),
	Type.Object({tipo: Type.Literal('agente'), sessao: Sessao}),
]);
export type Autor = Type.Static<typeof Autor>;

export const Artefato = Type.Object({caminho: Type.String(), hash: Type.String()});
export type Artefato = Type.Static<typeof Artefato>;

/** O JSX que desenhou um ponto: o `data-src` do plugin (`harness/dom/anotar-jsx.mjs`) e o nome do componente ou da tag. */
export const ElementoDoJsx = Type.Object({arquivo: Type.String(), linha: Type.Integer(), coluna: Type.Integer(), componente: Type.String()});
export type ElementoDoJsx = Type.Static<typeof ElementoDoJsx>;

export const Alvo = Type.Object({
	quadro: Type.Number(),
	x: Type.Number(),
	y: Type.Number(),
	marco: Type.String(),
	elemento: Type.Optional(ElementoDoJsx),
});
export type Alvo = Type.Static<typeof Alvo>;

export const TipoItem = Type.Union([
	Type.Literal('tratamento'),
	Type.Literal('storyboard'),
	Type.Literal('tela'),
	Type.Literal('folha'),
	Type.Literal('prova'),
	Type.Literal('render'),
	Type.Literal('conferencia'),
	Type.Literal('revisao'),
]);
export type TipoItem = Type.Static<typeof TipoItem>;

export const Achado = Type.Object({
	id: Type.String(),
	origem: Type.Union([Type.Literal('conferir'), Type.Literal('audio')]),
	tipo: Type.String(),
	em: Type.Number(),
	marco: Type.Optional(Type.String()),
	texto: Type.String(),
	/** Só nos achados medidos no DOM (texto cortado, contraste, área segura): o quadro e o JSX do elemento. */
	quadro: Type.Optional(Type.Number()),
	elemento: Type.Optional(ElementoDoJsx),
});
export type Achado = Type.Static<typeof Achado>;

export const VereditoDaRevisao = Type.Union([Type.Literal('entregar'), Type.Literal('refazer')]);
export type VereditoDaRevisao = Type.Static<typeof VereditoDaRevisao>;

export const Gravidade = Type.Union([Type.Literal('alta'), Type.Literal('media'), Type.Literal('baixa'), Type.Literal('nao_verificavel')]);
export type Gravidade = Type.Static<typeof Gravidade>;

/** O que o revisor sabe de um achado, como campos (no lugar de um prefixo no texto): a gravidade e o lugar. */
export const DadosDoAchado = Type.Object({
	gravidade: Gravidade,
	quadro: Type.Optional(Type.Integer({minimum: 0})),
	em: Type.Optional(Type.Number({minimum: 0})),
	marco: Type.Optional(Type.String()),
});
export type DadosDoAchado = Type.Static<typeof DadosDoAchado>;

export const CondicaoMeta = Type.Union([
	Type.Object({tipo: Type.Literal('proximo_portao')}),
	Type.Object({tipo: Type.Literal('conferencia_limpa')}),
	Type.Object({tipo: Type.Literal('comentarios_resolvidos'), item: Type.String()}),
]);
export type CondicaoMeta = Type.Static<typeof CondicaoMeta>;

export const MotivoDaMeta = Type.Union([Type.Literal('cancelada'), Type.Literal('cumprida'), Type.Literal('desistiu')]);
export type MotivoDaMeta = Type.Static<typeof MotivoDaMeta>;

export const CamadaVeto = Type.Union([Type.Literal('ferramenta'), Type.Literal('extensao_pi'), Type.Literal('auditoria')]);
export type CamadaVeto = Type.Static<typeof CamadaVeto>;

const base = {seq: Type.Integer({minimum: 1}), em: Type.String(), por: Autor};

export const Evento = Type.Union([
	Type.Object({...base, tipo: Type.Literal('video_criado'), briefing: Briefing}),
	Type.Object({...base, tipo: Type.Literal('briefing_atualizado'), campos: Type.Partial(Briefing)}),
	Type.Object({...base, tipo: Type.Literal('fase_concluida'), fase: Fase}),
	Type.Object({
		...base,
		tipo: Type.Literal('portao_pedido'),
		fase: Fase,
		resumo: Type.String(),
		artefato: Type.Optional(Artefato),
		custo: Type.Optional(Custo),
		/** Só no pedido de custo da narração: a chave de cada geração estimada. A aprovação vale para estas gerações, não só para o total. */
		chaves: Type.Optional(Type.Array(Type.String())),
	}),
	Type.Object({...base, tipo: Type.Literal('portao_aprovado'), pedido: Type.Integer()}),
	Type.Object({...base, tipo: Type.Literal('mudanca_pedida'), pedido: Type.Integer(), texto: Type.String()}),
	Type.Object({
		...base,
		tipo: Type.Literal('item_publicado'),
		item: Type.String(),
		tipoItem: TipoItem,
		titulo: Type.String(),
		artefatos: Type.Array(Artefato),
		sessao: Type.String(),
		/** Só no item `revisao`: de qual render (o seq do `render_feito`) e o veredito. */
		revisao: Type.Optional(Type.Object({render: Type.Integer(), veredito: VereditoDaRevisao})),
	}),
	Type.Object({
		...base,
		tipo: Type.Literal('comentario'),
		item: Type.String(),
		alvo: Type.Optional(Alvo),
		texto: Type.String(),
		revisao: Type.Optional(DadosDoAchado),
		/** O seq do comentário que este responde (aberto, no mesmo item): a conversa do player. Sem ele, é um comentário novo. */
		respondeA: Type.Optional(Type.Integer({minimum: 1})),
	}),
	Type.Object({...base, tipo: Type.Literal('comentario_entregue'), comentario: Type.Integer(), sessao: Type.String()}),
	Type.Object({
		...base,
		tipo: Type.Literal('comentario_resolvido'),
		comentario: Type.Integer(),
		como: Type.String(),
		item: Type.Optional(Type.String()),
	}),
	Type.Object({...base, tipo: Type.Literal('meta_definida'), sessao: Type.String(), condicao: CondicaoMeta}),
	/** A meta da sessão acabou: o humano a cancelou, a condição valeu ou o agente parou de avançar. Sem ela, a sessão volta a esperar você. */
	Type.Object({...base, tipo: Type.Literal('meta_encerrada'), sessao: Type.String(), motivo: MotivoDaMeta}),
	Type.Object({
		...base,
		tipo: Type.Literal('veto'),
		sessao: Type.String(),
		ferramenta: Type.String(),
		motivo: Type.String(),
		camada: CamadaVeto,
	}),
	Type.Object({...base, tipo: Type.Literal('decisao'), texto: Type.String(), onde: Type.Optional(Type.String())}),
	/** Gravado antes de cada chamada paga. Sem `geracao_feita` nem `geracao_liberada` depois, a tomada é incerta: pode ter sido cobrada. */
	Type.Object({...base, tipo: Type.Literal('geracao_reservada'), chave: Type.String(), arquivo: Type.String(), custo: Custo}),
	Type.Object({...base, tipo: Type.Literal('geracao_feita'), chave: Type.String(), arquivo: Type.String(), custo: Custo}),
	/** Fecha uma reserva sem geração: o serviço recusou a chamada, ou a pessoa decidiu gerar de novo uma tomada incerta. */
	Type.Object({...base, tipo: Type.Literal('geracao_liberada'), chave: Type.String(), motivo: Type.String()}),
	Type.Object({
		...base,
		tipo: Type.Literal('render_feito'),
		alcance: Type.Union([Type.Literal('prova'), Type.Literal('completo')]),
		artefato: Artefato,
	}),
	Type.Object({...base, tipo: Type.Literal('conferencia_feita'), render: Type.Integer(), achados: Type.Array(Achado)}),
	Type.Object({
		...base,
		tipo: Type.Literal('achado_respondido'),
		conferencia: Type.Integer(),
		achado: Type.String(),
		resposta: Type.String(),
	}),
]);
export type Evento = Type.Static<typeof Evento>;

/** O que quem anexa informa: `seq` e `em` são atribuídos pelo `anexar`. */
export type EventoNovo = Evento extends infer E ? (E extends Evento ? Omit<E, 'seq' | 'em'> : never) : never;

// Fronteira

export class ErroEsquema extends Error {
	override name = 'ErroEsquema';
}

/** Valida um valor vindo de fora (arquivo, argumento) e devolve-o tipado. Lança `ErroEsquema` dizendo onde e o quê. */
export function interpretar<T extends Type.TSchema>(esquema: T, valor: unknown, onde: string): Type.Static<T> {
	if (Value.Check(esquema, valor)) return valor as Type.Static<T>;
	const erros = [...Value.Errors(esquema, valor)];
	// O primeiro erro de um `anyOf` é o resumo ("deve casar com um dos esquemas"); o detalhe útil vem antes.
	const detalhe = erros.find((e) => e.keyword !== 'anyOf') ?? erros[0];
	const campo = detalhe?.instancePath ? detalhe.instancePath : '(raiz)';
	throw new ErroEsquema(`${onde}: ${campo} ${detalhe?.message ?? 'não casa com o esquema'}`);
}

/** Como `interpretar(Evento, ...)`, mas o erro vem da variante do `tipo` (e não de todas as 17), e nomeia o campo que falta. */
export function interpretarEvento(valor: unknown, onde: string): Evento {
	const tipo = typeof valor === 'object' && valor !== null && 'tipo' in valor ? valor.tipo : undefined;
	const variante = Evento.anyOf.find((v) => v.properties.tipo.const === tipo);
	if (!variante) throw new ErroEsquema(`${onde}: tipo de evento desconhecido: ${JSON.stringify(tipo)}`);
	return interpretar(variante, valor, onde) as Evento;
}
