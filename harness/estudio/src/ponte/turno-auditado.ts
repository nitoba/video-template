/**
 * A auditoria de um turno, do lado da ponte: o snapshot do disco antes, o que mudou depois contra `podeEditar`, e o que guardar
 * para desfazer (a tela sempre pergunta ao humano; nada é desfeito sozinho). Os arquivos que já estavam alterados antes do turno
 * (trabalho do humano, ainda sem commit) têm a cópia guardada: desfazer devolve o que havia, não o que o git guarda. O que desfazer
 * precisa de cada veto vai para o disco (`desfazer-guardado.ts`) e sobrevive a um reinício do Estúdio.
 */
import {spawnSync} from 'node:child_process';
import {existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync} from 'node:fs';
import {dirname, isAbsolute, join, normalize, relative} from 'node:path';
import {auditar, ler, mudancasEntre, statusDoGit, tirarSnapshot, type AvisoDaAuditoria, type Estado, type LeitorDeStatus, type Snapshot} from '../../../core';
import {ARQUIVOS_DO_CORE} from '../../../core/regras';

/**
 * O que fazer com um arquivo que a auditoria apontou, para ele voltar ao que era antes do turno. `git` leva o `blob` que o HEAD tinha
 * no começo do turno: se o HEAD andou depois (alguém commitou o veto), `git checkout HEAD` não devolveria o de antes.
 */
export type Restauro = {tipo: 'conteudo'; dados: Buffer} | {tipo: 'git'; blob?: string} | {tipo: 'apagar'} | {tipo: 'impossivel'; motivo: string};

/** `head`: o commit do HEAD quando o turno abriu (sem commit nenhum, `undefined`). O "antes" de um arquivo limpo é o blob dele ali. */
export type TurnoAberto = {slug: string; antes: Snapshot; copias: Map<string, Buffer>; ultimoSeq: number; head?: string};

/** `depois`: o hash do arquivo quando o turno acabou. Desfazer só vale enquanto ele ainda for esse. */
export type VetoComRestauro = {caminho: string; motivo: string; restauro: Restauro; depois: string};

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
	const head = spawnSync('git', ['rev-parse', '--verify', '--quiet', 'HEAD'], {cwd: raiz, encoding: 'utf8'});
	return {slug, antes, copias, ultimoSeq: ler(slug, raiz).at(-1)?.seq ?? 0, ...(head.status === 0 && {head: head.stdout.trim()})};
}

const rastreado = (raiz: string, caminho: string): boolean => spawnSync('git', ['ls-files', '--error-unmatch', '--', caminho], {cwd: raiz, stdio: 'ignore'}).status === 0;

/** O que mudou no disco desde `abrirTurno`, julgado pelas regras. Devolve o novo ponto de comparação (um retry não repete o aviso). */
export function fecharTurno(raiz: string, turno: TurnoAberto, estado: Estado, status: LeitorDeStatus = statusDoGit): {vetos: VetoComRestauro[]; avisos: AvisoDaAuditoria[]} {
	const depois = tirarSnapshot(raiz, {status, tambem: Object.keys(turno.antes)});
	const mudancas = mudancasEntre(turno.antes, depois);
	const {vetos, avisos} = auditar(estado, mudancas);
	return {
		vetos: vetos.map(({caminho, motivo}) => ({
			caminho,
			motivo: `${caminho}: ${motivo}`,
			restauro: planoDeRestauro(raiz, turno, caminho),
			depois: mudancas.find((m) => m.caminho === caminho)?.depois ?? 'ilegivel',
		})),
		avisos,
	};
}

function planoDeRestauro(raiz: string, turno: TurnoAberto, caminho: string): Restauro {
	if (caminho in turno.antes) {
		const dados = turno.copias.get(caminho);
		return dados ? {tipo: 'conteudo', dados} : {tipo: 'impossivel', motivo: `${caminho} já estava alterado antes do turno e é grande demais para eu ter guardado a cópia; restaure pelo terminal.`};
	}
	// Limpo no começo do turno: o "antes" é o que o HEAD daquele momento tinha. Um commit no meio do turno não muda isso.
	if (!turno.head) return rastreado(raiz, caminho) ? {tipo: 'git'} : {tipo: 'apagar'};
	const blob = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${turno.head}:${caminho}`], {cwd: raiz, encoding: 'utf8'});
	return blob.status === 0 ? {tipo: 'git', blob: blob.stdout.trim()} : {tipo: 'apagar'};
}

/**
 * O caminho real de `alvo` fica dentro da raiz? Confere a pasta existente mais funda (um link para fora no meio do caminho faria
 * a escrita ou a remoção cair fora do repositório). O próprio `alvo` não é seguido: quem restaura troca o link por um arquivo.
 */
function pastaDentroDaRaiz(raiz: string, alvo: string): boolean {
	const real = realpathSync(raiz);
	let pasta = dirname(alvo);
	while (!existsSync(pasta)) pasta = dirname(pasta);
	const dentro = relative(real, realpathSync(pasta));
	return dentro === '' || (!dentro.startsWith('..') && !isAbsolute(dentro));
}

const ehLink = (alvo: string): boolean => {
	try {
		return lstatSync(alvo).isSymbolicLink();
	} catch {
		return false;
	}
};

/** Grava `dados` em `alvo` como arquivo comum: se o agente deixou um link no lugar, o link sai antes (nunca se escreve através dele). */
function gravarNoLugar(alvo: string, dados: Buffer): void {
	mkdirSync(dirname(alvo), {recursive: true});
	if (ehLink(alvo)) unlinkSync(alvo);
	writeFileSync(alvo, dados);
}

/** Devolve o arquivo ao que era antes do turno. Só mexe dentro da raiz, e nunca nos arquivos que o core escreve. */
export function restaurar(raiz: string, caminho: string, restauro: Restauro): void {
	const p = normalize(caminho);
	if (isAbsolute(p) || p === '..' || p.startsWith('../') || p === '.git' || p.startsWith('.git/') || relative(raiz, join(raiz, p)).startsWith('..') || ARQUIVOS_DO_CORE.test(p.replaceAll('\\', '/'))) {
		throw new Error(`Não restauro "${caminho}": o caminho não é um arquivo editável do repositório.`);
	}
	const alvo = join(raiz, p);
	if (!pastaDentroDaRaiz(raiz, alvo)) throw new Error(`Não restauro "${caminho}": uma pasta do caminho é um link para fora do repositório.`);
	switch (restauro.tipo) {
		case 'conteudo':
			gravarNoLugar(alvo, restauro.dados);
			return;
		case 'apagar':
			rmSync(alvo, {force: true, recursive: true});
			return;
		case 'git': {
			const noHead = spawnSync('git', ['rev-parse', '--verify', '--quiet', `HEAD:${p}`], {cwd: raiz, encoding: 'utf8'}).stdout.trim();
			if (restauro.blob && noHead !== restauro.blob) {
				// O HEAD andou desde o turno: o de antes é o blob guardado, não o que o HEAD tem agora.
				const r = spawnSync('git', ['cat-file', 'blob', restauro.blob], {cwd: raiz, maxBuffer: 1 << 28});
				if (r.status !== 0) throw new Error(`Não achei no git a versão de ${caminho} de antes do turno: ${String(r.stderr).trim()}`);
				gravarNoLugar(alvo, r.stdout);
				return;
			}
			const r = spawnSync('git', ['checkout', 'HEAD', '--', p], {cwd: raiz, encoding: 'utf8'});
			if (r.status !== 0) throw new Error(`git checkout falhou em ${caminho}: ${r.stderr.trim()}`);
			return;
		}
		case 'impossivel':
			throw new Error(restauro.motivo);
	}
}
