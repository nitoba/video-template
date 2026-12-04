import {describe, expect, it} from 'vitest';
import {reduzir} from '../../../core';
import {agendadorDeMentira, novoRoteiro} from '../dados/telas';
import {RAIZ_DO_REPOSITORIO} from '../estado/arquivos';
import type {Mensagem} from './contrato';
import {criarPonteDeRoteiro} from './roteiro';

function nova() {
	const tempo = agendadorDeMentira();
	const ponte = criarPonteDeRoteiro(novoRoteiro(), {agendar: tempo.agendar, relogio: () => 1_000_000 + tempo.agora()});
	const recebidas: Mensagem[] = [];
	ponte.assinar((m) => recebidas.push(m));
	return {ponte, tempo, recebidas};
}

describe('ponte de roteiro', () => {
	it('o histórico de todo vídeo do roteiro é válido para o reduzir do core', async () => {
		const {ponte} = nova();
		await ponte.enviar({tipo: 'listar'});
		for (const slug of Object.keys(novoRoteiro().videos)) {
			const r = await ponte.enviar({tipo: 'assinar', slug});
			expect(r.ok, slug).toBe(true);
			const eventos = ponte.historico(slug);
			if (eventos.length > 0) expect(() => reduzir(eventos, slug), slug).not.toThrow();
		}
	});

	it('assinar manda o snapshot do vídeo criado e o resto do histórico por evento, com hora', async () => {
		const {ponte, recebidas} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'validacao-atendimentos-2'});
		expect(recebidas[0]).toMatchObject({tipo: 'snapshot', estado: {seq: 1}});
		const eventos = recebidas.filter((m) => m.tipo === 'evento');
		expect(eventos.length).toBe(ponte.historico('validacao-atendimentos-2').length - 1);
		expect(eventos.at(-1)).toMatchObject({evento: {tipo: 'portao_pedido', fase: 'prova'}});
		expect(recebidas.find((m) => m.tipo === 'sessao')).toMatchObject({sessao: 's-validacao-atendimentos-2', viva: true});
	});

	it('o snapshot leva o histórico que dobrou; a mensagem volta como eco do usuário; a marca chega ao briefing do vídeo novo', async () => {
		const {ponte, recebidas} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		const snapshot = recebidas.find((m) => m.tipo === 'snapshot');
		expect(snapshot?.tipo === 'snapshot' && snapshot.historico?.map((e) => e.seq)).toEqual([1]);
		await ponte.enviar({tipo: 'mensagem', sessao: 's-reserva-de-horario', texto: 'oi', quando: 'depois'});
		expect(recebidas.find((m) => m.tipo === 'agente')).toMatchObject({ev: {tipo: 'usuario', texto: 'oi', quando: 'depois'}});
		const r = await ponte.enviar({tipo: 'video_novo', titulo: 'Cartão pet', pedido: 'p', marca: 'pectrace'});
		expect(r).toMatchObject({ok: true, slug: 'cartao-pet'});
		expect(ponte.historico('cartao-pet')[0]).toMatchObject({tipo: 'video_criado', briefing: {marca: 'pectrace'}});
	});

	it('o vídeo que não abre responde com o erro; o legado abre só para leitura', async () => {
		const roteiro = novoRoteiro();
		roteiro.videos['quebrado'] = {titulo: 'quebrado', erroAoAbrir: 'historico.jsonl, linha 42: a linha não é JSON'};
		roteiro.ordem.push('quebrado');
		const ponte = criarPonteDeRoteiro(roteiro);
		expect(await ponte.enviar({tipo: 'assinar', slug: 'quebrado'})).toEqual({ok: false, erro: 'historico.jsonl, linha 42: a linha não é JSON'});
		const recebidas: Mensagem[] = [];
		ponte.assinar((m) => recebidas.push(m));
		await ponte.enviar({tipo: 'assinar', slug: 'prova-direcao'});
		expect(recebidas).toEqual([{tipo: 'snapshot', slug: 'prova-direcao', estado: {legado: true, slug: 'prova-direcao'}}]);
		expect(await ponte.enviar({tipo: 'assinar', slug: 'nao-existe'})).toMatchObject({ok: false});
	});

	it('parar cancela o que falta tocar do turno', async () => {
		const {ponte, tempo, recebidas} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		await ponte.enviar({tipo: 'mensagem', sessao: 's-reserva-de-horario', texto: 'oi', quando: 'agora'});
		tempo.avancar(700);
		const antes = recebidas.filter((m) => m.tipo === 'agente').length;
		expect(antes).toBeGreaterThan(0);
		await ponte.enviar({tipo: 'parar', sessao: 's-reserva-de-horario'});
		tempo.avancar(60_000);
		expect(recebidas.filter((m) => m.tipo === 'agente').length).toBe(antes);
		expect(recebidas.some((m) => m.tipo === 'agente' && m.ev.tipo === 'turno_fim')).toBe(false);
	});

	it('uma mensagem "depois" espera o fim do turno; "agora" interrompe', async () => {
		const {ponte, tempo, recebidas} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		const sessao = 's-reserva-de-horario';
		await ponte.enviar({tipo: 'mensagem', sessao, texto: 'primeira', quando: 'agora'});
		tempo.avancar(300);
		await ponte.enviar({tipo: 'mensagem', sessao, texto: 'segunda', quando: 'depois'});
		tempo.avancar(120_000);
		const inicios = recebidas.filter((m) => m.tipo === 'agente' && m.ev.tipo === 'turno_inicio').length;
		const fins = recebidas.filter((m) => m.tipo === 'agente' && m.ev.tipo === 'turno_fim').length;
		expect([inicios, fins]).toEqual([2, 2]);
	});

	it('aprovar o que não está pendente é recusado; aprovar o pendente anexa o evento do humano e o pi segue', async () => {
		const {ponte, tempo, recebidas} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'validacao-atendimentos-2'});
		expect(await ponte.enviar({tipo: 'aprovar', slug: 'validacao-atendimentos-2', pedido: 3})).toMatchObject({ok: false});
		const pendente = ponte.historico('validacao-atendimentos-2').findLast((e) => e.tipo === 'portao_pedido')!;
		expect(await ponte.enviar({tipo: 'aprovar', slug: 'validacao-atendimentos-2', pedido: pendente.seq})).toMatchObject({ok: true});
		const aprovado = ponte.historico('validacao-atendimentos-2').at(-1)!;
		expect(aprovado).toMatchObject({tipo: 'portao_aprovado', pedido: pendente.seq, por: {tipo: 'humano'}});
		tempo.avancar(30_000);
		expect(ponte.historico('validacao-atendimentos-2').findLast((e) => e.tipo === 'portao_pedido')).toMatchObject({fase: 'narracao'});
		expect(recebidas.some((m) => m.tipo === 'lista')).toBe(true);
	});

	it('comentar entrega o comentário à sessão que publicou o item', async () => {
		const {ponte, tempo} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'validacao-atendimentos-2'});
		const r = await ponte.enviar({tipo: 'comentar', slug: 'validacao-atendimentos-2', item: 'prova-31', alvo: {quadro: 200, x: 0.5, y: 0.5, marco: 'painel'}, texto: 'sobe o card'});
		expect(r.ok).toBe(true);
		tempo.avancar(1000);
		const ultimos = ponte.historico('validacao-atendimentos-2').slice(-2);
		expect(ultimos.map((e) => e.tipo)).toEqual(['comentario', 'comentario_entregue']);
	});

	it('video_novo com as escolhas do diálogo: o slug que valeu, o formato e a narração no briefing', async () => {
		const {ponte} = nova();
		const r = await ponte.enviar({tipo: 'video_novo', titulo: 'Alertas por e-mail', slug: 'reel-de-alertas', pedido: 'p', estilo: 'luz', vertical: true, narracao: false});
		expect(r).toMatchObject({ok: true, slug: 'reel-de-alertas'});
		expect(ponte.historico('reel-de-alertas')[0]).toMatchObject({tipo: 'video_criado', briefing: {formato: 'vertical', narracao: false}});
		await ponte.enviar({tipo: 'video_novo', titulo: 'Padrão', pedido: 'p'});
		expect(ponte.historico('padrao')[0]).toMatchObject({briefing: {formato: 'horizontal', narracao: true}});
	});

	it('video_novo cria o vídeo, recusa slug repetido e fechar silencia a ponte', async () => {
		const {ponte, tempo, recebidas} = nova();
		const r = await ponte.enviar({tipo: 'video_novo', titulo: 'Relatório de safra', pedido: 'x'});
		expect(r).toMatchObject({ok: true, slug: 'relatorio-de-safra'});
		const lista = recebidas.findLast((m) => m.tipo === 'lista');
		expect(lista?.tipo === 'lista' && lista.videos[0]).toMatchObject({slug: 'relatorio-de-safra', fase: 'pedido'});
		expect(await ponte.enviar({tipo: 'video_novo', titulo: 'Relatório de safra', pedido: 'x'})).toMatchObject({ok: false});
		await ponte.fechar();
		const n = recebidas.length;
		tempo.avancar(60_000);
		expect(recebidas.length).toBe(n);
		expect(await ponte.enviar({tipo: 'listar'})).toMatchObject({ok: false});
	});
});

describe('ponte de roteiro: o que as Configurações mandam', () => {
	const sessaoDe = (recebidas: Mensagem[]) => recebidas.filter((m) => m.tipo === 'sessao').at(-1);

	it('o modelo padrão vale na sessão nova (e no turno dela), `padrao-do-pi` volta ao do pi, e o da ação manda mais', async () => {
		const {ponte, tempo, recebidas} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		await ponte.enviar({tipo: 'config_gravar', config: {modelo: 'claude-sonnet-5-5'}});
		await ponte.enviar({tipo: 'sessao_nova', slug: 'reserva-de-horario'});
		expect(sessaoDe(recebidas)).toMatchObject({modelo: {provedor: 'anthropic', id: 'claude-sonnet-5-5'}, viva: true});
		const sessao = sessaoDe(recebidas)!.tipo === 'sessao' ? (sessaoDe(recebidas) as Extract<Mensagem, {tipo: 'sessao'}>).sessao : '';
		await ponte.enviar({tipo: 'mensagem', sessao, texto: 'oi', quando: 'agora'});
		tempo.avancar(700);
		expect(recebidas.find((m) => m.tipo === 'agente' && m.ev.tipo === 'turno_inicio')).toMatchObject({ev: {modelo: {id: 'claude-sonnet-5-5'}}});

		const nasceu = await ponte.enviar({tipo: 'video_novo', titulo: 'Cartão pet', pedido: 'p'});
		expect(nasceu.ok).toBe(true);
		expect(sessaoDe(recebidas)).toMatchObject({modelo: {id: 'claude-sonnet-5-5'}});

		await ponte.enviar({tipo: 'config_gravar', config: {modelo: 'padrao-do-pi'}});
		await ponte.enviar({tipo: 'sessao_nova', slug: 'reserva-de-horario'});
		expect(sessaoDe(recebidas)).toMatchObject({modelo: {id: 'claude-opus-5-5'}});
		await ponte.enviar({tipo: 'sessao_nova', slug: 'reserva-de-horario', modelo: {provedor: 'anthropic', id: 'claude-haiku-5-5'}});
		expect(sessaoDe(recebidas)).toMatchObject({modelo: {id: 'claude-haiku-5-5'}});
	});

	it('meta_cancelar encerra a meta no histórico; sem meta, nada; parar também a encerra', async () => {
		const {ponte} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		const sessao = 's-reserva-de-horario';
		await ponte.enviar({tipo: 'meta_cancelar', sessao});
		expect(ponte.historico('reserva-de-horario').some((e) => e.tipo === 'meta_encerrada')).toBe(false);
		await ponte.enviar({tipo: 'meta', sessao, condicao: {tipo: 'proximo_portao'}});
		expect(reduzir(ponte.historico('reserva-de-horario') as never, 'reserva-de-horario').metas).toEqual({[sessao]: {tipo: 'proximo_portao'}});
		await ponte.enviar({tipo: 'meta_cancelar', sessao});
		expect(ponte.historico('reserva-de-horario').at(-1)).toMatchObject({tipo: 'meta_encerrada', sessao, motivo: 'cancelada', por: {tipo: 'humano'}});
		expect(reduzir(ponte.historico('reserva-de-horario') as never, 'reserva-de-horario').metas).toEqual({});

		await ponte.enviar({tipo: 'meta', sessao, condicao: {tipo: 'conferencia_limpa'}});
		await ponte.enviar({tipo: 'parar', sessao});
		expect(ponte.historico('reserva-de-horario').at(-1)).toMatchObject({tipo: 'meta_encerrada', motivo: 'cancelada'});
	});

	it('a ação meta grava `meta_definida` como humano na sessão, troca a meta anterior e recusa sessão que não existe', async () => {
		const {ponte, recebidas} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		const sessao = 's-reserva-de-horario';
		const metas = () => reduzir(ponte.historico('reserva-de-horario') as never, 'reserva-de-horario').metas;
		expect(await ponte.enviar({tipo: 'meta', sessao: 's-nao-existe', condicao: {tipo: 'proximo_portao'}})).toMatchObject({ok: false});

		expect(await ponte.enviar({tipo: 'meta', sessao, condicao: {tipo: 'conferencia_limpa'}})).toMatchObject({ok: true});
		expect(ponte.historico('reserva-de-horario').at(-1)).toMatchObject({tipo: 'meta_definida', sessao, condicao: {tipo: 'conferencia_limpa'}, por: {tipo: 'humano'}});
		expect(recebidas.filter((m) => m.tipo === 'evento').at(-1)).toMatchObject({evento: {tipo: 'meta_definida', sessao}}); // é o que acende o chip
		expect(metas()).toEqual({[sessao]: {tipo: 'conferencia_limpa'}});

		await ponte.enviar({tipo: 'meta', sessao, condicao: {tipo: 'comentarios_resolvidos', item: 'prova-31'}});
		expect(metas()).toEqual({[sessao]: {tipo: 'comentarios_resolvidos', item: 'prova-31'}});
		await ponte.enviar({tipo: 'meta_cancelar', sessao});
		expect(metas()).toEqual({});
		expect(recebidas.filter((m) => m.tipo === 'evento').at(-1)).toMatchObject({evento: {tipo: 'meta_encerrada', sessao, motivo: 'cancelada'}}); // e o que o apaga
	});

	it('o vídeo em que o pi trabalha tem meta enquanto ele anda, e ela acaba quando o portão chega', async () => {
		const {ponte, tempo} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'exportacao-em-lote'});
		tempo.avancar(1000);
		const metas = () => reduzir(ponte.historico('exportacao-em-lote') as never, 'exportacao-em-lote').metas;
		expect(metas()).toEqual({'s-exportacao-em-lote': {tipo: 'proximo_portao'}});
		tempo.avancar(30_000);
		expect(metas()).toEqual({});
	});

	it('trocar a pasta: a que não é template volta com o erro e nada muda; um template troca a raiz, reabre os vídeos e manda config e lista', async () => {
		const {ponte, recebidas} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		const antes = recebidas.length;
		expect(await ponte.enviar({tipo: 'pasta_validar', pasta: '/tmp'})).toEqual({ok: false, erro: expect.stringMatching(/Esta pasta não parece o template/)});
		expect(await ponte.enviar({tipo: 'config_gravar', config: {pastaDoTemplate: '/tmp'}})).toMatchObject({ok: false});
		expect(recebidas.length).toBe(antes);

		const raiz = RAIZ_DO_REPOSITORIO.replace(/\/$/, '');
		expect(await ponte.enviar({tipo: 'pasta_validar', pasta: raiz})).toEqual({ok: true});
		expect(await ponte.enviar({tipo: 'config_gravar', config: {pastaDoTemplate: `${raiz}/`}})).toEqual({ok: true});
		expect(recebidas.slice(antes).map((m) => m.tipo)).toEqual(['config', 'lista']);
		expect(recebidas.at(-2)).toMatchObject({config: {pastaDoTemplate: raiz}, raiz});
		// Os vídeos abrem de novo do zero: o snapshot chega outra vez.
		const snapshots = recebidas.filter((m) => m.tipo === 'snapshot').length;
		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		expect(recebidas.filter((m) => m.tipo === 'snapshot').length).toBe(snapshots + 1);
	});

	it('config diz se o estudio.json existe: sem ele é o primeiro uso, e gravar o cria', async () => {
		const tempo = agendadorDeMentira();
		const ponte = criarPonteDeRoteiro(novoRoteiro(), {agendar: tempo.agendar, configuracao: {primeiroUso: {concluido: false}}});
		const recebidas: Mensagem[] = [];
		ponte.assinar((m) => recebidas.push(m));
		await ponte.enviar({tipo: 'config_ler'});
		expect(recebidas.at(-1)).toMatchObject({tipo: 'config', arquivoExiste: false, config: {primeiroUso: {concluido: false}}});
		await ponte.enviar({tipo: 'config_gravar', config: {modelo: 'claude-opus-5-5', primeiroUso: {concluido: true}}});
		expect(recebidas.at(-1)).toMatchObject({tipo: 'config', arquivoExiste: true, config: {primeiroUso: {concluido: true}}});
	});

	it('uma sessão de papel roda ao lado da conversa: id própria, a sessão do vídeo intacta, e termina sozinha; fora da fase do papel é erro', async () => {
		const {ponte, tempo, recebidas} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'validacao-atendimentos-2'});
		tempo.avancar(300_000);
		const antes = recebidas.length;
		const r = await ponte.enviar({tipo: 'sessao_nova', slug: 'validacao-atendimentos-2', papel: 'revisor'});
		expect(r).toMatchObject({ok: true, slug: 'validacao-atendimentos-2', sessao: expect.stringMatching(/^papel-revisor-/)});
		tempo.avancar(10_000);
		const novas = recebidas.slice(antes);
		const sessoes = novas.filter((m) => m.tipo === 'sessao').map((m) => (m.tipo === 'sessao' ? [m.sessao, m.papel, m.viva] : []));
		expect(sessoes).toEqual([[r.ok ? r.sessao : '', 'revisor', true], [r.ok ? r.sessao : '', 'revisor', false]]);
		expect(novas.some((m) => m.tipo === 'agente' && m.sessao === 's-validacao-atendimentos-2')).toBe(false);
		expect(novas.filter((m) => m.tipo === 'agente').map((m) => (m.tipo === 'agente' ? m.ev.tipo : ''))).toEqual(['turno_inicio', 'ferramenta_inicio', 'ferramenta_fim', 'texto', 'turno_fim']);
		// A sessão do vídeo continua a mesma e recebe mensagens como antes.
		expect((await ponte.enviar({tipo: 'mensagem', sessao: 's-validacao-atendimentos-2', texto: 'oi', quando: 'agora'})).ok).toBe(true);

		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		expect(await ponte.enviar({tipo: 'sessao_nova', slug: 'reserva-de-horario', papel: 'revisor'})).toMatchObject({ok: false, erro: expect.stringMatching(/só roda nas fases prova, completo/)});
		expect(await ponte.enviar({tipo: 'sessao_nova', slug: 'validacao-atendimentos-2', papel: 'inexistente'})).toMatchObject({ok: false});
	});

	it('arquivos_listar responde com os arquivos do vídeo, no mesmo lugar em que um vídeo de verdade os tem, e recusa o que não existe', async () => {
		const {ponte} = nova();
		const r = await ponte.enviar({tipo: 'arquivos_listar', slug: 'reserva-de-horario'});
		expect(r).toMatchObject({ok: true, slug: 'reserva-de-horario'});
		const arquivos = r.ok ? r.arquivos ?? [] : [];
		expect(arquivos).toContain('src/videos/reserva-de-horario/tratamento.md');
		expect(arquivos.some((a) => a.startsWith('public/reserva-de-horario/'))).toBe(true);
		expect(await ponte.enviar({tipo: 'arquivos_listar', slug: 'nao-existe'})).toEqual({ok: false, erro: 'não há vídeo nao-existe'});
	});

	it('uma ação que o roteiro recusa volta com ok: false e a frase dele (é o que a faixa de erro mostra)', async () => {
		const {ponte} = nova();
		await ponte.enviar({tipo: 'assinar', slug: 'reserva-de-horario'});
		expect(await ponte.enviar({tipo: 'sessao_nova', slug: 'reserva-de-horario', papel: 'revisor'})).toMatchObject({ok: false, erro: expect.stringContaining('só roda nas fases prova, completo')});
		expect(await ponte.enviar({tipo: 'aprovar', slug: 'reserva-de-horario', pedido: 99})).toEqual({ok: false, erro: 'não há pedido 99'});
		expect(await ponte.enviar({tipo: 'meta', sessao: 'sem-sessao', condicao: {tipo: 'proximo_portao'}})).toEqual({ok: false, erro: 'não há sessão sem-sessao'});
	});

	it('`recusar` faz o roteiro responder com erro a uma ação, sem tocar o resto', async () => {
		const tempo = agendadorDeMentira();
		const ponte = criarPonteDeRoteiro(novoRoteiro(), {agendar: tempo.agendar, relogio: () => 1_000_000 + tempo.agora(), recusar: {aprovar: 'Recusada de propósito.'}});
		expect(await ponte.enviar({tipo: 'aprovar', slug: 'validacao-atendimentos-2', pedido: 1})).toEqual({ok: false, erro: 'Recusada de propósito.'});
		expect(await ponte.enviar({tipo: 'listar'})).toEqual({ok: true});
	});
});
