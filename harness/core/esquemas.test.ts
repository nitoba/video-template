import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {ErroEsquema, interpretar, interpretarEvento, Narracao, Timeline} from './esquemas';
import {agente, briefing, EM, humano} from './fixtures';
import {RAIZ_PADRAO} from './historico';

const videos = readdirSync(join(RAIZ_PADRAO, 'src/videos'), {withFileTypes: true}).filter((d) => d.isDirectory());

describe('os arquivos que já existem passam nos esquemas', () => {
	const existentes = videos.flatMap((d) =>
		[
			['timeline.json', Timeline],
			['narracao.json', Narracao],
		].flatMap(([arquivo, esquema]) => {
			const caminho = join(RAIZ_PADRAO, 'src/videos', d.name, arquivo as string);
			return existsSync(caminho) ? [[`${d.name}/${arquivo}`, caminho, esquema] as const] : [];
		}),
	);

	it('há arquivos para conferir', () => expect(existentes.length).toBeGreaterThan(10));

	it.each(existentes)('%s', (_nome, caminho, esquema) => {
		expect(() => interpretar(esquema as typeof Timeline, JSON.parse(readFileSync(caminho, 'utf8')), caminho)).not.toThrow();
	});
});

describe('interpretar', () => {
	it('diz onde e qual campo está errado', () => {
		const ruim = {fps: 30, width: 1920, height: 1080, bpm: 90, beat: 'vinte', scenes: [], transitions: [], marks: {}};
		expect(() => interpretar(Timeline, ruim, 'x/timeline.json')).toThrow(ErroEsquema);
		expect(() => interpretar(Timeline, ruim, 'x/timeline.json')).toThrow(/^x\/timeline\.json: \/beat /);
	});
});

describe('interpretarEvento', () => {
	const evento = {seq: 1, em: EM, por: humano, tipo: 'video_criado', briefing: briefing()};

	it('aceita um evento válido, de humano ou de agente', () => {
		expect(interpretarEvento(evento, 'l1')).toEqual(evento);
		expect(() => interpretarEvento({...evento, por: agente}, 'l1')).not.toThrow();
	});

	it('o erro vem da variante do tipo, com o campo que está errado', () => {
		expect(() => interpretarEvento({...evento, briefing: {...briefing(), duracao: 'longa'}}, 'l1')).toThrow(/l1: \/briefing\/duracao/);
		expect(() => interpretarEvento({seq: 2, em: EM, por: humano, tipo: 'decisao'}, 'l2')).toThrow(/l2: .*texto/);
	});

	it('o orçamento do briefing é só legado: aceito (com valor ou null) e dispensável', () => {
		expect(briefing().orcamento).toBeUndefined();
		expect(() => interpretarEvento(evento, 'l1')).not.toThrow();
		expect(() => interpretarEvento({...evento, briefing: {...briefing(), orcamento: {servico: 'gemini', dolares: 10000}}}, 'l1')).not.toThrow();
		expect(() => interpretarEvento({...evento, briefing: {...briefing(), orcamento: null}}, 'l1')).not.toThrow();
		expect(() => interpretarEvento({...evento, briefing: {...briefing(), orcamento: 'muito'}}, 'l1')).toThrow(/orcamento/);
	});

	it('comentario: `respondeA` é opcional (histórico antigo segue valendo) e é o seq de outro comentário', () => {
		const comentario = {seq: 8, em: EM, por: humano, tipo: 'comentario', item: 'prova-5', texto: 'sobe o card'};
		expect(interpretarEvento(comentario, 'l8')).toEqual(comentario);
		expect(interpretarEvento({...comentario, respondeA: 6}, 'l8')).toMatchObject({respondeA: 6});
		expect(() => interpretarEvento({...comentario, respondeA: 'o primeiro'}, 'l8')).toThrow(/l8: .*respondeA/);
		expect(() => interpretarEvento({...comentario, respondeA: 0}, 'l8')).toThrow(ErroEsquema);
	});

	it('meta_encerrada diz por que a meta acabou', () => {
		const encerrada = {seq: 2, em: EM, por: humano, tipo: 'meta_encerrada', sessao: 's1', motivo: 'cancelada'};
		expect(interpretarEvento(encerrada, 'l2')).toEqual(encerrada);
		expect(() => interpretarEvento({...encerrada, motivo: 'cansei'}, 'l2')).toThrow(/l2: .*motivo/);
	});

	it('recusa tipo desconhecido, seq que não é inteiro positivo e autor sem tipo', () => {
		expect(() => interpretarEvento({...evento, tipo: 'inventado'}, 'l1')).toThrow(/tipo de evento desconhecido: "inventado"/);
		expect(() => interpretarEvento({...evento, seq: 0}, 'l1')).toThrow(ErroEsquema);
		expect(() => interpretarEvento({...evento, seq: 1.5}, 'l1')).toThrow(ErroEsquema);
		expect(() => interpretarEvento({...evento, por: {nome: 'x'}}, 'l1')).toThrow(ErroEsquema);
	});
});
