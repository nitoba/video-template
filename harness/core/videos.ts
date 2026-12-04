import {existsSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {registrar} from './andamento';
import {guardarAprovado, hasherDoDisco} from './artefatos';
import type {Autor, Custo, Evento, Fase} from './esquemas';
import {ehLegado, type Estado} from './estado';
import {carregar, RAIZ_PADRAO, type Opcoes} from './historico';
import {ErroRegra} from './regras';

export type ResumoDoVideo =
	| {slug: string; legado: true}
	| {slug: string; legado: false; titulo: string; fase: Fase; esperando: boolean; gasto: number}
	/** O histórico existe mas não se lê (uma linha fora do esquema, uma escrita pela metade). `erro` diz o arquivo e a linha. */
	| {slug: string; legado: false; ilegivel: true; erro: string};

/** Os vídeos de `src/videos` (menos o molde `_modelo`), com ou sem histórico. Um histórico ilegível não esconde os outros. */
export function listarVideos(raiz = RAIZ_PADRAO): ResumoDoVideo[] {
	const pasta = join(raiz, 'src', 'videos');
	if (!existsSync(pasta)) return [];
	return readdirSync(pasta)
		.filter((nome) => !nome.startsWith('_') && statSync(join(pasta, nome)).isDirectory())
		.sort()
		.map((slug): ResumoDoVideo => {
			let e: ReturnType<typeof carregar>;
			try {
				e = carregar(slug, raiz);
			} catch (erro) {
				return {slug, legado: false, ilegivel: true, erro: erro instanceof Error ? erro.message : String(erro)};
			}
			if (ehLegado(e)) return {slug, legado: true};
			return {
				slug,
				legado: false,
				titulo: e.briefing.titulo,
				fase: e.fase,
				esperando: pedidosPendentes(e).length > 0,
				gasto: e.custos.gasto,
			};
		});
}

export type PedidoPendente = {fase: Fase; pedido: number; resumo: string; artefato?: {caminho: string; hash: string}; custo?: Custo};

/** Os portões que esperam a aprovação de alguém. */
export function pedidosPendentes(e: Estado): PedidoPendente[] {
	return (Object.entries(e.portoes) as [Fase, Estado['portoes'][Fase]][]).flatMap(([fase, p]) =>
		p?.situacao === 'pendente' ? [{fase, pedido: p.pedido, resumo: p.resumo, artefato: p.artefato, custo: p.custo}] : [],
	);
}

/**
 * A pessoa decide gerar de novo uma tomada incerta (reservada e sem fim registrado: pode ter sido cobrada). Fecha a reserva com
 * `geracao_liberada`; a próxima `narracao_gerar` chama o Gemini para ela outra vez. Só o humano chega aqui (a linha de comando).
 */
export function liberarGeracao(slug: string, chave: string, por: Autor, opcoes: Opcoes = {}): Evento {
	const raiz = opcoes.raiz ?? RAIZ_PADRAO;
	const e = carregar(slug, raiz);
	if (ehLegado(e)) throw new ErroRegra(`O vídeo ${slug} é legado (sem historico.jsonl): não há gerações.`);
	if (!e.reservas[chave]) {
		const incertas = Object.entries(e.reservas).map(([c, r]) => `${c} (${r.arquivo})`).join(', ');
		throw new ErroRegra(`A geração ${chave} não está incerta em ${slug}. ${incertas ? `Incertas: ${incertas}.` : 'Nenhuma tomada está incerta.'}`);
	}
	return registrar(slug, {tipo: 'geracao_liberada', por, chave, motivo: `${por.tipo === 'humano' ? por.nome : 'alguém'} decidiu gerar de novo (pode cobrar outra vez)`}, opcoes);
}

/**
 * Aprova um pedido de portão como humano. A aprovação vale para o que foi visto: se o arquivo do pedido mudou depois do pedido,
 * recusa e manda pedir de novo. O agente nunca chega aqui (`anexar` recusa `portao_aprovado` de agente).
 */
export function aprovar(slug: string, pedido: number, por: Autor, opcoes: Opcoes = {}): Evento {
	const raiz = opcoes.raiz ?? RAIZ_PADRAO;
	const e = carregar(slug, raiz);
	if (ehLegado(e)) throw new ErroRegra(`O vídeo ${slug} é legado (sem historico.jsonl): não há portões para aprovar.`);
	const alvo = pedidosPendentes(e).find((p) => p.pedido === pedido);
	if (!alvo) {
		const pendentes = pedidosPendentes(e).map((p) => `${p.pedido} (${p.fase})`).join(', ');
		throw new ErroRegra(`Não há pedido pendente ${pedido} em ${slug}. ${pendentes ? `Pendentes: ${pendentes}.` : 'Nenhum portão espera aprovação.'}`);
	}
	if (alvo.artefato) {
		const atual = hasherDoDisco(raiz)(alvo.artefato.caminho);
		if (atual !== alvo.artefato.hash) {
			throw new ErroRegra(`${alvo.artefato.caminho} mudou desde o pedido ${pedido}: você aprovaria algo que não viu. Peça ao agente para pedir de novo (portao_pedir('${alvo.fase}')).`);
		}
	}
	// A cópia do que foi visto é do que "Ver diferença" mostra depois; sem ela a aprovação vale do mesmo jeito (só falta o antes).
	if (alvo.artefato) {
		try {
			guardarAprovado(raiz, slug, alvo.artefato);
		} catch {
			// disco cheio ou sem permissão: a aprovação não depende disto
		}
	}
	return registrar(slug, {tipo: 'portao_aprovado', por, pedido}, opcoes);
}
