import {mkdirSync, readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {escrever, limparRaizes, raizDeTeste} from '../../../core/fixtures';
import {pastasDeTeste} from './apoio-de-teste';
import {esquecerDesfazer, guardarDesfazer, lerDesfazer, mudouDesdeOTurno, vetosDesfaziveis} from './desfazer-guardado';
import {hashArquivo} from '../../../core/artefatos';

afterEach(limparRaizes);

const entrada = (caminho = 'src/videos/x/Cena.tsx') => ({caminho, depois: 'abc', restauro: {tipo: 'apagar' as const}});

describe('desfazer guardado em disco', () => {
	it('guarda e devolve cada tipo de restauro, inclusive bytes que não são texto', () => {
		const {configuracao} = pastasDeTeste();
		const dados = Buffer.from([0, 255, 10, 200, 13, 0x80]);
		guardarDesfazer(configuracao, '/r', 'x', 1, {caminho: 'a', depois: 'h1', restauro: {tipo: 'conteudo', dados}});
		guardarDesfazer(configuracao, '/r', 'x', 2, {caminho: 'b', depois: 'h2', restauro: {tipo: 'git', blob: 'f'.repeat(40)}});
		guardarDesfazer(configuracao, '/r', 'x', 3, {caminho: 'c', depois: 'h3', restauro: {tipo: 'impossivel', motivo: 'grande demais'}});
		const a = lerDesfazer(configuracao, '/r', 'x', 1);
		expect(a).toMatchObject({caminho: 'a', depois: 'h1', restauro: {tipo: 'conteudo'}});
		expect(a?.restauro.tipo === 'conteudo' && a.restauro.dados.equals(dados)).toBe(true);
		expect(lerDesfazer(configuracao, '/r', 'x', 2)).toEqual({caminho: 'b', depois: 'h2', restauro: {tipo: 'git', blob: 'f'.repeat(40)}});
		expect(lerDesfazer(configuracao, '/r', 'x', 3)?.restauro).toEqual({tipo: 'impossivel', motivo: 'grande demais'});
		expect(lerDesfazer(configuracao, '/r', 'x', 4)).toBeUndefined();
	});

	it('dois vetos com o mesmo caminho (o mesmo motivo em dois turnos) têm cada um a sua entrada, pelo seq', () => {
		const {configuracao} = pastasDeTeste();
		guardarDesfazer(configuracao, '/r', 'x', 7, {...entrada('a'), depois: 'B'});
		guardarDesfazer(configuracao, '/r', 'x', 9, {...entrada('a'), depois: 'C'});
		expect(lerDesfazer(configuracao, '/r', 'x', 7)?.depois).toBe('B');
		expect(lerDesfazer(configuracao, '/r', 'x', 9)?.depois).toBe('C');
	});

	it('vetosDesfaziveis: só os que têm o "antes" e cujo arquivo ainda é o que o turno deixou', () => {
		const {configuracao} = pastasDeTeste();
		const raiz = raizDeTeste('x');
		escrever(raiz, 'src/videos/x/A.tsx', 'do agente');
		escrever(raiz, 'src/videos/x/B.tsx', 'do agente');
		const h = (c: string) => hashArquivo(join(raiz, c));
		guardarDesfazer(configuracao, raiz, 'x', 5, {caminho: 'src/videos/x/A.tsx', depois: h('src/videos/x/A.tsx'), restauro: {tipo: 'apagar'}});
		guardarDesfazer(configuracao, raiz, 'x', 6, {caminho: 'src/videos/x/B.tsx', depois: 'outro', restauro: {tipo: 'apagar'}});
		guardarDesfazer(configuracao, raiz, 'x', 8, {caminho: 'src/videos/x/A.tsx', depois: h('src/videos/x/A.tsx'), restauro: {tipo: 'impossivel', motivo: 'grande'}});
		expect(vetosDesfaziveis(configuracao, raiz, 'x')).toEqual([5]);
	});

	it('o mesmo veto guardado de novo troca a entrada, e esquecer tira só ela', () => {
		const {configuracao} = pastasDeTeste();
		guardarDesfazer(configuracao, '/r', 'x', 1, {...entrada('a'), depois: 'antigo'});
		guardarDesfazer(configuracao, '/r', 'x', 2, entrada('b'));
		guardarDesfazer(configuracao, '/r', 'x', 1, {...entrada('a'), depois: 'novo'});
		expect(lerDesfazer(configuracao, '/r', 'x', 1)?.depois).toBe('novo');
		esquecerDesfazer(configuracao, '/r', 'x', 1);
		expect(lerDesfazer(configuracao, '/r', 'x', 1)).toBeUndefined();
		expect(lerDesfazer(configuracao, '/r', 'x', 2)).toBeDefined();
		esquecerDesfazer(configuracao, '/r', 'x', 999); // não é erro
	});

	it('cada raiz e cada vídeo têm o seu: o mesmo motivo em outra raiz ou outro vídeo não aparece', () => {
		const {configuracao} = pastasDeTeste();
		guardarDesfazer(configuracao, '/r1', 'x', 1, entrada('a'));
		expect(lerDesfazer(configuracao, '/r2', 'x', 1)).toBeUndefined();
		expect(lerDesfazer(configuracao, '/r1', 'y', 1)).toBeUndefined();
	});

	it('guarda só os 50 vetos mais recentes de um vídeo', () => {
		const {configuracao} = pastasDeTeste();
		for (let i = 0; i < 53; i++) guardarDesfazer(configuracao, '/r', 'x', 100 + i, entrada(`a${i}`));
		expect(lerDesfazer(configuracao, '/r', 'x', 100)).toBeUndefined();
		expect(lerDesfazer(configuracao, '/r', 'x', 102)).toBeUndefined();
		expect(lerDesfazer(configuracao, '/r', 'x', 103)).toBeDefined();
		expect(lerDesfazer(configuracao, '/r', 'x', 152)).toBeDefined();
	});

	it('um arquivo cortado ou de outra versão vira "nada guardado", não um erro', () => {
		const {configuracao} = pastasDeTeste();
		guardarDesfazer(configuracao, '/r', 'x', 1, entrada('a'));
		const pasta = join(configuracao, 'desfazer');
		const [raiz] = readdirSync(pasta);
		const arquivo = join(pasta, raiz!, 'x.json');
		writeFileSync(arquivo, readFileSync(arquivo, 'utf8').slice(0, 20));
		expect(lerDesfazer(configuracao, '/r', 'x', 1)).toBeUndefined();
		writeFileSync(arquivo, JSON.stringify({outra: 'forma'}));
		expect(lerDesfazer(configuracao, '/r', 'x', 1)).toBeUndefined();
		writeFileSync(arquivo, JSON.stringify([{veto: 1, caminho: 'a', depois: 'h', restauro: {tipo: 'conteudo'}}])); // conteudo sem bytes
		expect(lerDesfazer(configuracao, '/r', 'x', 1)).toBeUndefined();
		writeFileSync(arquivo, JSON.stringify([{motivo: 'a: m', caminho: 'a', depois: 'h', restauro: {tipo: 'apagar'}}])); // da versão que guardava pelo motivo
		expect(lerDesfazer(configuracao, '/r', 'x', 1)).toBeUndefined();
		guardarDesfazer(configuracao, '/r', 'x', 2, entrada('b')); // e o próximo veto conserta o arquivo
		expect(lerDesfazer(configuracao, '/r', 'x', 2)).toBeDefined();
	});

	it('nada fica no repositório, e a gravação não deixa arquivo provisório', () => {
		const {configuracao} = pastasDeTeste();
		const raiz = raizDeTeste('x');
		guardarDesfazer(configuracao, raiz, 'x', 1, entrada('a'));
		expect(readdirSync(join(raiz, 'src', 'videos', 'x')).some((f) => f.includes('desfazer'))).toBe(false);
		const [pasta] = readdirSync(join(configuracao, 'desfazer'));
		expect(readdirSync(join(configuracao, 'desfazer', pasta!))).toEqual(['x.json']);
	});

	it('mudouDesdeOTurno compara o hash de agora com o que o turno deixou', () => {
		const raiz = raizDeTeste('x');
		escrever(raiz, 'src/videos/x/Cena.tsx', 'do agente');
		const depois = hashArquivo(join(raiz, 'src/videos/x/Cena.tsx'));
		const g = {caminho: 'src/videos/x/Cena.tsx', depois, restauro: {tipo: 'apagar' as const}};
		expect(mudouDesdeOTurno(raiz, g)).toBe(false);
		writeFileSync(join(raiz, g.caminho), 'mexeram');
		expect(mudouDesdeOTurno(raiz, g)).toBe(true);
		expect(mudouDesdeOTurno(raiz, {...g, caminho: 'src/videos/x/sumiu.tsx'})).toBe(true); // sumiu, e o turno o deixou presente
		expect(mudouDesdeOTurno(raiz, {...g, caminho: 'src/videos/x/sumiu.tsx', depois: 'ausente'})).toBe(false); // o agente apagou, e continua apagado
		mkdirSync(join(raiz, 'src/videos/x/pasta'));
		expect(mudouDesdeOTurno(raiz, {...g, caminho: 'src/videos/x/pasta'})).toBe(true); // ilegível nunca bate com um hash
	});
});
