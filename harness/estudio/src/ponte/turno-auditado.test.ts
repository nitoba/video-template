import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {escrever, limparRaizes, raizDeTeste} from '../../../core/fixtures';
import {restaurar} from './turno-auditado';

const pastasDeFora: string[] = [];
afterEach(() => {
	limparRaizes();
	for (const p of pastasDeFora.splice(0)) rmSync(p, {recursive: true, force: true});
});

/** Uma pasta fora da raiz do repositório: o que o restauro nunca pode tocar. */
const fora = () => {
	const pasta = mkdtempSync(join(tmpdir(), 'fora-'));
	pastasDeFora.push(pasta);
	writeFileSync(join(pasta, 'alvo.txt'), 'de fora\n');
	return pasta;
};

describe('restaurar não sai da raiz por um link', () => {
	it('o arquivo que virou link para fora volta como arquivo comum, e o de fora fica intacto', () => {
		const raiz = raizDeTeste('x');
		const longe = fora();
		mkdirSync(join(raiz, 'src/videos/x'), {recursive: true});
		symlinkSync(join(longe, 'alvo.txt'), join(raiz, 'src/videos/x/Cena.tsx'));
		restaurar(raiz, 'src/videos/x/Cena.tsx', {tipo: 'conteudo', dados: Buffer.from('trabalho do humano\n')});
		expect(readFileSync(join(longe, 'alvo.txt'), 'utf8')).toBe('de fora\n');
		expect(readFileSync(join(raiz, 'src/videos/x/Cena.tsx'), 'utf8')).toBe('trabalho do humano\n');
	});

	it('uma pasta do caminho que é link para fora: recusa, sem escrever nem apagar nada lá', () => {
		const raiz = raizDeTeste('x');
		const longe = fora();
		symlinkSync(longe, join(raiz, 'src/videos/x/pasta'));
		expect(() => restaurar(raiz, 'src/videos/x/pasta/alvo.txt', {tipo: 'apagar'})).toThrow(/link para fora do repositório/);
		expect(() => restaurar(raiz, 'src/videos/x/pasta/novo.txt', {tipo: 'conteudo', dados: Buffer.from('x')})).toThrow(/link para fora/);
		expect(existsSync(join(longe, 'alvo.txt'))).toBe(true);
		expect(existsSync(join(longe, 'novo.txt'))).toBe(false);
	});

	it('dentro da raiz, segue restaurando como antes', () => {
		const raiz = raizDeTeste('x');
		escrever(raiz, 'src/videos/x/Cena.tsx', 'do agente');
		restaurar(raiz, 'src/videos/x/Cena.tsx', {tipo: 'apagar'});
		expect(existsSync(join(raiz, 'src/videos/x/Cena.tsx'))).toBe(false);
		restaurar(raiz, 'src/videos/x/nova/Cena.tsx', {tipo: 'conteudo', dados: Buffer.from('ok')});
		expect(readFileSync(join(raiz, 'src/videos/x/nova/Cena.tsx'), 'utf8')).toBe('ok');
	});
});
