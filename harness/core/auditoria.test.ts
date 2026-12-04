import {execFileSync} from 'node:child_process';
import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {auditar, mudancasDesde, mudancasEntre, statusDoGit, tirarSnapshot} from './auditoria';
import {reduzir, type VideoEstado} from './estado';
import {ATE_O_TRATAMENTO, escrever, limparRaizes, montar, raizDeTeste, TRATAMENTO_APROVADO, type Passo} from './fixtures';

afterEach(limparRaizes);

const estadoDe = (passos: Passo[]): VideoEstado => reduzir(montar(passos), 'x');
const noTratamento = estadoDe(ATE_O_TRATAMENTO);
const aposTratamento = estadoDe(TRATAMENTO_APROVADO);

describe('mudancasEntre', () => {
	it('quem estava limpo e apareceu, quem mudou de hash e quem voltou ao git contam; o que não mudou não', () => {
		const antes = {'a.ts': '1', 'b.ts': '2', 'c.ts': '3'};
		const depois = {'a.ts': '1', 'b.ts': '9', 'd.ts': '4'};
		expect(mudancasEntre(antes, depois)).toEqual([
			{caminho: 'b.ts', antes: '2', depois: '9'},
			{caminho: 'c.ts', antes: '3', depois: 'limpo'},
			{caminho: 'd.ts', antes: 'limpo', depois: '4'},
		]);
	});
});

describe('auditar', () => {
	const mudou = (...caminhos: string[]) => caminhos.map((caminho) => ({caminho, antes: 'limpo', depois: 'h'}));

	it('veta o que podeEditar recusa, com o motivo dele', () => {
		const {vetos} = auditar(noTratamento, mudou('src/videos/x/Video.tsx', 'src/videos/_modelo/Video.tsx', 'public/x/voz/raw/01-a.mp3'));
		expect(vetos.map((v) => v.caminho)).toEqual(['src/videos/x/Video.tsx', 'src/videos/_modelo/Video.tsx']);
		expect(vetos[0]!.motivo).toMatch(/tratamento/);
	});

	it('depois do tratamento aprovado, a cena passa', () => {
		expect(auditar(aposTratamento, mudou('src/videos/x/Video.tsx')).vetos).toEqual([]);
	});

	it('os arquivos do core ficam de fora: o core os escreve a cada evento', () => {
		const {vetos} = auditar(noTratamento, mudou('src/videos/x/historico.jsonl', 'src/videos/x/ANDAMENTO.md', 'src/videos/x/.trava', 'src/videos/x/.aprovados/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'));
		expect(vetos).toEqual([]);
	});

	it('mexer no kit passa com aviso, não com veto', () => {
		const r = auditar(aposTratamento, mudou('src/kit/motion.tsx'));
		expect(r.vetos).toEqual([]);
		expect(r.avisos[0]).toMatchObject({caminho: 'src/kit/motion.tsx', aviso: expect.stringMatching(/bun run tipos/)});
	});

	it('vídeo legado: toda mudança é veto', () => {
		expect(auditar({legado: true, slug: 'x'}, mudou('qualquer.txt')).vetos).toHaveLength(1);
	});
});

describe('com um repositório git de verdade', () => {
	function repositorio() {
		const raiz = raizDeTeste('x', {'src/videos/x/Video.tsx': 'v1', 'src/videos/x/tratamento.md': 't1'});
		const git = (...args: string[]) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], {cwd: raiz, stdio: 'pipe'});
		git('init', '-q');
		git('add', '-A');
		git('commit', '-q', '-m', 'base');
		return {raiz, git};
	}

	it('statusDoGit lista alterados, novos (um a um, dentro de pastas novas) e apagados', () => {
		const {raiz} = repositorio();
		escrever(raiz, 'src/videos/x/Video.tsx', 'v2');
		escrever(raiz, 'src/videos/x/novo/a.ts', 'a');
		escrever(raiz, 'src/videos/x/novo/b.ts', 'b');
		rmSync(join(raiz, 'src/videos/x/tratamento.md'));
		expect(statusDoGit(raiz).sort()).toEqual(['src/videos/x/Video.tsx', 'src/videos/x/novo/a.ts', 'src/videos/x/novo/b.ts', 'src/videos/x/tratamento.md']);
	});

	it('um turno inteiro: o que mudou desde o começo e nada além disso', () => {
		const {raiz} = repositorio();
		escrever(raiz, 'src/videos/x/Video.tsx', 'sujo antes do turno'); // já estava alterado quando o turno começou
		const antes = tirarSnapshot(raiz);
		expect(Object.keys(antes)).toEqual(['src/videos/x/Video.tsx']);

		expect(mudancasDesde(raiz, antes)).toEqual([]); // nada aconteceu ainda

		escrever(raiz, 'src/videos/x/Video.tsx', 'o agente mexeu');
		escrever(raiz, 'src/videos/x/Cena.tsx', 'nova');
		mkdirSync(join(raiz, 'out'), {recursive: true});
		const mudancas = mudancasDesde(raiz, antes);
		expect(mudancas.map((m) => m.caminho)).toEqual(['src/videos/x/Cena.tsx', 'src/videos/x/Video.tsx']);
		expect(auditar(noTratamento, mudancas).vetos.map((v) => v.caminho)).toEqual(['src/videos/x/Cena.tsx', 'src/videos/x/Video.tsx']);
	});

	it('voltar ao que o git guarda também é uma mudança', () => {
		const {raiz, git} = repositorio();
		escrever(raiz, 'src/videos/x/Video.tsx', 'sujo');
		const antes = tirarSnapshot(raiz);
		git('checkout', '--', 'src/videos/x/Video.tsx');
		expect(mudancasDesde(raiz, antes).map((m) => m.caminho)).toEqual(['src/videos/x/Video.tsx']);
	});

	it('arquivo apagado conta como mudança', () => {
		const {raiz} = repositorio();
		const antes = tirarSnapshot(raiz);
		rmSync(join(raiz, 'src/videos/x/tratamento.md'));
		expect(mudancasDesde(raiz, antes)).toEqual([expect.objectContaining({caminho: 'src/videos/x/tratamento.md', depois: 'ausente'})]);
		writeFileSync(join(raiz, 'src/videos/x/tratamento.md'), 't1');
		expect(mudancasDesde(raiz, tirarSnapshot(raiz))).toEqual([]);
	});
});
