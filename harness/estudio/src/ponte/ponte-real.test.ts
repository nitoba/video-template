import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {anexar, aprovar, artefatoDe, carregar, ler, podeEditar, registrarVeto, type Evento, type Estado} from '../../../core';
import {
	agente,
	ATE_O_TRATAMENTO,
	escrever,
	executorFalso,
	gravarHistorico,
	humano,
	limparRaizes,
	raizDeTeste,
	TRATAMENTO,
	type Passo,
} from '../../../core/fixtures';
import {criarAdaptadorFalso, type AdaptadorFalso, type SessaoFalsa} from './adaptador-falso';
import {pastasDeTeste} from './apoio-de-teste';
import type {Mensagem, Ponte} from './contrato';
import {criarPonteReal, MODELO_PADRAO, SEGUE_DA_META, slugificar} from './ponte-real';

afterEach(async () => {
	await Promise.all(abertas.splice(0).map((p) => p.fechar()));
	limparRaizes();
});

const abertas: Ponte[] = [];

const git = (raiz: string, ...args: string[]) => {
	const r = spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...args], {cwd: raiz, encoding: 'utf8'});
	if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
};

async function ate(condicao: () => boolean, ms = 3000): Promise<void> {
	const limite = Date.now() + ms;
	while (!condicao()) {
		if (Date.now() > limite) throw new Error('a condição não valeu a tempo');
		await new Promise((ok) => setTimeout(ok, 10));
	}
}

type Mundo = {raiz: string; pastas: {configuracao: string; pi: string}; ponte: Ponte; adaptador: AdaptadorFalso; msgs: Mensagem[]; sessao(): SessaoFalsa; eventos(): Evento[]; agente(sessao?: string): Extract<Mensagem, {tipo: 'agente'}>['ev'][]};

/**
 * Um repositório git de verdade (o `git status` da auditoria), o vídeo `x` com o histórico dado, e a ponte com um adaptador falso.
 * O que o histórico já tem fica commitado: a auditoria só olha o que muda depois.
 */
function mundo(passos: Passo[] = ATE_O_TRATAMENTO, opcoes: {arquivos?: Record<string, string>; ids?: string[]; executar?: ReturnType<typeof executorFalso>} = {}): Mundo {
	const raiz = raizDeTeste('x', {'src/videos/x/README.md': 'x', ...opcoes.arquivos});
	gravarHistorico(raiz, 'x', passos);
	git(raiz, 'init', '-q');
	git(raiz, 'add', '-A');
	git(raiz, 'commit', '-q', '-m', 'inicio');
	const adaptador = criarAdaptadorFalso(opcoes.ids ?? ['s1']);
	const pastas = pastasDeTeste();
	const ponte = criarPonteReal({raiz, criarAdaptador: adaptador.criar, executar: opcoes.executar, intervaloDaVigiaMs: 40, humano, pastas});
	abertas.push(ponte);
	const msgs: Mensagem[] = [];
	ponte.assinar((m) => msgs.push(m));
	return {
		raiz,
		pastas,
		ponte,
		adaptador,
		msgs,
		sessao: () => adaptador.ultima(),
		eventos: () => ler('x', raiz),
		agente: (sessao) => msgs.flatMap((m) => (m.tipo === 'agente' && (!sessao || m.sessao === sessao) ? [m.ev] : [])),
	};
}

const eventosDo = (m: Mundo, tipo: Evento['tipo']) => m.msgs.flatMap((x) => (x.tipo === 'evento' && x.evento.tipo === tipo ? [x.evento] : []));

/** O vídeo x esperando a aprovação do tratamento, pedida pela sessão s1; o arquivo existe e o pedido guarda o hash dele. */
function esperandoOTratamento(): {passos: Passo[]; arquivos: Record<string, string>; pedido: number} {
	const arquivos = {'src/videos/x/tratamento.md': '# o tratamento'};
	const raizTemp = raizDeTeste('x', arquivos);
	const artefato = artefatoDe(raizTemp, TRATAMENTO.caminho);
	return {arquivos, pedido: 5, passos: [...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', artefato, por: agente}]};
}

describe('listar e assinar', () => {
	it('listar traz os vídeos com o resumo, e o legado só com o título', async () => {
		const m = mundo();
		mkdirSync(join(m.raiz, 'src', 'videos', 'antigo'), {recursive: true});
		expect(await m.ponte.enviar({tipo: 'listar'})).toEqual({ok: true});
		const lista = m.msgs.find((x) => x.tipo === 'lista');
		expect(lista).toMatchObject({videos: [{slug: 'antigo', legado: true}, {slug: 'x', legado: false, fase: 'tratamento', esperando: false, gasto: 0}]});
	});

	it('assinar manda o snapshot do estado e depois cada evento novo, mesmo o que o pi grava em outro processo', async () => {
		const m = mundo();
		expect(await m.ponte.enviar({tipo: 'assinar', slug: 'x'})).toEqual({ok: true, slug: 'x'});
		const snapshot = m.msgs.find((x) => x.tipo === 'snapshot');
		expect(snapshot).toMatchObject({slug: 'x', estado: {slug: 'x', seq: 4, fase: 'tratamento'}});
		anexar('x', {tipo: 'decisao', por: agente, texto: 'corte seco'}, {raiz: m.raiz}); // o pi grava pelo core, no processo dele
		await ate(() => eventosDo(m, 'decisao').length === 1);
		expect(eventosDo(m, 'decisao')[0]).toMatchObject({seq: 5, texto: 'corte seco'});
	});

	it('o snapshot leva o histórico que o estado dobrou, com a hora de cada evento', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'assinar', slug: 'x'});
		const snapshot = m.msgs.find((x) => x.tipo === 'snapshot');
		expect(snapshot?.tipo === 'snapshot' && snapshot.historico?.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
		expect(snapshot?.tipo === 'snapshot' && snapshot.historico?.every((e) => !Number.isNaN(Date.parse(e.em)))).toBe(true);
	});

	it('reconectar com `desde` manda só os eventos depois dele, sem snapshot', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'assinar', slug: 'x', desde: 2});
		expect(m.msgs.some((x) => x.tipo === 'snapshot')).toBe(false);
		expect(m.msgs.flatMap((x) => (x.tipo === 'evento' ? [x.evento.seq] : []))).toEqual([3, 4]);
	});

	it('o snapshot marca vencida uma aprovação cujo arquivo mudou (só avisa)', async () => {
		const w = esperandoOTratamento();
		const m = mundo([...w.passos, {tipo: 'portao_aprovado', pedido: w.pedido}], {arquivos: w.arquivos});
		escrever(m.raiz, TRATAMENTO.caminho, '# mudou depois de aprovado');
		await m.ponte.enviar({tipo: 'assinar', slug: 'x'});
		const snapshot = m.msgs.find((x) => x.tipo === 'snapshot');
		expect(snapshot?.tipo === 'snapshot' && (snapshot.estado as Estado).portoes.tratamento?.situacao).toBe('vencido');
	});

	it('vídeo legado: o snapshot é {legado: true} e toda ação de escrita volta com um erro claro', async () => {
		const m = mundo();
		mkdirSync(join(m.raiz, 'src', 'videos', 'antigo'), {recursive: true});
		expect(await m.ponte.enviar({tipo: 'assinar', slug: 'antigo'})).toEqual({ok: true, slug: 'antigo'});
		expect(m.msgs.find((x) => x.tipo === 'snapshot')).toMatchObject({slug: 'antigo', estado: {legado: true, slug: 'antigo'}});

		for (const acao of [
			{tipo: 'sessao_nova', slug: 'antigo'},
			{tipo: 'sessao_nova', slug: 'antigo', papel: 'revisor'},
			{tipo: 'pedir_mudanca', slug: 'antigo', pedido: 1, texto: 'x'},
			{tipo: 'comentar', item: 'tela-1', texto: 'x', slug: 'antigo'},
			{tipo: 'aprovar', slug: 'antigo', pedido: 1},
		] as const) {
			const r = await m.ponte.enviar(acao);
			expect(r.ok, acao.tipo).toBe(false);
			expect(!r.ok && r.erro, acao.tipo).toMatch(/legado/);
		}
		expect(m.adaptador.sessoes).toHaveLength(0);
	});
});

describe('sessões', () => {
	it('sessao_nova abre um processo por sessão, com o modelo padrão, o vídeo e um ambiente sem a chave da ElevenLabs', async () => {
		const antes = {...process.env};
		process.env.ELEVENLABS_API_KEY = 'sk_secreta';
		try {
			const m = mundo();
			const r = await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
			expect(r).toEqual({ok: true, sessao: 's1', slug: 'x'});
			const pedido = m.sessao().pedido;
			expect(pedido.modelo).toEqual(MODELO_PADRAO);
			expect(pedido.slug).toBe('x');
			expect(pedido.cwd).toBe(m.raiz);
			expect(Object.keys(pedido.env).filter((k) => /eleven/i.test(k))).toEqual([]);
			expect(pedido.env.PATH).toBeTruthy();
			expect(m.msgs.find((x) => x.tipo === 'sessao')).toMatchObject({slug: 'x', sessao: 's1', viva: true});
		} finally {
			delete process.env.ELEVENLABS_API_KEY;
			Object.assign(process.env, antes);
		}
	});

	it('só uma sessão por vez escreve num vídeo, e outra abre depois que a primeira cai', async () => {
		const m = mundo(ATE_O_TRATAMENTO, {ids: ['s1', 's2']});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const segunda = await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(!segunda.ok && segunda.erro).toMatch(/já tem uma sessão viva \(s1\)/);
		m.sessao().sair('o adaptador saiu (código 1)');
		expect(await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'})).toMatchObject({ok: true, sessao: 's2'});
	});

	it('o adaptador que não abre vira um erro da ação, não uma exceção', async () => {
		const m = mundo();
		m.adaptador.falharAoCriar = new Error('não abriu a sessão do pi: authentication required');
		expect(await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'})).toEqual({ok: false, erro: 'não abriu a sessão do pi: authentication required'});
	});

	it('trocar_modelo vale entre turnos e é recusado no meio de um', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x', modelo: {provedor: 'openai', id: 'gpt-5'}});
		expect(m.sessao().pedido.modelo).toEqual({provedor: 'openai', id: 'gpt-5'});
		m.sessao().automatica = false;
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'oi', quando: 'agora'});
		const recusado = await m.ponte.enviar({tipo: 'trocar_modelo', sessao: 's1', modelo: {provedor: 'anthropic', id: 'x'}});
		expect(recusado.ok).toBe(false);
		m.sessao().concluir();
		await ate(() => !m.sessao().emTurno);
		expect(await m.ponte.enviar({tipo: 'trocar_modelo', sessao: 's1', modelo: {provedor: 'anthropic', id: 'x'}})).toMatchObject({ok: true});
		expect(m.sessao().modeloAtual).toEqual({provedor: 'anthropic', id: 'x'});
		expect(m.msgs.filter((x) => x.tipo === 'sessao').at(-1)).toMatchObject({modelo: {provedor: 'anthropic', id: 'x'}, viva: true});
	});

	it('o adaptador que morre no meio do turno vira erro e sessão morta, sem derrubar a ponte', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().automatica = false;
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'oi', quando: 'agora'});
		m.sessao().sair('o adaptador saiu (código 137)');
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		expect(m.agente().filter((e) => e.tipo === 'erro')).toEqual([{tipo: 'erro', texto: 'o adaptador saiu (código 137)'}]);
		expect(m.msgs.filter((x) => x.tipo === 'sessao').at(-1)).toMatchObject({sessao: 's1', viva: false});
		expect((await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'oi', quando: 'agora'})).ok).toBe(false);
	});
});

describe('o modelo e o raciocínio das Configurações', () => {
	it('a sessão nova nasce com o modelo e o raciocínio gravados, e mudar vale na sessão seguinte, sem reiniciar a ponte', async () => {
		const m = mundo(ATE_O_TRATAMENTO, {ids: ['s1', 's2']});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(m.sessao().pedido).toMatchObject({modelo: MODELO_PADRAO, raciocinio: 'medio'});
		m.sessao().sair('o adaptador saiu (código 1)');

		await m.ponte.enviar({tipo: 'config_gravar', config: {modelo: 'claude-sonnet-5-5', raciocinio: 'alto'}});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(m.sessao().pedido).toMatchObject({modelo: {provedor: 'anthropic', id: 'claude-sonnet-5-5'}, raciocinio: 'alto'});
		expect(m.msgs.filter((x) => x.tipo === 'sessao').at(-1)).toMatchObject({sessao: 's2', modelo: {id: 'claude-sonnet-5-5'}, viva: true});
	});

	it('um modelo pedido na ação vale mais que o das Configurações; `padrao-do-pi` não escolhe modelo nenhum', async () => {
		const m = mundo(ATE_O_TRATAMENTO, {ids: ['s1', 's2']});
		await m.ponte.enviar({tipo: 'config_gravar', config: {modelo: 'padrao-do-pi'}});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(m.sessao().pedido.modelo).toBeUndefined();
		m.sessao().sair('o adaptador saiu (código 1)');
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x', modelo: {provedor: 'openai', id: 'gpt-5'}});
		expect(m.sessao().pedido.modelo).toEqual({provedor: 'openai', id: 'gpt-5'});
	});

	it('o modelo do revisor das Configurações vale para a sessão do revisor; `do-papel` (o padrão) deixa o do arquivo', async () => {
		const executar = executorFalso(() => ({stdout: JSON.stringify({type: 'message_end', message: {role: 'assistant', content: [{type: 'text', text: 'ok'}], stopReason: 'stop'}})}));
		const passos: Passo[] = [ATE_O_TRATAMENTO[0]!, ...(['pedido', 'pasta', 'material', 'tratamento', 'telas'] as const).map((fase) => ({tipo: 'fase_concluida', fase}) as Passo)];
		const m = mundo(passos, {executar});
		const papel = readFileSync(join(import.meta.dirname, '..', '..', '..', 'papeis', 'revisor.md'), 'utf8').replace(/^modelo: .*$/m, 'modelo: anthropic/claude-sonnet-5-5');
		escrever(m.raiz, 'harness/papeis/revisor.md', papel);
		const rodar = async () => {
			const antes = m.msgs.filter((x) => x.tipo === 'sessao' && x.viva === false).length;
			await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x', papel: 'revisor'});
			await ate(() => m.msgs.filter((x) => x.tipo === 'sessao' && x.viva === false).length === antes + 1);
			return m.msgs.filter((x) => x.tipo === 'sessao').at(-1);
		};
		expect(await rodar()).toMatchObject({papel: 'revisor', modelo: {provedor: 'anthropic', id: 'claude-sonnet-5-5'}}); // o do arquivo do papel
		await m.ponte.enviar({tipo: 'config_gravar', config: {modeloDoRevisor: 'claude-haiku-5-5'}});
		expect(await rodar()).toMatchObject({papel: 'revisor', modelo: {provedor: 'anthropic', id: 'claude-haiku-5-5'}});
		expect(executar.chamadas.at(-1)!.args.join(' ')).toContain('anthropic/claude-haiku-5-5');
	});
});

describe('turnos, mensagens e a fila', () => {
	it('um turno emite turno_inicio, o que o agente diz e faz (normalizado) e turno_fim', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().aoReceber = (_t, s) => {
			s.texto('Lendo o estado.');
			s.emitir({sessionUpdate: 'tool_call', toolCallId: 'c1', title: 'video_estado', kind: 'other', status: 'pending', rawInput: {}});
			s.emitir({sessionUpdate: 'tool_call_update', toolCallId: 'c1', status: 'in_progress', rawInput: {}});
			s.emitir({sessionUpdate: 'tool_call_update', toolCallId: 'c1', status: 'completed', content: [{type: 'content', content: {type: 'text', text: 'fase tratamento'}}]});
			s.emitir({sessionUpdate: 'usage_update', used: 10, size: 100});
		};
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'comece', quando: 'agora'});
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		expect(m.agente()).toEqual([
			{tipo: 'usuario', texto: 'comece', quando: 'agora'},
			{tipo: 'turno_inicio', modelo: MODELO_PADRAO},
			{tipo: 'texto', delta: 'Lendo o estado.'},
			{tipo: 'ferramenta_inicio', chamada: 'c1', nome: 'video_estado', args: {}},
			{tipo: 'ferramenta_fim', chamada: 'c1', ok: true, resumo: 'fase tratamento'},
			{tipo: 'contexto', usado: 10, janela: 100},
			{tipo: 'turno_fim'},
		]);
		expect(m.msgs.find((x) => x.tipo === 'agente')).toMatchObject({slug: 'x', sessao: 's1'});
	});

	it('a mensagem volta como eco do usuário (com o `quando`), e `eco: false` não ecoa', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'olá', quando: 'depois'});
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'Siga de onde parou.', quando: 'agora', eco: false});
		await ate(() => m.agente().filter((e) => e.tipo === 'turno_fim').length === 2);
		expect(m.agente().filter((e) => e.tipo === 'usuario')).toEqual([{tipo: 'usuario', texto: 'olá', quando: 'depois'}]);
	});

	it('o texto que o adaptador escreve fora de um turno (aviso de atualização) não vira fala do agente', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().texto('pi 1.7.0 disponível');
		expect(m.agente()).toEqual([]);
	});

	it('`depois` espera o turno atual acabar e as mensagens saem na ordem', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().automatica = false;
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'primeira', quando: 'agora'});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'segunda', quando: 'depois'});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'terceira', quando: 'depois'});
		expect(m.sessao().prompts).toEqual(['primeira']);
		m.sessao().concluir();
		await ate(() => m.sessao().prompts.length === 2);
		m.sessao().concluir();
		await ate(() => m.sessao().prompts.length === 3);
		expect(m.sessao().prompts).toEqual(['primeira', 'segunda', 'terceira']);
		expect(m.sessao().cancelamentos).toBe(0);
		expect(m.agente().filter((e) => e.tipo === 'turno_fim')).toHaveLength(2);
	});

	it('`agora` com um turno em curso o corta e a mensagem sai em seguida, na frente da fila', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().automatica = false;
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'primeira', quando: 'agora'});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'depois', quando: 'depois'});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'urgente', quando: 'agora'});
		await ate(() => m.sessao().prompts.length === 2);
		expect(m.sessao().cancelamentos).toBe(1);
		expect(m.sessao().prompts).toEqual(['primeira', 'urgente']);
		m.sessao().concluir();
		await ate(() => m.sessao().prompts.length === 3);
		expect(m.sessao().prompts[2]).toBe('depois');
	});

	it('parar cancela o turno, esvazia a fila e encerra a meta', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().automatica = false;
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'primeira', quando: 'agora'});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'depois', quando: 'depois'});
		await m.ponte.enviar({tipo: 'meta', sessao: 's1', condicao: {tipo: 'proximo_portao'}});
		expect(await m.ponte.enviar({tipo: 'parar', sessao: 's1'})).toMatchObject({ok: true});
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		await new Promise((ok) => setTimeout(ok, 60));
		expect(m.sessao().cancelamentos).toBe(1);
		expect(m.sessao().prompts).toEqual(['primeira']);
		expect(m.agente().some((e) => e.tipo === 'erro')).toBe(false);
	});

	it('um provedor que falhou (o pi só tentou de novo e fechou sem resposta) é um erro, não um turno bom', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().aoReceber = (_t, s) => s.texto('Retrying (attempt 1/3, waiting 2s)...');
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'oi', quando: 'agora'});
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		expect(m.agente().filter((e) => e.tipo === 'erro').map((e) => (e.tipo === 'erro' ? e.texto : ''))).toEqual(['Retrying (attempt 1/3, waiting 2s)...', 'O modelo não respondeu: o provedor falhou nas tentativas do pi.']);
	});
});

describe('aprovar, pedir mudança, comentar', () => {
	it('aprovar grava a aprovação como humano e manda à sessão que pediu: "Portão tratamento aprovado, siga."', async () => {
		const w = esperandoOTratamento();
		const m = mundo(w.passos, {arquivos: w.arquivos});
		await m.ponte.enviar({tipo: 'assinar', slug: 'x'});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(await m.ponte.enviar({tipo: 'aprovar', slug: 'x', pedido: w.pedido})).toEqual({ok: true, slug: 'x'});
		const ev = eventosDo(m, 'portao_aprovado');
		expect(ev).toHaveLength(1);
		expect(ev[0]).toMatchObject({pedido: 5, por: {tipo: 'humano', nome: 'Dono'}});
		expect(m.sessao().prompts).toEqual(['Portão tratamento aprovado, siga.']);
		expect((carregar('x', m.raiz) as Estado).portoes.tratamento?.situacao).toBe('aprovado');
	});

	it('com a sessão no meio de um turno, a mensagem de aprovação espera ele acabar', async () => {
		const w = esperandoOTratamento();
		const m = mundo(w.passos, {arquivos: w.arquivos});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().automatica = false;
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'trabalhando', quando: 'agora'});
		await m.ponte.enviar({tipo: 'aprovar', slug: 'x', pedido: w.pedido});
		expect(m.sessao().prompts).toEqual(['trabalhando']);
		m.sessao().concluir();
		await ate(() => m.sessao().prompts.length === 2);
		expect(m.sessao().prompts[1]).toBe('Portão tratamento aprovado, siga.');
	});

	it('sem sessão viva a aprovação vale e não há a quem mandar', async () => {
		const w = esperandoOTratamento();
		const m = mundo(w.passos, {arquivos: w.arquivos});
		expect(await m.ponte.enviar({tipo: 'aprovar', slug: 'x', pedido: w.pedido})).toEqual({ok: true, slug: 'x'});
		expect(m.adaptador.sessoes).toHaveLength(0);
	});

	it('o core recusa o que o humano não viu: arquivo que mudou depois do pedido, ou pedido que não existe', async () => {
		const w = esperandoOTratamento();
		const m = mundo(w.passos, {arquivos: w.arquivos});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		escrever(m.raiz, TRATAMENTO.caminho, '# trocado depois do pedido');
		const mudou = await m.ponte.enviar({tipo: 'aprovar', slug: 'x', pedido: w.pedido});
		expect(!mudou.ok && mudou.erro).toMatch(/mudou desde o pedido 5/);
		const inexistente = await m.ponte.enviar({tipo: 'aprovar', slug: 'x', pedido: 99});
		expect(!inexistente.ok && inexistente.erro).toMatch(/Não há pedido pendente 99/);
		expect(m.sessao().prompts).toEqual([]);
	});

	it('pedir_mudanca grava `mudanca_pedida` e o texto vai como mensagem da sessão', async () => {
		const w = esperandoOTratamento();
		const m = mundo(w.passos, {arquivos: w.arquivos});
		await m.ponte.enviar({tipo: 'assinar', slug: 'x'});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(await m.ponte.enviar({tipo: 'pedir_mudanca', slug: 'x', pedido: w.pedido, texto: 'corta o terceiro quadro'})).toEqual({ok: true, slug: 'x'});
		expect(eventosDo(m, 'mudanca_pedida')[0]).toMatchObject({pedido: 5, texto: 'corta o terceiro quadro', por: {tipo: 'humano'}});
		expect(m.sessao().prompts).toEqual(['Mudança pedida no portão tratamento: corta o terceiro quadro']);
		expect((carregar('x', m.raiz) as Estado).portoes.tratamento?.situacao).toBe('mudanca');
	});

	it('comentar grava o comentário e avisa a sessão que publicou o item, sem precisar do slug', async () => {
		const m = mundo([...ATE_O_TRATAMENTO, {tipo: 'item_publicado', item: 'tela-1', tipoItem: 'tela', titulo: 'a tela', artefatos: [], sessao: 's1', por: agente}]);
		await m.ponte.enviar({tipo: 'assinar', slug: 'x'});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const alvo = {quadro: 12, x: 10, y: 20, marco: 'gancho'};
		expect(await m.ponte.enviar({tipo: 'comentar', item: 'tela-1', texto: 'troca a cor', alvo})).toEqual({ok: true, slug: 'x'});
		expect(eventosDo(m, 'comentario')[0]).toMatchObject({item: 'tela-1', texto: 'troca a cor', alvo, por: {tipo: 'humano'}});
		expect(m.sessao().prompts).toHaveLength(1);
		expect(m.sessao().prompts[0]).toMatch(/Comentário novo \(#6\) em tela-1.*video_estado/);
		expect((carregar('x', m.raiz) as Estado).comentarios).toHaveLength(1);
	});

	it('comentar num item que a sessão viva não publicou só grava: o dono lê no próximo video_estado', async () => {
		const m = mundo([...ATE_O_TRATAMENTO, {tipo: 'item_publicado', item: 'tela-1', tipoItem: 'tela', titulo: 'a tela', artefatos: [], sessao: 'outra-sessao', por: agente}]);
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'comentar', item: 'tela-1', texto: 'troca a cor'});
		expect(m.sessao().prompts).toEqual([]);
		expect((carregar('x', m.raiz) as Estado).comentarios).toHaveLength(1);
	});

	it('um item que não existe em vídeo nenhum é um erro que diz isso', async () => {
		const m = mundo();
		const r = await m.ponte.enviar({tipo: 'comentar', item: 'nada', texto: 'x'});
		expect(!r.ok && r.erro).toMatch(/Não achei o item "nada"/);
	});
});

describe('metas', () => {
	it('manda "segue" enquanto a condição não vale e não há portão, e para quando o agente pede um portão', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'meta', sessao: 's1', condicao: {tipo: 'proximo_portao'}});
		expect(eventosDo(m, 'meta_definida')).toHaveLength(1); // a ponte entrega na hora o que ela mesma grava
		let turnos = 0;
		m.sessao().aoReceber = () => {
			turnos += 1;
			if (turnos === 2) anexar('x', {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', por: agente}, {raiz: m.raiz});
			else anexar('x', {tipo: 'decisao', por: agente, texto: `passo ${turnos}`}, {raiz: m.raiz});
		};
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'faça o tratamento', quando: 'agora'});
		await ate(() => m.sessao().prompts.length === 2 && !m.sessao().emTurno);
		await new Promise((ok) => setTimeout(ok, 80));
		expect(m.sessao().prompts).toEqual(['faça o tratamento', SEGUE_DA_META]);
		expect(m.agente().filter((e) => e.tipo === 'erro')).toEqual([]);
		expect(m.eventos().filter((e) => e.tipo === 'meta_definida')).toHaveLength(1);
	});

	it('uma meta nunca atravessa um portão: com o pedido esperando, não manda "segue" mesmo que a condição seja outra', async () => {
		const w = esperandoOTratamento();
		const m = mundo(w.passos, {arquivos: w.arquivos});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'meta', sessao: 's1', condicao: {tipo: 'conferencia_limpa'}});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'continue', quando: 'agora'});
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		await new Promise((ok) => setTimeout(ok, 80));
		expect(m.sessao().prompts).toEqual(['continue']);
	});

	it('desiste depois de voltas seguidas em que o agente não registra nada, e avisa', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'meta', sessao: 's1', condicao: {tipo: 'conferencia_limpa'}});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'faça', quando: 'agora'});
		await ate(() => m.agente().some((e) => e.tipo === 'erro' && /A meta parou/.test(e.texto)));
		expect(m.sessao().prompts).toEqual(['faça', SEGUE_DA_META, SEGUE_DA_META]);
	});
});

describe('metas: cancelar, cumprir e o que o histórico guarda', () => {
	const encerradas = (m: Mundo) => m.eventos().flatMap((e) => (e.tipo === 'meta_encerrada' ? [e.motivo] : []));
	const metasDoEstado = (m: Mundo) => (carregar('x', m.raiz) as Estado).metas;

	it('meta_cancelar grava meta_encerrada e o pi não segue mais sozinho; sem meta, não grava nada', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		expect(await m.ponte.enviar({tipo: 'meta_cancelar', sessao: 's1'})).toMatchObject({ok: true});
		expect(encerradas(m)).toEqual([]);

		await m.ponte.enviar({tipo: 'meta', sessao: 's1', condicao: {tipo: 'conferencia_limpa'}});
		expect(metasDoEstado(m)).toEqual({s1: {tipo: 'conferencia_limpa'}});
		expect(await m.ponte.enviar({tipo: 'meta_cancelar', sessao: 's1'})).toMatchObject({ok: true, sessao: 's1', slug: 'x'});
		expect(encerradas(m)).toEqual(['cancelada']);
		expect(metasDoEstado(m)).toEqual({});
		await ate(() => eventosDo(m, 'meta_encerrada').length === 1); // a tela recebe o evento: o chip some

		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'faça', quando: 'agora'});
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		await new Promise((ok) => setTimeout(ok, 80));
		expect(m.sessao().prompts).toEqual(['faça']); // sem "Segue."
	});

	it('uma meta que vale (o agente pediu o portão) acaba como cumprida', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'meta', sessao: 's1', condicao: {tipo: 'proximo_portao'}});
		m.sessao().aoReceber = () => void anexar('x', {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', por: agente}, {raiz: m.raiz});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'faça o tratamento', quando: 'agora'});
		await ate(() => encerradas(m).length === 1);
		expect(encerradas(m)).toEqual(['cumprida']);
		expect(metasDoEstado(m)).toEqual({});
	});

	it('uma meta que desiste (o agente não registra nada) acaba como desistiu', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'meta', sessao: 's1', condicao: {tipo: 'conferencia_limpa'}});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'faça', quando: 'agora'});
		await ate(() => encerradas(m).length === 1);
		expect(encerradas(m)).toEqual(['desistiu']);
	});

	it('parar encerra a meta no histórico, não só na memória', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'meta', sessao: 's1', condicao: {tipo: 'proximo_portao'}});
		await m.ponte.enviar({tipo: 'parar', sessao: 's1'});
		expect(encerradas(m)).toEqual(['cancelada']);
		expect(metasDoEstado(m)).toEqual({});
	});

	it('uma meta que o próprio agente definiu (meta_definir) vale como a do Estúdio: o pi segue até o portão', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		let turnos = 0;
		m.sessao().aoReceber = () => {
			turnos += 1;
			if (turnos === 1) anexar('x', {tipo: 'meta_definida', sessao: 's1', condicao: {tipo: 'proximo_portao'}, por: agente}, {raiz: m.raiz});
			else if (turnos === 2) anexar('x', {tipo: 'decisao', texto: 'passo 2', por: agente}, {raiz: m.raiz});
			else anexar('x', {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'o tratamento', por: agente}, {raiz: m.raiz});
		};
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'comece', quando: 'agora'});
		await ate(() => encerradas(m).length === 1);
		expect(m.sessao().prompts).toEqual(['comece', SEGUE_DA_META, SEGUE_DA_META]);
		expect(encerradas(m)).toEqual(['cumprida']);
	});

	it('a meta de uma sessão que já morreu fica no histórico e não vira meta da sessão nova', async () => {
		const m = mundo(ATE_O_TRATAMENTO, {ids: ['s1', 's2']});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'meta', sessao: 's1', condicao: {tipo: 'conferencia_limpa'}});
		m.sessao().sair('o adaptador saiu (código 1)');
		await ate(() => encerradas(m).length === 1);
		expect(encerradas(m)).toEqual(['desistiu']);
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's2', texto: 'oi', quando: 'agora'});
		await ate(() => m.agente('s2').some((e) => e.tipo === 'turno_fim'));
		await new Promise((ok) => setTimeout(ok, 80));
		expect(m.sessao().prompts).toEqual(['oi']);
	});
});

describe('a pasta do template', () => {
	/** Um template que a validação aceita, com o vídeo `y` já com histórico e uma extensão de pi falsa. */
	function outroTemplate(): string {
		const raiz = raizDeTeste('y', {
			'remotion.config.ts': '',
			'package.json': JSON.stringify({scripts: {novo: 'bun scripts/novo-video.mjs'}}),
			'harness/pi/index.ts': '',
		});
		gravarHistorico(raiz, 'y', ATE_O_TRATAMENTO);
		return raiz;
	}

	it('uma pasta que não é o template é recusada no próprio campo, e nada é gravado nem fechado', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const r = await m.ponte.enviar({tipo: 'config_gravar', config: {pastaDoTemplate: dirname(m.pastas.configuracao)}}); // existe, mas não é um template
		expect(r).toEqual({ok: false, erro: expect.stringMatching(/Esta pasta não parece o template: falta remotion\.config\.ts/)});
		expect(await m.ponte.enviar({tipo: 'pasta_validar', pasta: join(m.raiz, 'nao-existe')})).toMatchObject({ok: false});
		expect(m.sessao().fechada).toBe(false);
		expect(existsSync(join(m.pastas.configuracao, 'estudio.json'))).toBe(false);
	});

	it('trocar para um template fecha as sessões vivas, reabre a ponte na raiz nova e diz tudo na config e na lista', async () => {
		const m = mundo(ATE_O_TRATAMENTO, {ids: ['s1', 's2']});
		const nova = outroTemplate();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().automatica = false;
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'trabalhando', quando: 'agora'});
		const antiga = m.sessao();
		const antes = m.msgs.length;

		expect(await m.ponte.enviar({tipo: 'pasta_validar', pasta: nova})).toEqual({ok: true});
		expect(await m.ponte.enviar({tipo: 'config_gravar', config: {pastaDoTemplate: `${nova}/`}})).toEqual({ok: true});
		expect(antiga.fechada).toBe(true);

		const depois = m.msgs.slice(antes);
		expect(depois.map((x) => x.tipo)).toEqual(['config', 'lista']); // nada mais da sessão antiga chega às telas
		expect(depois[0]).toMatchObject({config: {pastaDoTemplate: nova}, raiz: nova, arquivoExiste: true});
		expect(depois[1]).toMatchObject({videos: [{slug: 'y', fase: 'tratamento'}]});
		expect(JSON.parse(readFileSync(join(m.pastas.configuracao, 'estudio.json'), 'utf8'))).toMatchObject({pastaDoTemplate: nova});

		// A ponte trabalha na raiz nova: o cwd do pi, os vídeos, o histórico.
		expect(await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'})).toMatchObject({ok: false}); // x era da outra raiz
		const r = await m.ponte.enviar({tipo: 'sessao_nova', slug: 'y'});
		expect(r).toMatchObject({ok: true, sessao: 's2', slug: 'y'});
		expect(m.sessao().pedido.cwd).toBe(nova);
		expect(await m.ponte.enviar({tipo: 'assinar', slug: 'y'})).toEqual({ok: true, slug: 'y'});
		expect(m.msgs.find((x) => x.tipo === 'snapshot' && x.slug === 'y')).toMatchObject({estado: {slug: 'y', fase: 'tratamento'}});
	});

	it('o que a sessão antiga ainda emite depois da troca não chega às telas', async () => {
		const m = mundo();
		const nova = outroTemplate();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const antiga = m.sessao();
		antiga.automatica = false;
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'oi', quando: 'agora'});
		await m.ponte.enviar({tipo: 'config_gravar', config: {pastaDoTemplate: nova}});
		const antes = m.msgs.length;
		antiga.texto('resposta atrasada');
		antiga.concluir();
		await new Promise((ok) => setTimeout(ok, 80));
		expect(m.msgs.length).toBe(antes);
	});

	it('trocar para a mesma pasta não fecha nada; outras preferências não mexem na raiz', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'config_gravar', config: {mostrarBroto: false}});
		expect(m.sessao().fechada).toBe(false);
		expect(m.msgs.at(-1)).toMatchObject({tipo: 'config', raiz: m.raiz});
	});

	it('na partida, a pasta gravada vale se ainda for um template; senão a ponte cai na raiz da opção', async () => {
		const nova = outroTemplate();
		const base = mundo();
		await base.ponte.enviar({tipo: 'config_gravar', config: {pastaDoTemplate: nova}});
		const reaberta = criarPonteReal({raiz: base.raiz, criarAdaptador: criarAdaptadorFalso(['t1']).criar, humano, pastas: base.pastas});
		abertas.push(reaberta);
		const msgs: Mensagem[] = [];
		reaberta.assinar((x) => msgs.push(x));
		await reaberta.enviar({tipo: 'listar'});
		expect(msgs[0]).toMatchObject({tipo: 'lista', videos: [{slug: 'y'}]});
		await reaberta.enviar({tipo: 'config_ler'});
		expect(msgs.find((x) => x.tipo === 'config')).toMatchObject({raiz: nova});

		const sumiu = mundo();
		mkdirSync(sumiu.pastas.configuracao, {recursive: true});
		writeFileSync(join(sumiu.pastas.configuracao, 'estudio.json'), JSON.stringify({pastaDoTemplate: join(nova, 'apagada')}));
		const cai = criarPonteReal({raiz: sumiu.raiz, criarAdaptador: criarAdaptadorFalso().criar, humano, pastas: sumiu.pastas});
		abertas.push(cai);
		const m2: Mensagem[] = [];
		cai.assinar((x) => m2.push(x));
		await cai.enviar({tipo: 'config_ler'});
		expect(m2[0]).toMatchObject({tipo: 'config', raiz: sumiu.raiz});
	});

	it('config diz se o estudio.json existe: o primeiro uso é a ausência dele', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'config_ler'});
		expect(m.msgs.at(-1)).toMatchObject({tipo: 'config', arquivoExiste: false});
		await m.ponte.enviar({tipo: 'config_gravar', config: {primeiroUso: {concluido: true}}});
		expect(m.msgs.at(-1)).toMatchObject({tipo: 'config', arquivoExiste: true});
	});
});

describe('auditoria no fim do turno', () => {
	const CENA = 'src/videos/x/Cena.tsx';
	const vetosDaAuditoria = (m: Mundo) => m.eventos().filter((e) => e.tipo === 'veto' && e.camada === 'auditoria');

	it('o arquivo que o agente escreveu contra as regras vira um evento `veto` (camada auditoria), emitido como mensagem', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'assinar', slug: 'x'});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().aoReceber = () => escrever(m.raiz, CENA, 'export const Cena = () => null;\n'); // o tratamento não foi aprovado
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'escreva a cena', quando: 'agora'});
		await ate(() => eventosDo(m, 'veto').length === 1);
		const veto = eventosDo(m, 'veto')[0]!;
		expect(veto).toMatchObject({camada: 'auditoria', ferramenta: 'auditoria', sessao: 's1', por: {tipo: 'agente', sessao: {id: 's1'}}});
		expect(veto.tipo === 'veto' && veto.motivo).toMatch(/^src\/videos\/x\/Cena\.tsx: As cenas só entram depois que o tratamento for aprovado/);
		expect(existsSync(join(m.raiz, CENA))).toBe(true); // só avisa: nada foi desfeito
		expect(m.agente().findIndex((e) => e.tipo === 'turno_fim')).toBeGreaterThan(-1);
	});

	it('um turno que só mexe no que as regras permitem não gera veto', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().aoReceber = () => escrever(m.raiz, 'src/videos/x/notas.md', 'ok');
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'anote', quando: 'agora'});
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		expect(m.eventos().filter((e) => e.tipo === 'veto')).toEqual([]);
	});

	it('o veto que a extensão do pi já registrou, com o mesmo motivo, não se repete', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().aoReceber = () => {
			escrever(m.raiz, CENA, 'x');
			const motivo = podeEditar(carregar('x', m.raiz), CENA);
			if (motivo.ok) throw new Error('o teste precisa de um veto');
			registrarVeto('x', agente, {ferramenta: 'auditoria', motivo: `${CENA}: ${motivo.motivo}`, camada: 'auditoria'}, {raiz: m.raiz});
		};
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'escreva', quando: 'agora'});
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		expect(vetosDaAuditoria(m)).toHaveLength(1);
	});

	it('uma aprovação que entrou no histórico durante o turno sem passar pela ponte é um veto; a que a ponte fez, não', async () => {
		const w = esperandoOTratamento();
		const m = mundo(w.passos, {arquivos: w.arquivos});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().aoReceber = () => void aprovar('x', w.pedido, humano, {raiz: m.raiz}); // alguém aprovou por fora (outro terminal)
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'siga', quando: 'agora'});
		await ate(() => vetosDaAuditoria(m).length === 1);
		expect(vetosDaAuditoria(m)[0]).toMatchObject({motivo: 'aprovação 6 entrou no histórico durante o turno sem passar pelo /aprovar desta sessão'});
	});

	it('a aprovação que a própria ponte grava no meio de um turno não é suspeita', async () => {
		const w = esperandoOTratamento();
		const m = mundo(w.passos, {arquivos: w.arquivos});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		m.sessao().automatica = false;
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'trabalhe', quando: 'agora'});
		await m.ponte.enviar({tipo: 'aprovar', slug: 'x', pedido: w.pedido});
		m.sessao().concluir();
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		expect(m.eventos().filter((e) => e.tipo === 'veto')).toEqual([]);
	});

	it('a ferramenta que o pi barrou chega como `ferramenta_fim` com a camada e o motivo do veto que ele registrou', async () => {
		const m = mundo();
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		const motivo = 'src/videos/_modelo é o molde de todos os vídeos e nunca se edita.';
		m.sessao().aoReceber = (_t, s) => {
			s.emitir({sessionUpdate: 'tool_call', toolCallId: 'c1', title: 'write', kind: 'edit', status: 'pending', rawInput: {path: 'src/videos/_modelo/a.tsx', content: 'x'}});
			s.emitir({sessionUpdate: 'tool_call_update', toolCallId: 'c1', status: 'in_progress', rawInput: {path: 'src/videos/_modelo/a.tsx', content: 'x'}});
			registrarVeto('x', agente, {ferramenta: 'write', motivo, camada: 'extensao_pi'}, {raiz: m.raiz});
			s.emitir({sessionUpdate: 'tool_call_update', toolCallId: 'c1', status: 'failed', content: [{type: 'content', content: {type: 'text', text: motivo}}]});
		};
		await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'edite o molde', quando: 'agora'});
		await ate(() => m.agente().some((e) => e.tipo === 'turno_fim'));
		expect(m.agente().find((e) => e.tipo === 'ferramenta_fim')).toEqual({tipo: 'ferramenta_fim', chamada: 'c1', ok: false, resumo: motivo, vetada: {camada: 'extensao_pi', motivo}});
	});

	describe('desfazer_veto', () => {
		async function turnoComVeto(m: Mundo, escrita: () => void) {
			await m.ponte.enviar({tipo: 'assinar', slug: 'x'});
			await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
			m.sessao().aoReceber = escrita;
			await m.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'escreva', quando: 'agora'});
			await ate(() => eventosDo(m, 'veto').length >= 1);
			return eventosDo(m, 'veto')[0]!.seq;
		}

		it('apaga o arquivo que o agente criou, e registra a decisão', async () => {
			const m = mundo();
			const veto = await turnoComVeto(m, () => escrever(m.raiz, CENA, 'novo'));
			expect(await m.ponte.enviar({tipo: 'desfazer_veto', veto})).toEqual({ok: true, slug: 'x'});
			expect(existsSync(join(m.raiz, CENA))).toBe(false);
			expect(m.eventos().at(-1)).toMatchObject({tipo: 'decisao', por: {tipo: 'humano'}, onde: CENA});
		});

		it('devolve ao que o git guarda o arquivo que estava limpo e o agente alterou', async () => {
			const m = mundo(ATE_O_TRATAMENTO, {arquivos: {[CENA]: 'versão commitada\n'}});
			const veto = await turnoComVeto(m, () => writeFileSync(join(m.raiz, CENA), 'versão do agente\n'));
			await m.ponte.enviar({tipo: 'desfazer_veto', veto});
			expect(readFileSync(join(m.raiz, CENA), 'utf8')).toBe('versão commitada\n');
		});

		it('devolve o que o humano tinha (ainda sem commit) quando o agente estraga um arquivo já alterado antes do turno', async () => {
			const m = mundo(ATE_O_TRATAMENTO, {arquivos: {[CENA]: 'versão commitada\n'}});
			writeFileSync(join(m.raiz, CENA), 'trabalho do humano, sem commit\n');
			const veto = await turnoComVeto(m, () => writeFileSync(join(m.raiz, CENA), 'versão do agente\n'));
			await m.ponte.enviar({tipo: 'desfazer_veto', veto});
			expect(readFileSync(join(m.raiz, CENA), 'utf8')).toBe('trabalho do humano, sem commit\n');
		});

		it('recusa o que não é um veto da auditoria, e o que a ponte não guardou como desfazer', async () => {
			const m = mundo();
			const nao = await m.ponte.enviar({tipo: 'desfazer_veto', veto: 1, slug: 'x'});
			expect(!nao.ok && nao.erro).toMatch(/não é um veto da auditoria/);
			registrarVeto('x', agente, {ferramenta: 'auditoria', motivo: `${CENA}: x`, camada: 'auditoria'}, {raiz: m.raiz}); // de antes de a ponte abrir
			const sem = await m.ponte.enviar({tipo: 'desfazer_veto', veto: 5, slug: 'x'});
			expect(!sem.ok && sem.erro).toMatch(/Não há o que desfazer/);
		});
	});
});

describe('video_novo', () => {
	it('cria o vídeo (bun run novo), registra o pedido no briefing e abre a sessão com o pedido como primeiro prompt', async () => {
		const executar = executorFalso(({args}, cwd) => {
			const slug = args[2]!;
			mkdirSync(join(cwd, 'src', 'videos', slug), {recursive: true});
			gravarHistorico(cwd, slug, [ATE_O_TRATAMENTO[0]!]);
		});
		const m = mundo(ATE_O_TRATAMENTO, {executar, ids: ['nova']});
		const pedido = 'Um vídeo da validação do cartão para os gestores';
		const r = await m.ponte.enviar({tipo: 'video_novo', pedido, titulo: 'Validação do cartão', modelo: {provedor: 'openai', id: 'gpt-5'}});
		expect(r).toEqual({ok: true, sessao: 'nova', slug: 'validacao-do-cartao'});
		expect(executar.chamadas[0]).toMatchObject({comando: 'bun', args: ['run', 'novo', 'validacao-do-cartao', '--titulo', 'Validação do cartão']});
		expect(m.sessao().pedido).toMatchObject({slug: 'validacao-do-cartao', modelo: {provedor: 'openai', id: 'gpt-5'}});
		expect(m.sessao().prompts).toEqual([pedido]);
		expect((carregar('validacao-do-cartao', m.raiz) as Estado).briefing.pedido).toBe(pedido);
		expect(m.msgs.some((x) => x.tipo === 'lista')).toBe(true);
	});

	it('a marca escolhida vai para o `bun run novo --marca`, e o pedido aparece na conversa como a sua mensagem', async () => {
		const executar = executorFalso(({args}, cwd) => {
			mkdirSync(join(cwd, 'src', 'videos', args[2]!), {recursive: true});
			gravarHistorico(cwd, args[2]!, [ATE_O_TRATAMENTO[0]!]);
		});
		const m = mundo(ATE_O_TRATAMENTO, {executar, ids: ['nova']});
		await m.ponte.enviar({tipo: 'video_novo', pedido: 'p', titulo: 'Cartão', marca: 'pectrace'});
		expect(executar.chamadas[0]).toMatchObject({args: ['run', 'novo', 'cartao', '--marca', 'pectrace', '--titulo', 'Cartão']});
		expect(m.agente('nova')[0]).toEqual({tipo: 'usuario', texto: 'p', quando: 'agora'});
	});

	it('um título cujo slug já existe ganha um sufixo', async () => {
		const executar = executorFalso(({args}, cwd) => {
			mkdirSync(join(cwd, 'src', 'videos', args[2]!), {recursive: true});
			gravarHistorico(cwd, args[2]!, [ATE_O_TRATAMENTO[0]!]);
		});
		const m = mundo(ATE_O_TRATAMENTO, {executar});
		expect(await m.ponte.enviar({tipo: 'video_novo', pedido: 'p', titulo: 'X'})).toMatchObject({ok: true, slug: 'x-2'});
	});

	it('o `bun run novo` que falha é um erro da ação, sem sessão', async () => {
		const m = mundo(ATE_O_TRATAMENTO, {executar: executorFalso(() => ({codigo: 1, stderr: 'Marca inexistente'}))});
		const r = await m.ponte.enviar({tipo: 'video_novo', pedido: 'p', titulo: 'X'});
		expect(!r.ok && r.erro).toMatch(/Marca inexistente/);
		expect(m.adaptador.sessoes).toHaveLength(0);
	});

	it('slugificar tira acento e símbolo', () => {
		expect(slugificar('  Validação do Cartão — 2ª versão! ')).toBe('validacao-do-cartao-2a-versao');
		expect(slugificar('???')).toBe('video');
	});
});

describe('papéis', () => {
	it('um papel roda como outro processo do pi e vira uma sessão: progresso, resposta e fim', async () => {
		const executar = executorFalso(() => ({
			stdout: [
				JSON.stringify({type: 'tool_execution_start', toolName: 'read', args: {path: 'out/x.mp4'}}),
				JSON.stringify({type: 'message_end', message: {role: 'assistant', content: [{type: 'text', text: 'Revisão feita.'}], stopReason: 'stop'}}),
			].join('\n'),
		}));
		const m = mundo(
			[
				...ATE_O_TRATAMENTO.slice(0, 1),
				{tipo: 'fase_concluida', fase: 'pedido'},
				{tipo: 'fase_concluida', fase: 'pasta'},
				{tipo: 'fase_concluida', fase: 'material'},
				{tipo: 'fase_concluida', fase: 'tratamento'},
				{tipo: 'fase_concluida', fase: 'telas'},
			],
			{executar},
		);
		escrever(m.raiz, 'harness/papeis/revisor.md', readFileSync(join(import.meta.dirname, '..', '..', '..', 'papeis', 'revisor.md'), 'utf8'));
		const r = await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x', papel: 'revisor'});
		expect(r).toMatchObject({ok: true, slug: 'x'});
		const id = r.ok ? r.sessao! : '';
		await ate(() => m.msgs.some((x) => x.tipo === 'sessao' && x.viva === false));
		expect(m.agente(id)).toEqual([
			{tipo: 'turno_inicio', modelo: {provedor: 'anthropic', id: 'claude-opus-5-5'}, papel: 'revisor'},
			{tipo: 'ferramenta_inicio', chamada: 'revisor-1', nome: 'read', args: {path: 'out/x.mp4'}},
			{tipo: 'ferramenta_fim', chamada: 'revisor-1', ok: true, resumo: ''},
			{tipo: 'texto', delta: 'Revisão feita.'},
			{tipo: 'turno_fim'},
		]);
		expect(m.msgs.filter((x) => x.tipo === 'sessao').map((x) => (x.tipo === 'sessao' ? [x.viva, x.papel] : []))).toEqual([[true, 'revisor'], [false, 'revisor']]);
		expect(executar.chamadas[0]!.comando).toBe('pi');
		expect(m.adaptador.sessoes).toHaveLength(0); // nenhum processo do pi-acp
	});

	it('um papel que não existe, ou que não vale na fase do vídeo, é um erro da ação', async () => {
		const m = mundo();
		const nao = await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x', papel: 'inexistente'});
		expect(nao.ok).toBe(false);
	});
});

describe('fechar', () => {
	it('fecha o processo de cada sessão, para a vigia e recusa ações depois', async () => {
		const m = mundo(ATE_O_TRATAMENTO, {ids: ['s1', 's2']});
		mkdirSync(join(m.raiz, 'src', 'videos', 'y'), {recursive: true});
		gravarHistorico(m.raiz, 'y', [ATE_O_TRATAMENTO[0]!]);
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
		await m.ponte.enviar({tipo: 'sessao_nova', slug: 'y'});
		const [a, b] = m.adaptador.sessoes as [SessaoFalsa, SessaoFalsa];
		await m.ponte.fechar();
		expect([a.fechada, b.fechada]).toEqual([true, true]);
		const r = await m.ponte.enviar({tipo: 'listar'});
		expect(r.ok).toBe(false);
		const antes = m.msgs.length;
		anexar('x', {tipo: 'decisao', por: agente, texto: 'depois de fechar'}, {raiz: m.raiz});
		await new Promise((ok) => setTimeout(ok, 120));
		expect(m.msgs.length).toBe(antes);
		await m.ponte.fechar(); // idempotente
	});

	it('assinar devolve a função que cancela a assinatura', async () => {
		const m = mundo();
		const vistos: Mensagem[] = [];
		const cancelar = m.ponte.assinar((x) => vistos.push(x));
		await m.ponte.enviar({tipo: 'listar'});
		cancelar();
		await m.ponte.enviar({tipo: 'listar'});
		expect(vistos).toHaveLength(1);
	});
});
