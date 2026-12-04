/**
 * A ponte com o pi-acp e o pi de verdade, e um provedor HTTP local no lugar do modelo: nenhum modelo pago, nenhuma Gemini API.
 * Precisa do `pi` no PATH; sem ele, os testes são pulados.
 */
import {spawnSync} from 'node:child_process';
import {mkdirSync, readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {ATE_A_PROVA, ATE_O_TRATAMENTO, escrever, gravarHistorico, humano, limparRaizes, raizDeTeste, type Passo} from '../../../core/fixtures';
import {criarComandos} from '../estado/comandos';
import {sessaoAtivaDe} from '../estado/derivados';
import {criarStore} from '../estado/store';
import {gravarConfiguracoes} from './configuracao';
import type {ConfiguracoesDoEstudio, Mensagem, Ponte} from './contrato';
import {comRenderDaProva, iniciarProvedorFalso, MODELO_FALSO, pastasDeTeste, prepararPi, type Roteiro} from './apoio-de-teste';
import {executorDoPi} from './executor-do-pi';
import {criarPonteReal} from './ponte-real';
import {adaptadorReal} from './sessao-acp';

const PI = spawnSync('sh', ['-c', 'command -v pi'], {encoding: 'utf8'}).stdout.trim();
const EXTENSAO = join(import.meta.dirname, '..', '..', '..', 'pi', 'index.ts');

const limpezas: (() => Promise<void> | void)[] = [];
afterEach(async () => {
	while (limpezas.length) await limpezas.pop()!();
	limparRaizes();
});

/** Os processos vivos que nasceram com o diretório de agente deste teste no ambiente: o pi-acp e o pi dele. */
function processosDoAgente(agente: string): string[] {
	return readdirSync('/proc')
		.filter((p) => /^\d+$/.test(p))
		.flatMap((p) => {
			try {
				if (!readFileSync(`/proc/${p}/environ`, 'utf8').includes(`PI_CODING_AGENT_DIR=${agente}`)) return [];
				if (readFileSync(`/proc/${p}/stat`, 'utf8').includes(') Z')) return []; // zumbi: já morreu
				return [`${p} ${readFileSync(`/proc/${p}/cmdline`, 'utf8').replaceAll('\0', ' ').slice(0, 90)}`];
			} catch {
				return [];
			}
		});
}

/** `gravado` sai do `estudio.json` do teste e a ponte nasce sem `modeloPadrao`: é o caminho das Configurações. Sem ele, o modelo falso vem pela opção. */
async function montar(roteiro: Roteiro, slugs = ['x'], gravado?: Partial<ConfiguracoesDoEstudio>, historico: Passo[] = ATE_O_TRATAMENTO) {
	const provedor = await iniciarProvedorFalso(roteiro);
	const pi = prepararPi(provedor.porta);
	const raiz = raizDeTeste(slugs[0]!, {'src/videos/x/lido.txt': 'linha um\nlinha dois\n', ...comRenderDaProva([]).arquivos});
	for (const slug of slugs) {
		mkdirSync(join(raiz, 'src', 'videos', slug), {recursive: true});
		gravarHistorico(raiz, slug, historico);
	}
	// Os papéis rodam como `pi -p` pelo executor, que recebe aqui o ambiente do pi de teste (o provedor falso, sem credencial).
	escrever(raiz, 'harness/papeis/revisor.md', readFileSync(join(import.meta.dirname, '..', '..', '..', 'papeis', 'revisor.md'), 'utf8'));
	escrever(raiz, 'harness/pi/index.ts', `export {default} from ${JSON.stringify(EXTENSAO)};\n`);
	for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'inicio']]) spawnSync('git', args, {cwd: raiz});
	const pastas = pastasDeTeste();
	if (gravado) gravarConfiguracoes(join(pastas.configuracao, 'estudio.json'), gravado);
	const ponte = criarPonteReal({
		raiz,
		env: pi.env,
		executar: (comando, args, o) => executorDoPi(comando, args, {...o, env: {...o.env, ...pi.env}}),
		...(!gravado && {modeloPadrao: MODELO_FALSO}),
		pastas,
		criarAdaptador: adaptadorReal({extensao: EXTENSAO, extras: {PI_BIN: PI}, pastaDasSessoes: join(pi.base, 'sessoes')}),
		humano,
	});
	const msgs: Mensagem[] = [];
	ponte.assinar((m) => msgs.push(m));
	limpezas.push(async () => {
		await ponte.fechar();
		await provedor.parar();
		pi.limpar();
	});
	return {raiz, ponte, msgs, provedor, pi, pastas, agente: (sessao: string) => msgs.flatMap((m) => (m.tipo === 'agente' && m.sessao === sessao ? [m.ev] : []))};
}

const ultimaMensagem = (r: {mensagens: unknown[]}) => JSON.stringify(r.mensagens.at(-1));

const ate = async (condicao: () => boolean, ms: number) => {
	const limite = Date.now() + ms;
	while (!condicao()) {
		if (Date.now() > limite) throw new Error('a condição não valeu a tempo');
		await new Promise((ok) => setTimeout(ok, 25));
	}
};

describe.skipIf(!PI)('a ponte com o pi-acp de verdade', () => {
	it('abre a sessão, manda uma mensagem e recebe texto e uma chamada de ferramenta normalizados; ao fechar não sobra processo', async () => {
		const w = await montar((r) => (ultimaMensagem(r).includes('leia') && r.passo === 0 ? {ferramenta: {nome: 'read', args: {path: join('src', 'videos', 'x', 'lido.txt')}}} : {texto: 'resposta fixa do provedor'}));
		const nova = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(nova.ok).toBe(true);
		const sessao = nova.ok ? nova.sessao! : '';
		expect(w.msgs.find((m) => m.tipo === 'sessao')).toMatchObject({slug: 'x', sessao, modelo: MODELO_FALSO, viva: true});
		expect(processosDoAgente(w.pi.agente).length).toBeGreaterThan(0);

		await w.ponte.enviar({tipo: 'mensagem', sessao, texto: 'leia o arquivo', quando: 'agora'});
		await ate(() => w.agente(sessao).some((e) => e.tipo === 'turno_fim'), 30_000);

		const ev = w.agente(sessao);
		expect(ev[0]).toMatchObject({tipo: 'usuario'});
		expect(ev[1]).toEqual({tipo: 'turno_inicio', modelo: MODELO_FALSO});
		expect(ev.find((e) => e.tipo === 'ferramenta_inicio')).toMatchObject({nome: 'read', args: {path: 'src/videos/x/lido.txt'}});
		expect(ev.find((e) => e.tipo === 'ferramenta_fim')).toMatchObject({ok: true, resumo: 'linha um\nlinha dois'});
		expect(ev.filter((e) => e.tipo === 'texto').map((e) => (e.tipo === 'texto' ? e.delta : '')).join('')).toBe('resposta fixa do provedor');
		expect(ev.some((e) => e.tipo === 'contexto')).toBe(true);
		expect(ev.at(-1)).toEqual({tipo: 'turno_fim'});
		expect(w.provedor.requisicoes).toHaveLength(2); // a ida que pediu a ferramenta e a volta com o resultado

		await w.ponte.fechar();
		await ate(() => processosDoAgente(w.pi.agente).length === 0, 8000);
		expect(processosDoAgente(w.pi.agente)).toEqual([]);
	}, 60_000);

	it('parar corta o turno que está no meio, e fechar não deixa processo', async () => {
		const w = await montar((r) => (ultimaMensagem(r).includes('lento') ? {atrasoMs: 20_000, texto: 'tarde demais'} : {texto: 'ok'}));
		const nova = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const sessao = nova.ok ? nova.sessao! : '';
		await w.ponte.enviar({tipo: 'mensagem', sessao, texto: 'faça algo lento', quando: 'agora'});
		await ate(() => w.provedor.requisicoes.length === 1, 30_000);
		const t0 = Date.now();
		expect(await w.ponte.enviar({tipo: 'parar', sessao})).toMatchObject({ok: true});
		await ate(() => w.agente(sessao).some((e) => e.tipo === 'turno_fim'), 15_000);
		expect(Date.now() - t0).toBeLessThan(12_000);
		expect(w.agente(sessao).filter((e) => e.tipo === 'texto')).toEqual([]);

		await w.ponte.fechar();
		await ate(() => processosDoAgente(w.pi.agente).length === 0, 8000);
		expect(processosDoAgente(w.pi.agente)).toEqual([]);
	}, 60_000);

	it('duas sessões de vídeos diferentes vivem lado a lado: abrir a segunda não mata o turno da primeira', async () => {
		const w = await montar((r) => (ultimaMensagem(r).includes('devagar') ? {atrasoMs: 2500, texto: 'terminei a primeira'} : {texto: 'terminei a segunda'}), ['x', 'y']);
		const a = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const sa = a.ok ? a.sessao! : '';
		await w.ponte.enviar({tipo: 'mensagem', sessao: sa, texto: 'vá devagar', quando: 'agora'});
		await ate(() => w.provedor.requisicoes.length === 1, 30_000);
		const b = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'y'});
		const sb = b.ok ? b.sessao! : '';
		expect(sb).not.toBe(sa);
		await w.ponte.enviar({tipo: 'mensagem', sessao: sb, texto: 'rápido', quando: 'agora'});
		await ate(() => w.agente(sa).some((e) => e.tipo === 'turno_fim') && w.agente(sb).some((e) => e.tipo === 'turno_fim'), 30_000);
		const texto = (s: string) => w.agente(s).flatMap((e) => (e.tipo === 'texto' ? [e.delta] : [])).join('');
		expect(texto(sa)).toBe('terminei a primeira');
		expect(texto(sb)).toBe('terminei a segunda');
		expect(w.agente(sa).some((e) => e.tipo === 'erro')).toBe(false);

		await w.ponte.fechar();
		await ate(() => processosDoAgente(w.pi.agente).length === 0, 8000);
		expect(processosDoAgente(w.pi.agente)).toEqual([]);
	}, 90_000);

	it('o pi vê o vídeo da sessão: a extensão do harness carregou e a sessão foi semeada com o slug', async () => {
		// `video_estado` num vídeo que a extensão (que lê a raiz do repositório de verdade, não a do teste) não conhece
		// responde que ele não existe, citando o slug: a resposta só existe se o slug da sessão chegou ao pi.
		const w = await montar((r) => (r.passo === 0 ? {ferramenta: {nome: 'video_estado', args: {}}} : {texto: 'li'}), ['video-que-nao-existe-no-repo']);
		const nova = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'video-que-nao-existe-no-repo'});
		const sessao = nova.ok ? nova.sessao! : '';
		await w.ponte.enviar({tipo: 'mensagem', sessao, texto: 'veja o estado', quando: 'agora'});
		await ate(() => w.agente(sessao).some((e) => e.tipo === 'turno_fim'), 30_000);
		expect(w.agente(sessao).find((e) => e.tipo === 'ferramenta_fim')).toMatchObject({ok: false, resumo: expect.stringMatching(/"video-que-nao-existe-no-repo" não existe/)});
	}, 60_000);

	it('o modelo e o raciocínio das Configurações chegam ao pi: o pedido ao provedor leva o modelo gravado e o nível de raciocínio (baixo, médio, alto)', async () => {
		const w = await montar(() => ({texto: 'pensei'}), ['x'], {modelo: 'roteiro/pensa', raciocinio: 'alto'});
		const nova = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const sessao = nova.ok ? nova.sessao! : '';
		expect(w.msgs.find((m) => m.tipo === 'sessao')).toMatchObject({sessao, modelo: {provedor: 'roteiro', id: 'pensa'}, viva: true});
		await w.ponte.enviar({tipo: 'mensagem', sessao, texto: 'pense', quando: 'agora'});
		await ate(() => w.agente(sessao).some((e) => e.tipo === 'turno_fim'), 30_000);
		expect(w.provedor.requisicoes[0]!.corpo).toMatchObject({model: 'pensa', reasoning_effort: 'high'});

		// Mudar nas Configurações vale na sessão seguinte, com a ponte no ar: o mesmo modelo, agora no nível baixo.
		await w.ponte.fechar();
		const w2 = await montar(() => ({texto: 'pensei'}), ['x'], {modelo: 'roteiro/pensa', raciocinio: 'baixo'});
		const n2 = await w2.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const s2 = n2.ok ? n2.sessao! : '';
		await w2.ponte.enviar({tipo: 'mensagem', sessao: s2, texto: 'pense', quando: 'agora'});
		await ate(() => w2.agente(s2).some((e) => e.tipo === 'turno_fim'), 30_000);
		expect(w2.provedor.requisicoes[0]!.corpo).toMatchObject({model: 'pensa', reasoning_effort: 'low'});
	}, 120_000);

	it('um modelo que não raciocina abre a sessão normalmente: o nível pedido não existe nele e fica de fora', async () => {
		const w = await montar(() => ({texto: 'ok'}), ['x'], {modelo: 'roteiro/fixo', raciocinio: 'alto'});
		const nova = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(nova.ok).toBe(true);
		const sessao = nova.ok ? nova.sessao! : '';
		await w.ponte.enviar({tipo: 'mensagem', sessao, texto: 'oi', quando: 'agora'});
		await ate(() => w.agente(sessao).some((e) => e.tipo === 'turno_fim'), 30_000);
		expect(w.provedor.requisicoes[0]!.corpo).toMatchObject({model: 'fixo'});
		expect(w.provedor.requisicoes[0]!.corpo).not.toHaveProperty('reasoning_effort');
		expect(w.agente(sessao).some((e) => e.tipo === 'erro')).toBe(false);
	}, 60_000);

	it('Pedir revisão abre a sessão do revisor e não manda texto ao pi: a sessão da conversa continua livre e o turno seguinte fecha', async () => {
		// O revisor roda como `pi -p` com o provedor falso. A extensão carregada lê a raiz do repositório de verdade, onde o vídeo `x`
		// não existe: o revisor não consegue gravar o item `revisao`, então aqui só vale o que se observa de graça (a sessão do papel
		// nasce, trabalha e termina; a conversa nunca vê "/revisar"). O item `revisao` tem o teste dele em ponte-real.test.ts.
		const w = await montar((r) => (ultimaMensagem(r).includes('revisor') ? {texto: 'revisão fixa do provedor'} : {texto: 'resposta fixa do provedor'}), ['x'], {modelo: 'roteiro/fixo', modeloDoRevisor: 'roteiro/fixo'}, comRenderDaProva(ATE_A_PROVA).passos);
		const store = criarStore();
		w.ponte.assinar((m) => store.despachar(m));
		const comandos = criarComandos(w.ponte, store);
		expect((await w.ponte.enviar({tipo: 'assinar', slug: 'x'})).ok).toBe(true);
		const nova = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const principal = nova.ok ? nova.sessao! : '';

		comandos.pedirRevisao('x');
		await ate(() => w.msgs.some((m) => m.tipo === 'sessao' && m.papel === 'revisor' && !m.viva), 60_000);

		const doRevisor = w.msgs.flatMap((m) => (m.tipo === 'sessao' && m.papel === 'revisor' ? [m] : []));
		expect(doRevisor.map((m) => [m.viva, m.sessao === principal])).toEqual([[true, false], [false, false]]);
		const idDoRevisor = doRevisor[0]!.sessao;
		expect(w.agente(idDoRevisor).map((e) => e.tipo)).toEqual(expect.arrayContaining(['turno_inicio', 'texto', 'turno_fim']));
		expect(w.agente(idDoRevisor).find((e) => e.tipo === 'turno_inicio')).toMatchObject({papel: 'revisor', modelo: MODELO_FALSO});
		expect(w.agente(idDoRevisor).filter((e) => e.tipo === 'texto').map((e) => (e.tipo === 'texto' ? e.delta : '')).join('')).toBe('revisão fixa do provedor');

		// A conversa não viu nada: nem "/revisar" como mensagem, nem pedido ao provedor com esse texto, nem turno.
		expect(w.agente(principal)).toEqual([]);
		expect(w.provedor.requisicoes.map((r) => JSON.stringify(r.mensagens)).filter((t) => t.includes('/revisar'))).toEqual([]);
		expect(w.provedor.requisicoes).toHaveLength(1);
		expect(sessaoAtivaDe(store.ler().abertos.x)).toMatchObject({id: principal, viva: true, turno: null});

		// Livre de verdade: a próxima mensagem abre o turno e ele termina (um turno preso por um comando de extensão nunca terminaria).
		await w.ponte.enviar({tipo: 'mensagem', sessao: principal, texto: 'oi', quando: 'agora'});
		await ate(() => w.agente(principal).some((e) => e.tipo === 'turno_fim'), 30_000);
		expect(w.agente(principal).find((e) => e.tipo === 'turno_inicio')).toMatchObject({modelo: MODELO_FALSO});

		await w.ponte.fechar();
		await ate(() => processosDoAgente(w.pi.agente).length === 0, 8000);
		expect(processosDoAgente(w.pi.agente)).toEqual([]);
	}, 90_000);

	it('trocar a pasta do template fecha o pi da sessão (sem sobrar processo) e a sessão seguinte abre na raiz nova', async () => {
		const w = await montar((r) => (r.passo === 0 ? {ferramenta: {nome: 'read', args: {path: join('src', 'videos', 'x', 'lido.txt')}}} : {texto: 'li'}));
		const nova = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const antiga = nova.ok ? nova.sessao! : '';
		expect(processosDoAgente(w.pi.agente).length).toBeGreaterThan(0);

		// A outra pasta é um template de verdade (os quatro itens), com o mesmo vídeo `x` e um `lido.txt` que só ela tem.
		const outra = raizDeTeste('x', {
			'remotion.config.ts': '',
			'package.json': JSON.stringify({scripts: {novo: 'bun scripts/novo-video.mjs'}}),
			'harness/pi/index.ts': `export {default} from ${JSON.stringify(EXTENSAO)};\n`,
			'src/videos/x/lido.txt': 'texto que só a outra pasta tem\n',
		});
		gravarHistorico(outra, 'x', ATE_O_TRATAMENTO);
		for (const args of [['init', '-q'], ['add', '-A'], ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'inicio']]) spawnSync('git', args, {cwd: outra});

		expect(await w.ponte.enviar({tipo: 'config_gravar', config: {pastaDoTemplate: outra}})).toEqual({ok: true});
		await ate(() => processosDoAgente(w.pi.agente).length === 0, 8000);
		expect(processosDoAgente(w.pi.agente)).toEqual([]);

		const depois = await w.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const sessao = depois.ok ? depois.sessao! : '';
		expect(sessao).not.toBe(antiga);
		await w.ponte.enviar({tipo: 'mensagem', sessao, texto: 'leia', quando: 'agora'});
		await ate(() => w.agente(sessao).some((e) => e.tipo === 'turno_fim'), 30_000);
		expect(w.agente(sessao).find((e) => e.tipo === 'ferramenta_fim')).toMatchObject({ok: true, resumo: 'texto que só a outra pasta tem'});
		expect(w.msgs.filter((m) => m.tipo === 'agente' && m.sessao === antiga && m.ev.tipo === 'ferramenta_fim')).toEqual([]);

		await w.ponte.fechar();
		await ate(() => processosDoAgente(w.pi.agente).length === 0, 8000);
	}, 90_000);
});
