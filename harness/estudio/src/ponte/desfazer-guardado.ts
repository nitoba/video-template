/**
 * O "antes" de um veto da auditoria, guardado em disco para sobreviver a um reinício do Estúdio. Mora fora do repositório
 * (ao lado do `estudio.json`: `<configuração>/desfazer/<raiz>/<slug>.json`): guarda cópias do trabalho do humano que ainda não
 * foi commitado, e isso não pode virar arquivo novo para o git nem para a auditoria do turno seguinte.
 *
 * Cada entrada é de um veto (o seq dele), diz como devolver o arquivo (`restauro`) e o hash que ele tinha quando o turno acabou (`depois`). Desfazer só vale
 * enquanto o arquivo ainda é esse: se alguém mexeu de novo, voltar ao "antes" apagaria o trabalho que veio depois.
 */
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {hasherDoDisco} from '../../../core/artefatos';
import type {Restauro} from './turno-auditado';

export type DesfazerGuardado = {caminho: string; depois: string; restauro: Restauro};

/** Quantos vetos de um vídeo guardam o "antes": os mais antigos saem, e a tela já nem oferece desfazer o que ficou para trás. */
const ENTRADAS_POR_VIDEO = 50;

/** Como a entrada vai ao disco: o conteúdo de um arquivo vira base64 (o JSON não leva bytes). */
type RestauroNoDisco = {tipo: 'conteudo'; dados: string} | Exclude<Restauro, {tipo: 'conteudo'}>;
/**
 * `veto` é o seq do evento `veto` no histórico: cada turno tem o seu, mesmo quando o texto do motivo se repete (o mesmo arquivo
 * vetado pela mesma regra em dois turnos). Uma entrada nunca serve a outro veto.
 */
type Persistido = {veto: number; caminho: string; depois: string; restauro: RestauroNoDisco};

const arquivoDe = (pasta: string, raiz: string, slug: string) => join(pasta, 'desfazer', createHash('sha256').update(raiz).digest('hex').slice(0, 16), `${slug}.json`);

const paraDisco = (r: Restauro): RestauroNoDisco => (r.tipo === 'conteudo' ? {tipo: 'conteudo', dados: r.dados.toString('base64')} : r);
const doDisco = (r: RestauroNoDisco): Restauro => (r.tipo === 'conteudo' ? {tipo: 'conteudo', dados: Buffer.from(r.dados, 'base64')} : r);

function ler(arquivo: string): Persistido[] {
	if (!existsSync(arquivo)) return [];
	try {
		const bruto: unknown = JSON.parse(readFileSync(arquivo, 'utf8'));
		// Uma entrada sem `veto` numérico (de uma versão que guardava pelo motivo) não se liga a veto nenhum: fica de fora.
		return Array.isArray(bruto) ? (bruto as Persistido[]).filter((e) => Number.isInteger(e?.veto) && typeof e.caminho === 'string' && typeof e.depois === 'string' && typeof e.restauro?.tipo === 'string' && (e.restauro.tipo !== 'conteudo' || typeof e.restauro.dados === 'string')) : [];
	} catch {
		return []; // arquivo cortado ou de outra versão: sem o "antes", desfazer recusa e manda usar o git
	}
}

function gravar(arquivo: string, entradas: Persistido[]): void {
	mkdirSync(join(arquivo, '..'), {recursive: true});
	const provisorio = `${arquivo}.${process.pid}.tmp`;
	writeFileSync(provisorio, JSON.stringify(entradas));
	renameSync(provisorio, arquivo); // ou o arquivo inteiro, ou o de antes: nunca meio gravado
}

/** Guarda (ou troca) o "antes" do veto `veto` (o seq do evento) do vídeo. */
export function guardarDesfazer(pasta: string, raiz: string, slug: string, veto: number, entrada: DesfazerGuardado): void {
	const arquivo = arquivoDe(pasta, raiz, slug);
	const resto = ler(arquivo).filter((e) => e.veto !== veto);
	gravar(arquivo, [...resto, {veto, caminho: entrada.caminho, depois: entrada.depois, restauro: paraDisco(entrada.restauro)}].slice(-ENTRADAS_POR_VIDEO));
}

export function lerDesfazer(pasta: string, raiz: string, slug: string, veto: number): DesfazerGuardado | undefined {
	const e = ler(arquivoDe(pasta, raiz, slug)).find((x) => x.veto === veto);
	return e && {caminho: e.caminho, depois: e.depois, restauro: doDisco(e.restauro)};
}

/** Os vetos do vídeo que ainda se desfazem: há o "antes" guardado e o arquivo ainda é o que o turno deixou. */
export function vetosDesfaziveis(pasta: string, raiz: string, slug: string): number[] {
	return ler(arquivoDe(pasta, raiz, slug))
		.filter((e) => e.restauro.tipo !== 'impossivel' && !mudouDesdeOTurno(raiz, {caminho: e.caminho, depois: e.depois, restauro: doDisco(e.restauro)}))
		.map((e) => e.veto);
}

export function esquecerDesfazer(pasta: string, raiz: string, slug: string, veto: number): void {
	const arquivo = arquivoDe(pasta, raiz, slug);
	const entradas = ler(arquivo);
	const resto = entradas.filter((e) => e.veto !== veto);
	if (resto.length !== entradas.length) gravar(arquivo, resto);
}

/** O arquivo ainda é o que o turno deixou? `ilegivel` (pasta, link quebrado) nunca é: sem hash não há o que comparar. */
export function mudouDesdeOTurno(raiz: string, g: DesfazerGuardado): boolean {
	let atual: string;
	try {
		atual = hasherDoDisco(raiz)(g.caminho);
	} catch {
		atual = 'ilegivel';
	}
	return atual !== g.depois;
}
