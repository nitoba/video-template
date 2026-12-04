import {afterEach, describe, expect, it} from 'vitest';
import {agente, ATE_A_PROVA, ATE_O_COMPLETO, limparRaizes, montar, raizDeTeste, type Passo} from '../../../core/fixtures';
import {reduzir} from '../../../core';
import type {Acao, Ponte, Resposta} from '../ponte/contrato';
import {arquivosDoDisco} from './arquivos';
import {criarComandos} from './comandos';
import {comentariosDoPlayer, renderDoPlayer} from './derivados';
import {criarStore} from './store';

afterEach(limparRaizes);

/** O vídeo `x` no store, como a ponte o entregaria (snapshot com o histórico). */
function videoDe(passos: Passo[]) {
	const historico = montar(passos);
	const store = criarStore();
	store.despachar({tipo: 'snapshot', slug: 'x', estado: reduzir(historico, 'x'), historico});
	return store.ler().abertos.x!;
}

const render = (seq: number): Passo[] => [
	{tipo: 'render_feito', alcance: 'prova', artefato: {caminho: 'out/x.mp4', hash: 'ccc'}, por: agente},
	{tipo: 'item_publicado', item: `prova-${seq}`, tipoItem: 'prova', titulo: 'a prova', artefatos: [{caminho: 'out/x.mp4', hash: 'ccc'}], sessao: 's1', por: agente},
];

describe('renderDoPlayer: sem item de render no feed', () => {
	it('usa o artefato .mp4 do portão aprovado (o pi pediu a prova direto, sem rodar render)', () => {
		const v = videoDe(ATE_O_COMPLETO);
		expect(v.itens.filter((i) => i.tipoItem === 'prova' || i.tipoItem === 'render')).toEqual([]);
		expect(renderDoPlayer(v)).toEqual({caminho: 'out/x.mp4', titulo: 'Prova aprovada', hash: 'bbb', item: undefined});
	});

	it('o portão da prova que ainda espera aprovação também mostra o vídeo', () => {
		const v = videoDe([...ATE_A_PROVA, {tipo: 'portao_pedido', fase: 'prova', resumo: 'a prova', artefato: {caminho: 'out/x.mp4', hash: 'bbb'}, por: agente}]);
		expect(renderDoPlayer(v)).toMatchObject({caminho: 'out/x.mp4', titulo: 'Prova esperando aprovação'});
	});

	it('com a aprovação vencida (o arquivo mudou depois), o título diz e o hash é o do arquivo que abre', () => {
		const v = videoDe(ATE_O_COMPLETO);
		const vencido = {...v, estado: {...v.estado!, portoes: {...v.estado!.portoes, prova: {situacao: 'vencido' as const, pedido: 10, aprovado: {caminho: 'out/x.mp4', hash: 'bbb'}, atual: 'ddddeeee'}}}};
		expect(renderDoPlayer(vencido)).toMatchObject({titulo: 'Prova aprovada, mudou depois', hash: 'ddddeeee'});
	});

	it('um portão cujo artefato não é um vídeo (tratamento, telas) não vira render', () => {
		expect(renderDoPlayer(videoDe(ATE_A_PROVA))).toBeUndefined();
	});

	it('sem nada no histórico, cai em out/<slug>.mp4 se o arquivo existe, e fica sem render se não existe', () => {
		const v = videoDe(ATE_A_PROVA);
		const raiz = raizDeTeste('x', {'out/x.mp4': 'mp4'});
		expect(renderDoPlayer(v, undefined, arquivosDoDisco(raiz))).toEqual({caminho: 'out/x.mp4', titulo: 'out/x.mp4', hash: ''});
		expect(renderDoPlayer(v, undefined, arquivosDoDisco(raizDeTeste('x')))).toBeUndefined();
	});

	it('um render do feed cujo arquivo sumiu não tranca o player: vale o próximo que existe, até out/<slug>.mp4', () => {
		const v = videoDe([...ATE_A_PROVA, {tipo: 'item_publicado', item: 'prova-10', tipoItem: 'prova', titulo: 'a prova', artefatos: [{caminho: 'out/x-apagado.mp4', hash: 'ccc'}], sessao: 's1', por: agente}]);
		expect(renderDoPlayer(v, undefined, arquivosDoDisco(raizDeTeste('x', {'out/x.mp4': 'mp4'})))).toEqual({caminho: 'out/x.mp4', titulo: 'out/x.mp4', hash: ''});
		// o render do estado que sumiu também não tranca
		const doEstado = videoDe(ATE_O_COMPLETO); // o portão da prova aponta out/x.mp4
		expect(renderDoPlayer(doEstado, undefined, arquivosDoDisco(raizDeTeste('x')))).toBeUndefined();
		// o item que a pessoa abriu é o que ela pediu: abre mesmo sem arquivo (o player diz que falta)
		expect(renderDoPlayer(v, 'prova-10', arquivosDoDisco(raizDeTeste('x', {'out/x.mp4': 'mp4'})))).toMatchObject({item: 'prova-10', caminho: 'out/x-apagado.mp4'});
	});

	it('o item do feed continua mandando, e é o único que tem `item` (onde o comentário se guarda)', () => {
		const v = videoDe([...ATE_O_COMPLETO, ...render(15)]);
		expect(renderDoPlayer(v)).toMatchObject({item: 'prova-15', titulo: 'Prova · render 15', hash: 'ccc'});
	});
});

describe('comentariosDoPlayer: a conversa do ponto', () => {
	const alvo = {quadro: 126, x: 0.4, y: 0.3, marco: 'painel'};
	const base: Passo[] = [...ATE_O_COMPLETO, ...render(15), {tipo: 'comentario', item: 'prova-15', texto: 'sobe o card', alvo}]; // o comentário é o seq 17

	it('uma resposta não é um ponto novo: entra na conversa do comentário que ela responde', () => {
		const v = videoDe([...base, {tipo: 'comentario', item: 'prova-15', texto: 'e a fonte também', respondeA: 17}]);
		const [unico, ...resto] = comentariosDoPlayer(v, 'prova-15', 0);
		expect(resto).toEqual([]);
		expect(unico).toMatchObject({id: 'c17', numero: 1, quadro: 126});
		expect(unico!.mensagens.map((m) => [m.autor, m.texto])).toEqual([
			['voce', 'sobe o card'],
			['voce', 'e a fonte também'],
		]);
	});

	it('a resposta do pi à resposta (comentario_resolver) aparece na conversa, na ordem do histórico', () => {
		const v = videoDe([
			...base,
			{tipo: 'comentario', item: 'prova-15', texto: 'e a fonte também', respondeA: 17}, // 18
			{tipo: 'comentario_resolvido', comentario: 18, como: 'subi o card e troquei a fonte', por: agente}, // 19
			{tipo: 'comentario', item: 'prova-15', texto: 'mais um pouco', respondeA: 17}, // 20
		]);
		const [c] = comentariosDoPlayer(v, 'prova-15', 0);
		expect(c!.mensagens.map((m) => [m.id, m.autor, m.texto])).toEqual([
			['m17', 'voce', 'sobe o card'],
			['m18', 'voce', 'e a fonte também'],
			['r19', 'pi', 'subi o card e troquei a fonte'],
			['m20', 'voce', 'mais um pouco'],
		]);
	});

	it('com o comentário original já resolvido, a resposta não vira um ponto solto no player', () => {
		const v = videoDe([...base, {tipo: 'comentario', item: 'prova-15', texto: 'responde', respondeA: 17}, {tipo: 'comentario_resolvido', comentario: 17, como: 'feito', por: agente}]);
		expect(comentariosDoPlayer(v, 'prova-15', 0)).toEqual([]);
	});

	it('os comandos mandam o vídeo, o item e `respondeA` à ponte', () => {
		const enviadas: Acao[] = [];
		const ponte: Ponte = {enviar: async (a): Promise<Resposta> => (enviadas.push(a), {ok: true}), assinar: () => () => {}, fechar: async () => {}};
		const comandos = criarComandos(ponte, criarStore());
		comandos.comentar('video-b', 'prova-15', alvo, 'um ponto');
		comandos.comentar('video-b', 'prova-15', undefined, 'uma resposta', 17);
		comandos.desfazerVeto('video-b', 4);
		expect(enviadas).toEqual([
			{tipo: 'comentar', slug: 'video-b', item: 'prova-15', alvo, texto: 'um ponto'},
			{tipo: 'comentar', slug: 'video-b', item: 'prova-15', alvo: undefined, texto: 'uma resposta', respondeA: 17},
			{tipo: 'desfazer_veto', slug: 'video-b', veto: 4},
		]);
	});
});

describe('arquivosDoDisco: fps, quadros e marcos da timeline', () => {
	const timeline = {fps: 24, width: 1920, height: 1080, beat: 12, scenes: [{id: 'a', duration: 100}, {id: 'b', duration: 140}], marks: {inicio: 0, valor: 2.5}};

	it('lê o fps e a soma das cenas (a conta do conferir), e os marcos em segundos', () => {
		const arquivos = arquivosDoDisco(raizDeTeste('x', {'src/videos/x/timeline.json': JSON.stringify(timeline)}));
		expect(arquivos.dadosDoVideo('x')).toEqual({fps: 24, quadros: 240});
		expect(arquivos.marcas('x')).toEqual([
			{id: 'inicio', rotulo: 'inicio', tempo: 0},
			{id: 'valor', rotulo: 'valor', tempo: 1.25}, // 2,5 batidas * 12 quadros / 24 fps
		]);
	});

	it('sem timeline, ou com uma que não passa no esquema, não inventa nada', () => {
		const sem = arquivosDoDisco(raizDeTeste('x'));
		expect([sem.dadosDoVideo('x'), sem.marcas('x')]).toEqual([undefined, []]);
		const quebrada = arquivosDoDisco(raizDeTeste('x', {'src/videos/x/timeline.json': '{"fps": "rápido"}'}));
		expect([quebrada.dadosDoVideo('x'), quebrada.marcas('x')]).toEqual([undefined, []]);
	});
});
