import {spawnSync} from 'node:child_process';
import {hasherDoDisco} from './artefatos';
import type {VideoEstado} from './estado';
import {ARQUIVOS_DO_CORE, podeEditar} from './regras';

/** Caminho (relativo à raiz) → hash do arquivo, para os arquivos que o git vê como alterados naquele momento. */
export type Snapshot = Record<string, string>;
export type Mudanca = {caminho: string; antes: string; depois: string};
export type VetoDaAuditoria = {caminho: string; motivo: string};
export type AvisoDaAuditoria = {caminho: string; aviso: string};

const LIMPO = 'limpo';

/** Os caminhos que `git status` mostra como alterados, novos ou apagados. Os testes passam uma lista. */
export type LeitorDeStatus = (raiz: string) => string[];

export const statusDoGit: LeitorDeStatus = (raiz) => {
	const r = spawnSync('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all'], {cwd: raiz, encoding: 'utf8', maxBuffer: 1 << 26});
	if (r.status !== 0) throw new Error(`git status falhou em ${raiz}: ${r.stderr.trim()}`);
	const partes = r.stdout.split('\0').filter(Boolean);
	const caminhos: string[] = [];
	for (let i = 0; i < partes.length; i++) {
		const parte = partes[i]!;
		caminhos.push(parte.slice(3));
		if (/^[RC]/.test(parte)) caminhos.push(partes[++i]!); // renomeado ou copiado: a linha seguinte é a origem
	}
	return caminhos;
};

/**
 * O que está alterado agora, com hash. `tambem` soma caminhos que já estavam alterados antes: um arquivo que voltou ao que o git
 * guarda deixa de aparecer no status, mas o hash dele mudou.
 */
export function tirarSnapshot(raiz: string, {status = statusDoGit, tambem = []}: {status?: LeitorDeStatus; tambem?: readonly string[]} = {}): Snapshot {
	const hash = hasherDoDisco(raiz);
	const snapshot: Snapshot = {};
	for (const caminho of new Set([...status(raiz), ...tambem])) {
		try {
			snapshot[caminho] = hash(caminho);
		} catch {
			snapshot[caminho] = 'ilegivel'; // pasta, link quebrado...
		}
	}
	return snapshot;
}

/** O que mudou entre dois snapshots. Quem não está num deles estava limpo, e limpo só muda se aparecer no outro. */
export function mudancasEntre(antes: Snapshot, depois: Snapshot): Mudanca[] {
	return [...new Set([...Object.keys(antes), ...Object.keys(depois)])]
		.map((caminho) => ({caminho, antes: antes[caminho] ?? LIMPO, depois: depois[caminho] ?? LIMPO}))
		.filter((m) => m.antes !== m.depois)
		.sort((a, b) => (a.caminho < b.caminho ? -1 : 1));
}

/** Os mesmos dois passos, de uma vez: o que mudou na raiz desde `antes`. */
export function mudancasDesde(raiz: string, antes: Snapshot, status: LeitorDeStatus = statusDoGit): Mudanca[] {
	return mudancasEntre(antes, tirarSnapshot(raiz, {status, tambem: Object.keys(antes)}));
}

/**
 * Confere o que mudou contra `podeEditar`. Os arquivos do core (histórico, andamento, trava) ficam de fora: o próprio core os
 * escreve a cada evento, e quem tenta editá-los pelo `write`/`edit` já foi barrado no gancho.
 */
export function auditar(estado: VideoEstado, mudancas: readonly Mudanca[]): {vetos: VetoDaAuditoria[]; avisos: AvisoDaAuditoria[]} {
	const vetos: VetoDaAuditoria[] = [];
	const avisos: AvisoDaAuditoria[] = [];
	for (const {caminho} of mudancas) {
		if (ARQUIVOS_DO_CORE.test(caminho)) continue;
		const v = podeEditar(estado, caminho);
		if (!v.ok) vetos.push({caminho, motivo: v.motivo});
		else if (v.aviso) avisos.push({caminho, aviso: v.aviso});
	}
	return {vetos, avisos};
}

