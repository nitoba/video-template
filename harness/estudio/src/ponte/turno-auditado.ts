/**
 * A auditoria de um turno, do lado da ponte: o snapshot do disco antes, o que mudou depois contra `podeEditar`, e o que guardar
 * para desfazer (a tela sempre pergunta ao humano; nada é desfeito sozinho). Os arquivos que já estavam alterados antes do turno
 * (trabalho do humano, ainda sem commit) têm a cópia guardada na memória: desfazer devolve o que havia, não o que o git guarda.
 */
import {spawnSync} from 'node:child_process';
import {mkdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {dirname, isAbsolute, join, normalize, relative} from 'node:path';
import {auditar, ler, mudancasEntre, statusDoGit, tirarSnapshot, type AvisoDaAuditoria, type Estado, type LeitorDeStatus, type Snapshot} from '../../../core';
import {ARQUIVOS_DO_CORE} from '../../../core/regras';

/** O que fazer com um arquivo que a auditoria apontou, para ele voltar ao que era antes do turno. */
export type Restauro = {tipo: 'conteudo'; dados: Buffer} | {tipo: 'git'} | {tipo: 'apagar'} | {tipo: 'impossivel'; motivo: string};

export type TurnoAberto = {slug: string; antes: Snapshot; copias: Map<string, Buffer>; ultimoSeq: number};

export type VetoComRestauro = {caminho: string; motivo: string; restauro: Restauro};

/** Acima disto, um arquivo alterado antes do turno não tem cópia: se o agente o estragar, desfazer não consegue devolvê-lo. */
const COPIA_MAXIMA = 1 << 20;
const COPIAS_MAXIMAS = 32 << 20;

export function abrirTurno(raiz: string, slug: string, status: LeitorDeStatus = statusDoGit): TurnoAberto {
	const antes = tirarSnapshot(raiz, {status});
	const copias = new Map<string, Buffer>();
	let total = 0;
	for (const caminho of Object.keys(antes)) {
		try {
			const info = statSync(join(raiz, caminho));
			if (!info.isFile() || info.size > COPIA_MAXIMA || total + info.size > COPIAS_MAXIMAS) continue;
			copias.set(caminho, readFileSync(join(raiz, caminho)));
			total += info.size;
		} catch {
			// sumiu ou é pasta: sem cópia
		}
	}
	return {slug, antes, copias, ultimoSeq: ler(slug, raiz).at(-1)?.seq ?? 0};
}

const rastreado = (raiz: string, caminho: string): boolean => spawnSync('git', ['ls-files', '--error-unmatch', '--', caminho], {cwd: raiz, stdio: 'ignore'}).status === 0;

/** O que mudou no disco desde `abrirTurno`, julgado pelas regras. Devolve o novo ponto de comparação (um retry não repete o aviso). */
export function fecharTurno(raiz: string, turno: TurnoAberto, estado: Estado, status: LeitorDeStatus = statusDoGit): {vetos: VetoComRestauro[]; avisos: AvisoDaAuditoria[]} {
	const depois = tirarSnapshot(raiz, {status, tambem: Object.keys(turno.antes)});
	const {vetos, avisos} = auditar(estado, mudancasEntre(turno.antes, depois));
	return {
		vetos: vetos.map(({caminho, motivo}) => ({caminho, motivo: `${caminho}: ${motivo}`, restauro: planoDeRestauro(raiz, turno, caminho)})),
		avisos,
	};
}

function planoDeRestauro(raiz: string, turno: TurnoAberto, caminho: string): Restauro {
	if (caminho in turno.antes) {
		const dados = turno.copias.get(caminho);
		return dados ? {tipo: 'conteudo', dados} : {tipo: 'impossivel', motivo: `${caminho} já estava alterado antes do turno e é grande demais para eu ter guardado a cópia; restaure pelo terminal.`};
	}
	return rastreado(raiz, caminho) ? {tipo: 'git'} : {tipo: 'apagar'};
}

/** Devolve o arquivo ao que era antes do turno. Só mexe dentro da raiz, e nunca nos arquivos que o core escreve. */
export function restaurar(raiz: string, caminho: string, restauro: Restauro): void {
	const p = normalize(caminho);
	if (isAbsolute(p) || p === '..' || p.startsWith('../') || p === '.git' || p.startsWith('.git/') || relative(raiz, join(raiz, p)).startsWith('..') || ARQUIVOS_DO_CORE.test(p.replaceAll('\\', '/'))) {
		throw new Error(`Não restauro "${caminho}": o caminho não é um arquivo editável do repositório.`);
	}
	const alvo = join(raiz, p);
	switch (restauro.tipo) {
		case 'conteudo':
			mkdirSync(dirname(alvo), {recursive: true});
			writeFileSync(alvo, restauro.dados);
			return;
		case 'apagar':
			rmSync(alvo, {force: true, recursive: true});
			return;
		case 'git': {
			const r = spawnSync('git', ['checkout', 'HEAD', '--', p], {cwd: raiz, encoding: 'utf8'});
			if (r.status !== 0) throw new Error(`git checkout falhou em ${caminho}: ${r.stderr.trim()}`);
			return;
		}
		case 'impossivel':
			throw new Error(restauro.motivo);
	}
}
