import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {agenteDoTerminal, humano as humanoDe, nomeDoHumano, sessaoId} from './autores';
import {agente, ATE_O_TRATAMENTO, escrever, gravarHistorico, humano, limparRaizes, raizDeTeste} from './fixtures';
import {carregar, ler} from './historico';
import {aprovar, listarVideos, pedidosPendentes} from './videos';
import {ehLegado} from './estado';
import {artefatoDe, lerAprovado} from './artefatos';

afterEach(limparRaizes);

describe('autores', () => {
	it('o nome do humano vem de $USER e nunca é um e-mail', () => {
		expect(nomeDoHumano({USER: 'ana'})).toBe('ana');
		expect(nomeDoHumano({USER: 'ana@empresa.com'})).toBe('ana');
		expect(nomeDoHumano({USER: ' '})).not.toContain('@');
		expect(humanoDe('bia')).toEqual({tipo: 'humano', nome: 'bia'});
	});

	it('sessaoId: a sessão do agente, ou humano:nome', () => {
		expect(sessaoId(agente)).toBe('s1');
		expect(sessaoId(agenteDoTerminal())).toBe('cli');
		expect(sessaoId(humano)).toBe('humano:Dono');
	});
});

describe('listarVideos', () => {
	it('lista os vídeos, marca o legado e quem espera aprovação, e ignora o molde', () => {
		const raiz = raizDeTeste('novo');
		escrever(raiz, 'src/videos/_modelo/timeline.json', '{}');
		mkdirSync(join(raiz, 'src/videos/antigo'), {recursive: true});
		writeFileSync(join(raiz, 'src/videos/index.ts'), '');
		escrever(raiz, 'src/videos/novo/tratamento.md', 't');
		gravarHistorico(raiz, 'novo', [...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'r', artefato: artefatoDe(raiz, 'src/videos/novo/tratamento.md'), por: agente}]);
		expect(listarVideos(raiz)).toEqual([
			{slug: 'antigo', legado: true},
			{slug: 'novo', legado: false, titulo: 'Validação', fase: 'tratamento', esperando: true, gasto: 0},
		]);
	});

	it('um histórico ilegível não derruba a lista: o vídeo aparece como ilegível, com a linha do erro', () => {
		const raiz = raizDeTeste('bom');
		gravarHistorico(raiz, 'bom', ATE_O_TRATAMENTO);
		escrever(raiz, 'src/videos/quebrado/historico.jsonl', `${readFileSync(join(raiz, 'src/videos/bom/historico.jsonl'), 'utf8')}{"seq": 99, "tipo": "custo", "valor": "antigo"}\n`);
		const lista = listarVideos(raiz);
		expect(lista.map((v) => v.slug)).toEqual(['bom', 'quebrado']);
		expect(lista[0]).toMatchObject({slug: 'bom', legado: false, fase: 'tratamento'});
		expect(lista[1]).toEqual({slug: 'quebrado', legado: false, ilegivel: true, erro: expect.stringMatching(/historico\.jsonl:\d+/)});
	});
});

describe('aprovar', () => {
	const preparar = () => {
		const raiz = raizDeTeste('x', {'src/videos/x/tratamento.md': 'versão vista'});
		const artefato = artefatoDe(raiz, 'src/videos/x/tratamento.md');
		gravarHistorico(raiz, 'x', [...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato, por: agente}]);
		return raiz;
	};

	it('anexa portao_aprovado como humano e conclui a fase', () => {
		const raiz = preparar();
		const ev = aprovar('x', 5, humano, {raiz});
		expect(ev).toMatchObject({tipo: 'portao_aprovado', pedido: 5, por: {tipo: 'humano'}});
		const e = carregar('x', raiz);
		expect(ehLegado(e) ? null : e.fase).toBe('telas');
	});

	it('ao aprovar guarda o que foi visto, para mostrar o antes quando o arquivo mudar', () => {
		const raiz = preparar();
		const {hash} = artefatoDe(raiz, 'src/videos/x/tratamento.md');
		expect(lerAprovado(raiz, 'x', hash)).toBeUndefined(); // pendente: ainda não há cópia
		aprovar('x', 5, humano, {raiz});
		escrever(raiz, 'src/videos/x/tratamento.md', 'versão nova, depois da aprovação');
		expect(lerAprovado(raiz, 'x', hash)).toBe('versão vista');
		expect(readFileSync(join(raiz, 'src/videos/x/.aprovados', hash), 'utf8')).toBe('versão vista');
	});

	it('a cópia que não bate com o hash não é devolvida', () => {
		const raiz = preparar();
		const {hash} = artefatoDe(raiz, 'src/videos/x/tratamento.md');
		aprovar('x', 5, humano, {raiz});
		escrever(raiz, `src/videos/x/.aprovados/${hash}`, 'adulterada');
		expect(lerAprovado(raiz, 'x', hash)).toBeUndefined();
	});

	it('recusa pedido que não está pendente, dizendo quais estão', () => {
		const raiz = preparar();
		expect(() => aprovar('x', 99, humano, {raiz})).toThrow(/Não há pedido pendente 99.*Pendentes: 5 \(tratamento\)/);
		aprovar('x', 5, humano, {raiz});
		expect(() => aprovar('x', 5, humano, {raiz})).toThrow(/Nenhum portão espera/);
	});

	it('a aprovação vale para o que foi visto: arquivo que mudou depois do pedido não se aprova', () => {
		const raiz = preparar();
		escrever(raiz, 'src/videos/x/tratamento.md', 'mudou depois do pedido');
		expect(() => aprovar('x', 5, humano, {raiz})).toThrow(/mudou desde o pedido 5.*portao_pedir\('tratamento'\)/);
		expect(ler('x', raiz).some((e) => e.tipo === 'portao_aprovado')).toBe(false);
	});

	it('um agente não aprova nem por aqui', () => {
		const raiz = preparar();
		expect(() => aprovar('x', 5, agente, {raiz})).toThrow(/Quem aprova é você/);
	});

	it('pedidosPendentes lista o que espera', () => {
		const raiz = preparar();
		const e = carregar('x', raiz);
		expect(ehLegado(e) ? [] : pedidosPendentes(e)).toMatchObject([{fase: 'tratamento', pedido: 5}]);
	});
});
