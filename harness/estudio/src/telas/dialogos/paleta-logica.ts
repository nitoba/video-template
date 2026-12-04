// A lógica da paleta Ctrl K: o que ela lista (vídeos recentes, comandos do humano, vídeos), como filtra e como destaca o
// trecho que bate. Só comandos do humano: render e conferir são do pi, se pedem a ele (DESIGN.md).
import {pedidosPendentes} from '../../../../core/videos';
import {podePedirRevisao} from '../../componentes/moldura/logica';
import {atalhoDe} from '../atalhos';
import type {VideoDaLista} from '../../dados/moldura';
import {rotuloDaFase, videosDaLateral, sessaoAtivaDe} from '../../estado/derivados';
import {nomeDoModelo} from '../../estado/formatos';
import type {ModeloDeTela} from '../../estado/modelo';

export interface ItemDaPaleta {
	id: string;
	grupo: 'recentes' | 'comandos' | 'videos';
	titulo: string;
	detalhe?: string;
	icone: string;
	/** Atalho em mono, à direita (`Ctrl N`). */
	atalho?: string;
	/** Por que não vale agora; o item fica apagado e Enter não o aciona. */
	desabilitado?: string;
	etiqueta?: string;
}

export const ROTULO_DO_GRUPO: Record<ItemDaPaleta['grupo'], string> = {recentes: 'Vídeos recentes', comandos: 'Comandos', videos: 'Vídeos'};

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function videoComoItem(v: VideoDaLista, grupo: ItemDaPaleta['grupo']): ItemDaPaleta {
	if (v.legado) return {id: `video:${v.slug}`, grupo, titulo: v.titulo, detalhe: 'só leitura', icone: 'archive', etiqueta: 'legado'};
	if ('ilegivel' in v) return {id: `video:${v.slug}`, grupo, titulo: v.titulo, detalhe: 'histórico ilegível', icone: 'film', etiqueta: 'ilegível'};
	const estado = v.pi === 'espera' ? 'espera você' : v.pi === 'trabalhando' ? 'pi trabalhando' : undefined;
	return {id: `video:${v.slug}`, grupo, titulo: v.titulo, detalhe: [v.fase === 'entregue' ? 'entregue' : rotuloDaFase(v.fase), estado].filter(Boolean).join(' · '), icone: 'film'};
}

/** Tudo o que a paleta pode listar, na ordem do desenho. `slug` é o vídeo aberto. */
export function itensDaPaleta(modelo: ModeloDeTela, slug: string | undefined): ItemDaPaleta[] {
	const videos = videosDaLateral(modelo);
	const aberto = slug ? modelo.abertos[slug] : undefined;
	const pendente = aberto?.estado ? pedidosPendentes(aberto.estado)[0] : undefined;
	const sessao = sessaoAtivaDe(aberto);
	const podeRevisar = aberto?.estado ? podePedirRevisao({fase: aberto.estado.fase, legado: false}) : false;
	const comandos: ItemDaPaleta[] = [
		{id: 'cmd:aprovar', grupo: 'comandos', titulo: `Aprovar ${pendente ? (pendente.fase === 'prova' ? 'a prova' : `o ${rotuloDaFase(pendente.fase)}`) : ''}`.trim(), detalhe: pendente ? `pedido ${pendente.pedido} · /aprovar` : 'nenhuma parada pendente', icone: 'check', atalho: pendente ? atalhoDe('aprovar') : undefined, desabilitado: pendente ? undefined : 'nenhuma parada pendente'},
		{id: 'cmd:revisar', grupo: 'comandos', titulo: 'Pedir revisão', detalhe: podeRevisar ? '/revisar' : 'só nas fases prova e completo', icone: 'scan-eye', atalho: podeRevisar ? atalhoDe('revisar') : undefined, desabilitado: podeRevisar ? undefined : 'só nas fases prova e completo'},
		{id: 'cmd:novo', grupo: 'comandos', titulo: 'Novo vídeo', icone: 'plus', atalho: atalhoDe('novo')},
		{id: 'cmd:modelo', grupo: 'comandos', titulo: 'Trocar modelo da sessão', detalhe: sessao ? nomeDoModelo(sessao.modelo) : 'sem sessão aberta', icone: 'cpu', atalho: sessao ? atalhoDe('modelo') : undefined, desabilitado: sessao ? undefined : 'sem sessão aberta'},
		{id: 'cmd:painel', grupo: 'comandos', titulo: 'Recolher painel do vídeo', icone: 'panel-right-close', atalho: atalhoDe('painel')},
		{id: 'cmd:config', grupo: 'comandos', titulo: 'Abrir configurações', icone: 'settings', atalho: atalhoDe('configuracoes')},
	];
	return [...videos.filter((v) => !v.legado).slice(0, 3).map((v) => videoComoItem(v, 'recentes')), ...comandos, ...videos.map((v) => videoComoItem(v, 'videos'))];
}

/** A paleta vazia mostra os recentes e os comandos; com texto, os comandos e os vídeos que batem (sem repetir recentes). */
export function filtrarPaleta(itens: readonly ItemDaPaleta[], busca: string): ItemDaPaleta[] {
	const q = sem(busca.trim());
	if (q === '') return itens.filter((i) => i.grupo !== 'videos');
	return itens.filter((i) => i.grupo !== 'recentes' && (sem(i.titulo).includes(q) || sem(i.id.split(':')[1] ?? '').includes(q) || (i.grupo === 'comandos' && sem(i.detalhe ?? '').includes(q))));
}

/** Parte o título em antes, trecho que bate e depois, para o destaque em verde. */
export function destacar(titulo: string, busca: string): {antes: string; bate: string; depois: string} {
	const q = sem(busca.trim());
	if (q === '') return {antes: titulo, bate: '', depois: ''};
	const i = sem(titulo).indexOf(q);
	if (i < 0) return {antes: titulo, bate: '', depois: ''};
	return {antes: titulo.slice(0, i), bate: titulo.slice(i, i + q.length), depois: titulo.slice(i + q.length)};
}

/** O próximo índice (setas), pulando os itens apagados; `-1` se nenhum vale. */
export function moverSelecao(itens: readonly ItemDaPaleta[], atual: number, passo: 1 | -1): number {
	const validos = itens.map((i, n) => (i.desabilitado ? -1 : n)).filter((n) => n >= 0);
	if (validos.length === 0) return -1;
	const pos = validos.indexOf(atual);
	if (pos < 0) return passo === 1 ? validos[0]! : validos.at(-1)!;
	return validos[(pos + passo + validos.length) % validos.length]!;
}
