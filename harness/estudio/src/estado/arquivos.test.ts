import {afterEach, describe, expect, it} from 'vitest';
import {aprovar, artefatoDe} from '../../../core';
import {agente, ATE_O_TRATAMENTO, escrever, gravarHistorico, humano, limparRaizes, raizDeTeste} from '../../../core/fixtures';
import {arquivosDoDisco, marcasDoTemplate, RAIZ_DO_REPOSITORIO} from './arquivos';

afterEach(limparRaizes);

describe('arquivosDoDisco', () => {
	it('`antes` devolve o que a aprovação viu (a cópia do core), e nada para um hash que não foi aprovado', () => {
		const raiz = raizDeTeste('x', {'src/videos/x/tratamento.md': 'versão vista'});
		const artefato = artefatoDe(raiz, 'src/videos/x/tratamento.md');
		gravarHistorico(raiz, 'x', [...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato, por: agente}]);
		aprovar('x', 5, humano, {raiz});
		escrever(raiz, 'src/videos/x/tratamento.md', 'versão nova');
		const arquivos = arquivosDoDisco(raiz);
		expect(arquivos.antes('src/videos/x/tratamento.md', artefato.hash)).toBe('versão vista');
		expect(arquivos.texto('src/videos/x/tratamento.md')).toBe('versão nova');
		expect(arquivos.antes('src/videos/x/tratamento.md', 'f'.repeat(64))).toBeUndefined();
		expect(arquivos.antes('out/x.mp4', artefato.hash)).toBe('versão vista'); // o hash basta, em qualquer vídeo
	});

	it('as marcas vêm de src/brands/index.ts, como o `bun run novo` as lê', () => {
		expect(marcasDoTemplate(RAIZ_DO_REPOSITORIO)).toEqual(expect.arrayContaining(['agrotrace', 'pectrace']));
		expect(marcasDoTemplate('/nao/existe')).toEqual([]);
	});
});
