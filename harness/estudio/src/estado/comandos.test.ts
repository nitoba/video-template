import {describe, expect, it} from 'vitest';
import type {Acao, Mensagem, Ponte, Resposta} from '../ponte/contrato';
import {criarComandos, tituloDaFalha} from './comandos';
import {criarStore} from './store';
import {ATE_O_TRATAMENTO, montar} from '../../../core/fixtures';
import {reduzir} from '../../../core/estado';

/** Uma ponte que responde o que o teste manda e guarda o que recebeu. */
function ponteDe(responder: (a: Acao) => Resposta | Promise<Resposta>) {
	const enviadas: Acao[] = [];
	const ponte: Ponte = {
		async enviar(a) {
			enviadas.push(a);
			return responder(a);
		},
		assinar: () => () => {},
		fechar: async () => {},
	};
	return {ponte, enviadas};
}
const noPassado = () => new Promise((ok) => setTimeout(ok, 0));

describe('comandos: o erro que a ponte devolve chega à pessoa', () => {
	it('uma ação recusada põe a mensagem da ponte, como veio, na faixa de erro, com o que não deu', async () => {
		const store = criarStore();
		const {ponte} = ponteDe(() => ({ok: false, erro: 'O pedido 7 não está pendente.'}));
		criarComandos(ponte, store).aprovar('v', 7);
		await noPassado();
		expect(store.ler().falha).toEqual({titulo: 'Não deu para aprovar', texto: 'O pedido 7 não está pendente.'});
	});

	it.each<[string, (c: ReturnType<typeof criarComandos>) => void, string]>([
		['pedirRevisao', (c) => c.pedirRevisao('v'), 'Não deu para pedir a revisão'],
		['comentar', (c) => c.comentar('v', 'item', undefined, 'oi'), 'Não deu para comentar'],
		['pedirMudanca', (c) => c.pedirMudanca('v', 3, 'troca'), 'Não deu para pedir a mudança'],
	])('%s recusado vira "%s"', async (_nome, rodar, titulo) => {
		const store = criarStore();
		rodar(criarComandos(ponteDe(() => ({ok: false, erro: 'motivo da ponte'})).ponte, store));
		await noPassado();
		expect(store.ler().falha).toEqual({titulo, texto: 'motivo da ponte'});
	});

	it('o erro de uma meta sem sessão e o de uma sessão nova que não abre também aparecem', async () => {
		const store = criarStore();
		store.despachar({tipo: 'sessao', slug: 'v', sessao: 's1', modelo: {provedor: 'anthropic', id: 'm'}, viva: true} satisfies Mensagem);
		const c = criarComandos(ponteDe(() => ({ok: false, erro: 'não há sessão s1'})).ponte, store);
		c.definirMeta('v', {tipo: 'proximo_portao'});
		await noPassado();
		expect(store.ler().falha).toEqual({titulo: 'Não deu para definir a meta', texto: 'não há sessão s1'});

		const outro = criarStore();
		criarComandos(ponteDe(() => ({ok: false, erro: 'o pi não abriu'})).ponte, outro).enviar('v', 'oi');
		await noPassado();
		expect(outro.ler().falha).toEqual({titulo: 'Não deu para abrir a sessão do pi', texto: 'o pi não abriu'});
	});

	it('uma ponte que lança no lugar de responder também vira falha, em vez de uma promessa rejeitada solta', async () => {
		const store = criarStore();
		const ponte: Ponte = {enviar: () => Promise.reject(new Error('a ponte caiu')), assinar: () => () => {}, fechar: async () => {}};
		criarComandos(ponte, store).aprovar('v', 1);
		await noPassado();
		expect(store.ler().falha).toEqual({titulo: 'Não deu para aprovar', texto: 'a ponte caiu'});
	});

	it('aprovar e pedirMudanca devolvem a resposta, para o cartão da parada voltar a esperar quando a ponte recusa', async () => {
		const c = criarComandos(ponteDe(() => ({ok: false, erro: 'vencido'})).ponte, criarStore());
		expect(await c.aprovar('v', 1)).toEqual({ok: false, erro: 'vencido'});
		expect(await c.pedirMudanca('v', 1, 'troca')).toEqual({ok: false, erro: 'vencido'});
	});

	it('a resposta que deu certo não mexe na faixa', async () => {
		const store = criarStore();
		const {ponte, enviadas} = ponteDe(() => ({ok: true}));
		criarComandos(ponte, store).aprovar('v', 7);
		await noPassado();
		expect(enviadas).toEqual([{tipo: 'aprovar', slug: 'v', pedido: 7}]);
		expect(store.ler().falha).toBeUndefined();
	});

	it('a faixa fica até ser dispensada, e a falha seguinte a substitui', async () => {
		const store = criarStore();
		const c = criarComandos(ponteDe((a) => ({ok: false, erro: `recusou ${a.tipo}`})).ponte, store);
		c.aprovar('v', 1);
		await noPassado();
		c.pedirRevisao('v');
		await noPassado();
		expect(store.ler().falha).toEqual({titulo: 'Não deu para pedir a revisão', texto: 'recusou sessao_nova'});
		c.dispensarFalha();
		expect(store.ler().falha).toBeUndefined();
	});

	it('criarVideo manda as escolhas do diálogo tipadas (slug, estilo, formato, narração), e o texto do pedido só as repete', async () => {
		const {ponte, enviadas} = ponteDe(() => ({ok: true, slug: 'reel', sessao: 's1'}));
		const r = await criarComandos(ponte, criarStore()).criarVideo({titulo: 'Reel de alertas', slug: 'reel', marca: 'pectrace', estilo: 'luz', vertical: true, narracao: false});
		expect(r).toMatchObject({ok: true, slug: 'reel'});
		expect(enviadas).toEqual([
			{
				tipo: 'video_novo',
				titulo: 'Reel de alertas',
				slug: 'reel',
				marca: 'pectrace',
				estilo: 'luz',
				vertical: true,
				narracao: false,
				pedido: 'Novo vídeo: Reel de alertas (marca pectrace, estilo luz, vertical, sem narração)',
			},
			{tipo: 'assinar', slug: 'reel'},
		]);
	});

	it('criarVideo assina o vídeo novo mesmo quando a sessão já mandou eventos dele antes da resposta (senão a fase e o chat ficam parados)', async () => {
		const store = criarStore();
		const {ponte, enviadas} = ponteDe((a) => {
			if (a.tipo !== 'video_novo') return {ok: true};
			// a ponte real abre a sessão e começa o turno antes de responder: o vídeo já existe no modelo, sem snapshot
			store.despachar({tipo: 'sessao', slug: 'reel', sessao: 's1', modelo: {provedor: 'anthropic', id: 'claude-opus-5-5'}, viva: true} as Mensagem);
			return {ok: true, slug: 'reel', sessao: 's1'};
		});
		await criarComandos(ponte, store).criarVideo({titulo: 'Reel', slug: 'reel', marca: 'pectrace', estilo: 'papel', vertical: false, narracao: true});
		expect(store.ler().abertos.reel).toBeDefined();
		expect(enviadas.at(-1)).toEqual({tipo: 'assinar', slug: 'reel'});
	});

	it('toda ação do contrato tem um título de falha (não sobra "undefined" na faixa)', () => {
		const acoes: Acao[] = [
			{tipo: 'listar'},
			{tipo: 'assinar', slug: 'v'},
			{tipo: 'video_novo', pedido: 'p', titulo: 't'},
			{tipo: 'sessao_nova', slug: 'v'},
			{tipo: 'trocar_modelo', sessao: 's', modelo: {provedor: 'a', id: 'b'}},
			{tipo: 'mensagem', sessao: 's', texto: 't', quando: 'agora'},
			{tipo: 'comentar', slug: 'v', item: 'i', texto: 't'},
			{tipo: 'aprovar', slug: 'v', pedido: 1},
			{tipo: 'pedir_mudanca', slug: 'v', pedido: 1, texto: 't'},
			{tipo: 'meta', sessao: 's', condicao: {tipo: 'proximo_portao'}},
			{tipo: 'meta_cancelar', sessao: 's'},
			{tipo: 'arquivos_listar', slug: 'v'},
			{tipo: 'parar', sessao: 's'},
			{tipo: 'desfazer_veto', slug: 'v', veto: 1},
			{tipo: 'config_ler'},
			{tipo: 'pasta_validar', pasta: '/x'},
			{tipo: 'config_gravar', config: {}},
		];
		for (const a of acoes) expect(tituloDaFalha(a), a.tipo).toMatch(/^(Não deu|A mensagem)/);
	});
});

describe('comandos: os arquivos do menu "@"', () => {
	it('listarArquivos guarda a lista da ponte no vídeo aberto', async () => {
		const store = criarStore();
		store.despachar({tipo: 'local_carregando', slug: 'v'});
		const {ponte, enviadas} = ponteDe(() => ({ok: true, slug: 'v', arquivos: ['src/videos/v/tratamento.md', 'public/v/telas/lista.png']}));
		criarComandos(ponte, store).listarArquivos('v');
		await noPassado();
		expect(enviadas).toEqual([{tipo: 'arquivos_listar', slug: 'v'}]);
		expect(store.ler().abertos.v!.arquivos).toEqual(['src/videos/v/tratamento.md', 'public/v/telas/lista.png']);
	});

	it('uma lista igual à que já está no modelo não redesenha nada; uma resposta de vídeo fechado não o cria', async () => {
		const store = criarStore();
		store.despachar({tipo: 'local_carregando', slug: 'v'});
		store.despachar({tipo: 'local_arquivos', slug: 'v', arquivos: ['a']});
		const antes = store.ler();
		store.despachar({tipo: 'local_arquivos', slug: 'v', arquivos: ['a']});
		expect(store.ler()).toBe(antes);
		store.despachar({tipo: 'local_arquivos', slug: 'fora', arquivos: ['a']});
		expect(store.ler().abertos.fora).toBeUndefined();
	});

	it('se a ponte recusa a listagem, o erro aparece e o vídeo fica sem lista', async () => {
		const store = criarStore();
		store.despachar({tipo: 'local_carregando', slug: 'v'});
		criarComandos(ponteDe(() => ({ok: false, erro: 'Não há o vídeo v em src/videos/.'})).ponte, store).listarArquivos('v');
		await noPassado();
		expect(store.ler().falha).toEqual({titulo: 'Não deu para listar os arquivos do vídeo', texto: 'Não há o vídeo v em src/videos/.'});
		expect(store.ler().abertos.v!.arquivos).toBeUndefined();
	});
});

describe('comandos: desfazer e manter um veto', () => {
	// O vídeo v com o histórico até o tratamento e um veto da auditoria (seq 9) depois.
	const historico = montar([...ATE_O_TRATAMENTO, {tipo: 'decisao', texto: 'a'}, {tipo: 'decisao', texto: 'b'}, {tipo: 'decisao', texto: 'c'}, {tipo: 'decisao', texto: 'd'}, {tipo: 'veto', sessao: 's1', ferramenta: 'auditoria', motivo: 'src/videos/v/Cena.tsx: não', camada: 'auditoria'}, {tipo: 'veto', sessao: 's1', ferramenta: 'auditoria', motivo: 'src/videos/v/Cena.tsx: não', camada: 'auditoria'}]);
	const eventoDeVeto = historico.find((e) => e.seq === 9)!;
	const snapshotMinimo = reduzir(historico, 'v');
	const dispensado = (store: ReturnType<typeof criarStore>) => store.ler().abertos.v?.vetos.find((x) => x.veto === 9)?.dispensado;

	it('o aviso só sai depois que a ponte desfez; se ela recusa, ele fica e a faixa diz por quê', async () => {
		const store = criarStore();
		store.despachar({tipo: 'snapshot', slug: 'v', estado: snapshotMinimo, historico: [eventoDeVeto], desfaziveis: [9]});
		expect(dispensado(store)).toBe(false);

		const recusa = ponteDe(() => ({ok: false, erro: 'src/videos/v/Cena.tsx mudou depois do turno do veto 9'}));
		await criarComandos(recusa.ponte, store).desfazerVeto('v', 9);
		expect(dispensado(store)).toBe(false);
		expect(store.ler().falha).toMatchObject({titulo: 'Não deu para desfazer'});

		const aceita = ponteDe(() => ({ok: true}));
		await criarComandos(aceita.ponte, store).desfazerVeto('v', 9);
		expect(dispensado(store)).toBe(true);
	});

	it('manter é uma escolha: a ponte esquece o "antes" e só então o aviso sai; se ela recusar, o aviso fica', async () => {
		const store = criarStore();
		store.despachar({tipo: 'snapshot', slug: 'v', estado: snapshotMinimo, historico: [eventoDeVeto], desfaziveis: [9]});
		const recusa = ponteDe(() => ({ok: false, erro: 'não deu para gravar'}));
		await criarComandos(recusa.ponte, store).dispensarVeto('v', 9);
		expect(dispensado(store)).toBe(false);

		const {ponte, enviadas} = ponteDe(() => ({ok: true}));
		await criarComandos(ponte, store).dispensarVeto('v', 9);
		expect(dispensado(store)).toBe(true);
		expect(enviadas).toEqual([{tipo: 'veto_manter', slug: 'v', veto: 9}]);
	});

	it('depois de reiniciar, o snapshot devolve com o botão só os vetos que ainda se desfazem', () => {
		const store = criarStore();
		store.despachar({tipo: 'snapshot', slug: 'v', estado: snapshotMinimo, historico, desfaziveis: [9]});
		expect(store.ler().abertos.v?.vetos.map((x) => [x.veto, x.dispensado])).toEqual([[9, false], [10, true]]);
	});
});
