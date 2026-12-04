import type {Fase} from './esquemas';

/** O que fecha a fase. `null` em `FASES` = a fase se conclui sozinha (`fase_concluir`). */
export type Portao =
	| {tipo: 'aprovacao'; artefato: (slug: string, comVoz: boolean) => string} // a aprovação vale para o hash do que foi visto
	| {tipo: 'confirmacao'; pergunta: string} // "os servidores do produto estão no ar?"; abre a fase em vez de fechá-la
	| {tipo: 'custo'}; // aprovação de uma estimativa; também abre a fase

export type DefFase = {id: Fase; portao: Portao | null; guia: readonly string[]};

export const FASES: readonly DefFase[] = [
	{id: 'pedido', portao: null, guia: ['Direção antes de efeito']},
	{id: 'pasta', portao: null, guia: []},
	{id: 'material', portao: null, guia: ['1. O que nos diferencia']},
	{
		id: 'tratamento',
		portao: {tipo: 'aprovacao', artefato: (s) => `src/videos/${s}/tratamento.md`},
		guia: ['2. Roteiro', 'Direção antes de efeito'],
	},
	{
		id: 'telas',
		portao: {tipo: 'confirmacao', pergunta: 'Os servidores do produto estão no ar e você está logado?'},
		guia: ['4. Telas: reais primeiro'],
	},
	{
		id: 'prova',
		portao: {tipo: 'aprovacao', artefato: (s) => `out/${s}.mp4`},
		guia: ['3. Edição e motion', '8. Receita técnica (reaproveite)'],
	},
	{id: 'narracao', portao: {tipo: 'custo'}, guia: ['6. Narração']},
	{
		id: 'completo',
		portao: {tipo: 'aprovacao', artefato: (s, comVoz) => (comVoz ? `out/${s}-narrado.mp4` : `out/${s}.mp4`)},
		guia: ['9. Checklist de um vídeo novo', '10. Conferência medida'],
	},
];

export const ORDEM_DAS_FASES: readonly Fase[] = FASES.map((f) => f.id);

export function defDaFase(fase: Fase): DefFase {
	const def = FASES.find((f) => f.id === fase);
	if (!def) throw new Error(`fase desconhecida: ${fase}`);
	return def;
}

/** Só o portão de aprovação conclui a fase ao ser aprovado; os demais abrem a fase e ela termina em `fase_concluida`. */
export function fechaPorAprovacao(fase: Fase): boolean {
	return defDaFase(fase).portao?.tipo === 'aprovacao';
}

/** Caminho (relativo à raiz do repositório) do artefato que o portão de aprovação da fase vigia, ou `null`. Sem voz
 *  (`briefing.narracao` falso), o vídeo final é o render simples. */
export function caminhoDoArtefato(fase: Fase, slug: string, comVoz = true): string | null {
	const portao = defDaFase(fase).portao;
	return portao?.tipo === 'aprovacao' ? portao.artefato(slug, comVoz) : null;
}

// Ferramentas: em que fases cada uma existe

export const NOMES_FERRAMENTA = [
	'video_estado',
	'item_publicar',
	'meta_definir',
	'elemento_no_ponto',
	'video_criar',
	'briefing_atualizar',
	'fase_concluir',
	'portao_pedir',
	'decisao_registrar',
	'comentario_resolver',
	'tela_capturar',
	'folha',
	'render',
	'conferir',
	'achado_responder',
	'narracao_estimar',
	'narracao_gerar',
	'revisao_pedir',
	'revisao_registrar',
] as const;
export type NomeFerramenta = (typeof NOMES_FERRAMENTA)[number];

/** `com_portao`/`sem_aprovacao` são derivados de `FASES`: não repetem a lista de fases. */
export type Disponibilidade = readonly Fase[] | 'todas' | 'com_portao' | 'sem_aprovacao';

const PROVA_E_COMPLETO: readonly Fase[] = ['prova', 'completo'];

export const FERRAMENTAS_FASES: Record<NomeFerramenta, Disponibilidade> = {
	video_estado: 'todas',
	item_publicar: 'todas',
	meta_definir: 'todas',
	elemento_no_ponto: PROVA_E_COMPLETO,
	video_criar: ['pedido'],
	briefing_atualizar: ['pedido', 'pasta', 'material', 'tratamento'],
	fase_concluir: 'sem_aprovacao',
	portao_pedir: 'com_portao',
	decisao_registrar: 'todas',
	comentario_resolver: 'todas',
	tela_capturar: ['telas'],
	folha: PROVA_E_COMPLETO,
	render: PROVA_E_COMPLETO,
	conferir: PROVA_E_COMPLETO,
	achado_responder: PROVA_E_COMPLETO,
	narracao_estimar: ['narracao'],
	narracao_gerar: ['narracao'],
	revisao_pedir: PROVA_E_COMPLETO,
	revisao_registrar: PROVA_E_COMPLETO,
};

/** Ferramentas que só uma sessão com este papel usa (o `autor` do evento carrega o papel). */
export const SO_DO_PAPEL: Partial<Record<NomeFerramenta, string>> = {revisao_registrar: 'revisor'};

/** Ferramentas que uma sessão com papel não usa: um papel não chama outro papel. */
export const SO_SEM_PAPEL: readonly NomeFerramenta[] = ['revisao_pedir'];

/** Ferramentas que só rodam depois que o portão da fase delas foi aprovado (a confirmação e o custo abrem a fase). */
export const EXIGE_PORTAO_APROVADO: Partial<Record<NomeFerramenta, Fase>> = {
	tela_capturar: 'telas',
	narracao_gerar: 'narracao',
};

export function fasesDa(ferramenta: NomeFerramenta): readonly Fase[] {
	const d = FERRAMENTAS_FASES[ferramenta];
	if (d === 'todas') return ORDEM_DAS_FASES;
	if (d === 'com_portao') return FASES.filter((f) => f.portao !== null).map((f) => f.id);
	if (d === 'sem_aprovacao') return FASES.filter((f) => f.portao?.tipo !== 'aprovacao').map((f) => f.id);
	return d;
}
