import type {Autor, Briefing, Evento, EventoNovo, Sessao} from './esquemas';
import {cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import type {Executor} from './acoes';
import {anexar, RAIZ_PADRAO} from './historico';

/** Material só dos testes: monta históricos com `seq` e `em` previsíveis. */

export const humano: Autor = {tipo: 'humano', nome: 'Dono'};
export const sessao: Sessao = {id: 's1', modelo: {provedor: 'anthropic', id: 'claude-opus-5-5'}, origem: 'terminal'};
export const agente: Autor = {tipo: 'agente', sessao};

export function briefing(campos: Partial<Briefing> = {}): Briefing {
	return {
		pedido: 'um vídeo da validação',
		feature: 'validação',
		repositorio: 'ibs',
		marca: 'ibs',
		titulo: 'Validação',
		narracao: true,
		publico: 'gestores',
		duracao: 60,
		formato: 'horizontal',
		siglas: [],
		obrigatorio: [],
		padroesAplicados: [],
		...campos,
	};
}

/** Um passo é um evento sem `seq` e `em`; o autor padrão é o humano. */
export type Passo = EventoNovo extends infer E ? (E extends EventoNovo ? Omit<E, 'por'> & {por?: Autor} : never) : never;

export const EM = '2026-11-26T12:00:00.000Z';

/** Numera os passos de 1 em diante. */
export function montar(passos: Passo[]): Evento[] {
	return passos.map((p, i) => ({por: humano, ...p, seq: i + 1, em: EM}) as Evento);
}

/** seq 1 a 4: o vídeo, e as três fases sem portão concluídas. O próximo seq é 5. */
export const ATE_O_TRATAMENTO: Passo[] = [
	{tipo: 'video_criado', briefing: briefing()},
	{tipo: 'fase_concluida', fase: 'pedido'},
	{tipo: 'fase_concluida', fase: 'pasta'},
	{tipo: 'fase_concluida', fase: 'material'},
];

export const TRATAMENTO = {caminho: 'src/videos/x/tratamento.md', hash: 'aaa'};

/** seq 5 pede o tratamento (autor agente) e seq 6 o aprova (autor humano). */
export const TRATAMENTO_APROVADO: Passo[] = [
	...ATE_O_TRATAMENTO,
	{tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato: TRATAMENTO, por: agente},
	{tipo: 'portao_aprovado', pedido: 5},
];

/** Termina em `telas` confirmada e concluída: o vídeo está na fase `prova`. */
export const ATE_A_PROVA: Passo[] = [
	...TRATAMENTO_APROVADO,
	{tipo: 'portao_pedido', fase: 'telas', resumo: 'servidores no ar?', por: agente}, // 7
	{tipo: 'portao_aprovado', pedido: 7},
	{tipo: 'fase_concluida', fase: 'telas'},
];

/** Termina com a prova aprovada, o custo da voz aprovado e a narração concluída: o vídeo está na fase `completo` (seq 10 a 14). */
export const ATE_O_COMPLETO: Passo[] = [
	...ATE_A_PROVA,
	{tipo: 'portao_pedido', fase: 'prova', resumo: 'a prova', artefato: {caminho: 'out/x.mp4', hash: 'bbb'}, por: agente}, // 10
	{tipo: 'portao_aprovado', pedido: 10}, // 11
	{tipo: 'portao_pedido', fase: 'narracao', resumo: 'a voz', custo: {servico: 'elevenlabs', creditos: 10}, por: agente}, // 12
	{tipo: 'portao_aprovado', pedido: 12}, // 13
	{tipo: 'fase_concluida', fase: 'narracao'}, // 14
];

/** A sessão de um papel (aqui, o revisor): o `papel` vai no autor dos eventos que ela grava. */
export const revisor: Autor = {tipo: 'agente', sessao: {id: 'rev-1', modelo: {provedor: 'anthropic', id: 'claude-opus-5-5'}, papel: 'revisor', origem: 'terminal'}};

// Raiz de repositório temporária, para os testes das ferramentas, da auditoria e da extensão

export type RaizDeTeste = {raiz: string; limpar(): void};

const limpezas: (() => void)[] = [];

/** Cria uma raiz com o guia de verdade e a pasta de um vídeo, com os arquivos dados. `afterEach(limparRaizes)` apaga todas. */
export function raizDeTeste(slug: string, arquivos: Record<string, string> = {}): string {
	const raiz = mkdtempSync(join(tmpdir(), 'harness-teste-'));
	limpezas.push(() => rmSync(raiz, {recursive: true, force: true}));
	mkdirSync(join(raiz, 'docs'), {recursive: true});
	cpSync(join(RAIZ_PADRAO, 'docs', 'guia-de-producao.md'), join(raiz, 'docs', 'guia-de-producao.md'));
	mkdirSync(join(raiz, 'src', 'videos', slug), {recursive: true});
	for (const [caminho, texto] of Object.entries(arquivos)) escrever(raiz, caminho, texto);
	return raiz;
}

export function escrever(raiz: string, caminho: string, texto: string): void {
	mkdirSync(dirname(join(raiz, caminho)), {recursive: true});
	writeFileSync(join(raiz, caminho), texto);
}

export function limparRaizes(): void {
	while (limpezas.length) limpezas.pop()!();
}

/** Grava os passos no histórico da raiz pelo `anexar` de verdade (o autor padrão é o humano). */
export function gravarHistorico(raiz: string, slug: string, passos: Passo[]): void {
	for (const p of passos) anexar(slug, {por: humano, ...p} as Parameters<typeof anexar>[1], {raiz});
}

export type ChamadaFalsa = {comando: string; args: string[]; env?: Record<string, string>};
export type RespostaFalsa = {codigo?: number; stdout?: string; stderr?: string};

/** Um executor que não roda nada: guarda as chamadas e responde o que o teste mandar (com efeitos no disco, se quiser). */
export function executorFalso(responder: (chamada: ChamadaFalsa, cwd: string) => RespostaFalsa | void = () => ({})): Executor & {chamadas: ChamadaFalsa[]} {
	const chamadas: ChamadaFalsa[] = [];
	const executor: Executor = async (comando, args, {cwd, env, aoEscrever}) => {
		const chamada = {comando, args, ...(env && {env})};
		chamadas.push(chamada);
		const r = responder(chamada, cwd) ?? {};
		for (const linha of (r.stdout ?? '').split('\n')) if (linha.trim()) aoEscrever?.(linha);
		return {codigo: r.codigo ?? 0, stdout: r.stdout ?? '', stderr: r.stderr ?? ''};
	};
	return Object.assign(executor, {chamadas});
}
