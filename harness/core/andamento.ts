import {writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {sessaoId} from './autores';
import {formatarDolares, textoDoCusto} from './custos';
import type {Autor, CamadaVeto, Evento, EventoNovo, Fase} from './esquemas';
import {reduzir, textoDoComentario, type Estado, type PortaoEstado} from './estado';
import {defDaFase, ORDEM_DAS_FASES} from './fases';
import {anexar, caminhoDoHistorico, ler, RAIZ_PADRAO, type Opcoes} from './historico';

const ROTULO: Record<Fase, string> = {
	pedido: 'Pedido e briefing',
	pasta: 'Pasta',
	material: 'Material real',
	tratamento: 'Tratamento e storyboard',
	telas: 'Telas reais',
	prova: 'Prova',
	narracao: 'Narração',
	completo: 'Vídeo completo, conferido e entregue',
};

export function rotuloDaFase(fase: Fase): string {
	return ROTULO[fase];
}

const data = (em: string) => em.slice(0, 10).split('-').reverse().join('/');

function aprovadoEm(eventos: readonly Evento[], pedido: number): string {
	const ev = eventos.find((e) => e.tipo === 'portao_aprovado' && e.pedido === pedido);
	return ev ? ` em ${data(ev.em)}` : '';
}

const ESPERA: Record<'aprovacao' | 'confirmacao' | 'custo', string> = {aprovacao: 'aprovação', confirmacao: 'confirmação', custo: 'aprovação do custo'};

export function descreverPortao(fase: Fase, portao: PortaoEstado | undefined, eventos: readonly Evento[] = []): string {
	if (!portao) return '';
	switch (portao.situacao) {
		case 'pendente':
			return `aguardando ${ESPERA[defDaFase(fase).portao?.tipo ?? 'aprovacao']} (pedido ${portao.pedido}): ${portao.resumo}`;
		case 'mudanca':
			return `mudança pedida (pedido ${portao.pedido}): ${portao.texto}`;
		case 'aprovado':
			return `aprovado${aprovadoEm(eventos, portao.pedido)}`;
		case 'vencido':
			return `aprovado${aprovadoEm(eventos, portao.pedido)}, mas o arquivo mudou desde então`;
	}
}

const lista = (itens: readonly string[], vazio = '(nenhum)') => (itens.length ? itens.map((i) => `- ${i}`).join('\n') : vazio);

function secaoBriefing(e: Estado): string {
	const b = e.briefing;
	const siglas = b.siglas.map((s) => `${s.escrita} → "${s.falada}"`).join('; ');
	return [
		'## Briefing',
		'',
		`- **Pedido (nas palavras de quem pediu):** ${b.pedido || '(vazio)'}`,
		`- **Feature, card ou branch · repositório do produto:** ${b.feature || '(vazio)'} · ${b.repositorio || '(vazio)'}`,
		`- **Marca:** ${b.marca} · **Narração:** ${b.narracao ? 'sim' : 'não'} · **Duração:** ${b.duracao} s · **Formato:** ${b.formato}`,
		`- **Público:** ${b.publico || '(vazio)'}`,
		`- **Siglas e como se falam:** ${siglas || '(nenhuma)'}`,
		`- **O que tem de aparecer:** ${b.obrigatorio.join('; ') || '(nada em especial)'}`,
		'- **Padrões aplicados (o que ninguém disse):**',
		b.padroesAplicados.length ? b.padroesAplicados.map((p) => `  - ${p}`).join('\n') : '  - (nenhum)',
	].join('\n');
}

function secaoFases(e: Estado, eventos: readonly Evento[]): string {
	const linhas = ORDEM_DAS_FASES.map((fase, i) => {
		const marca = e.concluidas.includes(fase) ? 'x' : ' ';
		const situacao = descreverPortao(fase, e.portoes[fase], eventos);
		return `- [${marca}] ${i}. ${ROTULO[fase]}${situacao ? ` · ${situacao}` : ''}`;
	});
	return ['## Fases', '', ...linhas].join('\n');
}

function secaoEspera(e: Estado): string | null {
	const pendentes = (Object.entries(e.portoes) as [Fase, PortaoEstado][]).filter(([, p]) => p.situacao === 'pendente');
	if (!pendentes.length) return null;
	const linhas = pendentes.map(([fase, p]) => {
		const hash = p.situacao === 'pendente' && p.artefato ? ` · ${p.artefato.caminho} (${p.artefato.hash.slice(0, 8)})` : '';
		const custo = p.situacao === 'pendente' && p.custo ? ` · custo ${textoDoCusto(p.custo)}` : '';
		return `- **${ROTULO[fase]}** (pedido ${p.pedido})${hash}${custo}: \`bun run harness aprovar ${e.slug} ${p.pedido}\``;
	});
	return ['## Aguardando você', '', ...linhas].join('\n');
}

function secaoRenders(e: Estado): string | null {
	const alcances = (['prova', 'completo'] as const).filter((a) => e.renders[a]);
	if (!alcances.length) return null;
	const linhas = alcances.flatMap((alcance) => {
		const r = e.renders[alcance]!;
		const topo = `- **Render ${alcance}** (evento ${r.seq}): ${r.artefato.caminho} (${r.artefato.hash.slice(0, 8)})`;
		const revisao = r.revisao ? ` · revisão ${r.revisao.seq}: ${r.revisao.veredito}` : '';
		if (!r.conferencia) return [`${topo} · ainda sem conferência${revisao}`];
		const pend = r.conferencia.pendentes;
		return [
			`${topo} · conferência ${r.conferencia.seq}: ${pend.length ? `${pend.length} achado(s) sem resposta` : 'todos os achados respondidos'}${revisao}`,
			...pend.map((a) => `  - \`${a.id}\` (${a.origem}${a.marco ? `, perto de ${a.marco}` : ''}): ${a.texto}`),
		];
	});
	return ['## Renders e conferência', '', ...linhas].join('\n');
}

function secaoCustos(e: Estado): string {
	return [
		'## Custos',
		'',
		`- Aprovado: ${formatarDolares(e.custos.aprovado)} · gasto: ${formatarDolares(e.custos.gasto)} · gerações feitas: ${Object.keys(e.geracoes).length}`,
	].join('\n');
}

function secaoComentarios(e: Estado): string | null {
	if (!e.comentarios.length) return null;
	const linhas = e.comentarios.map((c) => {
		const onde = c.alvo ? ` (quadro ${c.alvo.quadro}, ${c.alvo.marco}${c.alvo.elemento ? `, ${c.alvo.elemento.arquivo}:${c.alvo.elemento.linha}` : ''})` : '';
		return `- #${c.seq} em \`${c.item}\`${onde}${c.entregue ? '' : ' · não lido'}: ${textoDoComentario(c)}`;
	});
	return ['## Comentários abertos', '', ...linhas, '', 'Responda com `comentario_resolver`.'].join('\n');
}

function secaoItens(e: Estado): string | null {
	const itens = Object.entries(e.itens);
	if (!itens.length) return null;
	return ['## Itens publicados', '', ...itens.map(([id, i]) => `- \`${id}\` (${i.tipoItem}): ${i.titulo}`)].join('\n');
}

function secaoDecisoes(e: Estado): string {
	const linhas = e.decisoes.map((d) => `- ${d.texto}${d.onde ? ` (${d.onde})` : ''}`);
	return ['## Decisões e pedidos de quem aprova', '', lista(linhas, '(nenhuma ainda)')].join('\n');
}

/**
 * O diário legível do vídeo, gerado do histórico: o agente e o humano o leem, ninguém o edita. `eventos` só dá as datas das
 * aprovações; sem eles o texto sai igual, menos o "em dd/mm/aaaa".
 */
export function gerarAndamento(e: Estado, eventos: readonly Evento[] = []): string {
	const partes = [
		`# ${e.briefing.titulo} · andamento`,
		'> Gerado do `historico.jsonl` a cada evento. Não edite: registre pelas ferramentas (`decisao_registrar`, `portao_pedir`...).',
		`**Fase atual:** ${ORDEM_DAS_FASES.indexOf(e.fase)}. ${ROTULO[e.fase]} · último evento: ${e.seq}`,
		secaoBriefing(e),
		secaoFases(e, eventos),
		secaoEspera(e),
		secaoRenders(e),
		secaoComentarios(e),
		secaoItens(e),
		secaoCustos(e),
		secaoDecisoes(e),
	];
	return `${partes.filter((p) => p !== null).join('\n\n')}\n`;
}

/** Reescreve `ANDAMENTO.md` a partir do histórico em disco. */
export function atualizarAndamento(slug: string, opcoes: Opcoes = {}): void {
	const raiz = opcoes.raiz ?? RAIZ_PADRAO;
	const eventos = ler(slug, raiz);
	const estado = reduzir(eventos, slug);
	writeFileSync(join(dirname(caminhoDoHistorico(slug, raiz)), 'ANDAMENTO.md'), gerarAndamento(estado, eventos));
}

/** Anexa ao histórico e regenera o `ANDAMENTO.md`: o caminho de toda ferramenta que registra algo. */
export function registrar(slug: string, entrada: EventoNovo, opcoes: Opcoes = {}): Evento {
	const evento = anexar(slug, entrada, opcoes);
	atualizarAndamento(slug, opcoes);
	return evento;
}

export type DadosDoVeto = {ferramenta: string; motivo: string; camada: CamadaVeto};

export function registrarVeto(slug: string, por: Autor, veto: DadosDoVeto, opcoes: Opcoes = {}): Evento {
	return registrar(slug, {tipo: 'veto', por, sessao: sessaoId(por), ...veto}, opcoes);
}
