import {describe, expect, it} from 'vitest';
import type {EventoAgente} from './contrato';
import {Normalizador, textoDoConteudo, type AtualizacaoAcp} from './normalizar';

// Os payloads abaixo foram capturados do pi-acp@0.0.35 (pi 1.6.1) com o provedor local falso: nenhum modelo real.
const SEQUENCIA_READ: AtualizacaoAcp[] = [
	{toolCallId: 'call_2', title: 'read', kind: 'read', status: 'pending', locations: [{path: '/tmp/x/oi.txt'}], rawInput: {path: '/tmp/x/oi.txt'}, sessionUpdate: 'tool_call'},
	{toolCallId: 'call_2', status: 'in_progress', locations: [{path: '/tmp/x/oi.txt'}], rawInput: {path: '/tmp/x/oi.txt'}, sessionUpdate: 'tool_call_update'},
	{
		toolCallId: 'call_2',
		status: 'completed',
		content: [{content: {text: 'linha um\nlinha dois\n', type: 'text'}, type: 'content'}],
		rawOutput: {content: [{type: 'text', text: 'linha um\nlinha dois\n'}], structuredContent: 'linha um\nlinha dois\n'},
		sessionUpdate: 'tool_call_update',
	},
];

const SEQUENCIA_BASH: AtualizacaoAcp[] = [
	{toolCallId: 'call_1', title: 'echo ola', kind: 'execute', status: 'pending', content: [{terminalId: 'call_1', type: 'terminal'}], _meta: {terminal_info: {terminal_id: 'call_1', cwd: '/tmp/x'}}, sessionUpdate: 'tool_call'},
	{toolCallId: 'call_1', kind: 'execute', status: 'in_progress', title: 'echo ola', sessionUpdate: 'tool_call_update'},
	{toolCallId: 'call_1', status: 'in_progress', _meta: {}, sessionUpdate: 'tool_call_update'},
	{toolCallId: 'call_1', status: 'in_progress', _meta: {terminal_output: {terminal_id: 'call_1', data: 'ola\n'}}, sessionUpdate: 'tool_call_update'},
	{toolCallId: 'call_1', status: 'completed', _meta: {terminal_exit: {terminal_id: 'call_1', exit_code: 0, signal: null}}, sessionUpdate: 'tool_call_update'},
];

const SEQUENCIA_BARRADA: AtualizacaoAcp[] = [
	{toolCallId: 'call_1', title: 'write', kind: 'edit', status: 'pending', locations: [{path: '/tmp/x/x.txt'}], rawInput: {path: 'x.txt', content: 'a'}, sessionUpdate: 'tool_call'},
	{toolCallId: 'call_1', status: 'in_progress', locations: [{path: '/tmp/x/x.txt'}], rawInput: {path: 'x.txt', content: 'a'}, sessionUpdate: 'tool_call_update'},
	{
		toolCallId: 'call_1',
		status: 'failed',
		content: [{content: {text: 'Nenhum vídeo nesta sessão: crie um com video_criar.', type: 'text'}, type: 'content'}],
		rawOutput: {content: [{type: 'text', text: 'Nenhum vídeo nesta sessão: crie um com video_criar.'}], details: {}},
		sessionUpdate: 'tool_call_update',
	},
];

function rodar(atualizacoes: AtualizacaoAcp[]): EventoAgente[] {
	const n = new Normalizador();
	return atualizacoes.flatMap((u) => n.normalizar(u));
}

describe('normalizar: texto, raciocínio, contexto', () => {
	it('uma mensagem do agente vira `texto`', () => {
		expect(rodar([{content: {text: 'resposta fixa', type: 'text'}, sessionUpdate: 'agent_message_chunk'}])).toEqual([{tipo: 'texto', delta: 'resposta fixa'}]);
	});

	it('o raciocínio vira `raciocinio`', () => {
		expect(rodar([{content: {text: 'pensando', type: 'text'}, sessionUpdate: 'agent_thought_chunk'}])).toEqual([{tipo: 'raciocinio', delta: 'pensando'}]);
	});

	it('o uso do contexto vira `contexto`', () => {
		expect(rodar([{used: 4314, size: 32000, sessionUpdate: 'usage_update'}])).toEqual([{tipo: 'contexto', usado: 4314, janela: 32000}]);
	});

	it('um plano vira passos, feitos os concluídos', () => {
		const ev = rodar([{sessionUpdate: 'plan', entries: [{content: 'ler o guia', priority: 'high', status: 'completed'}, {content: 'escrever a cena', priority: 'medium', status: 'pending'}]}]);
		expect(ev).toEqual([{tipo: 'plano', passos: [{texto: 'ler o guia', feito: true}, {texto: 'escrever a cena', feito: false}]}]);
	});

	it('o que não é conversa (título, comandos, fila, replay) não vira nada', () => {
		const ruido: AtualizacaoAcp[] = [
			{_meta: {piAcp: {queueDepth: 0, running: true}}, sessionUpdate: 'session_info_update'},
			{title: 'oi', updatedAt: '2026-11-26T20:23:14.967Z', sessionUpdate: 'session_info_update'},
			{availableCommands: [{name: 'compact', description: 'x'}], sessionUpdate: 'available_commands_update'},
			{content: {text: 'o que o humano disse antes', type: 'text'}, sessionUpdate: 'user_message_chunk'},
		];
		expect(rodar(ruido)).toEqual([]);
	});

	it('as frases que o adaptador escreve por conta própria (fila, retomada) não são fala do agente', () => {
		const frases = ['Queued message (position 1).', 'Starting queued message. (0 remaining)', 'Cleared queued prompts.', 'Retry finished, resuming.', 'Automatic compaction finished; context was summarized to continue the session.'];
		expect(rodar(frases.map((text) => ({content: {text, type: 'text'}, sessionUpdate: 'agent_message_chunk'})))).toEqual([]);
	});

	it('a retentativa do pi (o provedor falhou) vira `erro`', () => {
		const ev = rodar([{content: {text: 'Retrying (attempt 1/3, waiting 2s)...', type: 'text'}, sessionUpdate: 'agent_message_chunk'}]);
		expect(ev).toEqual([{tipo: 'erro', texto: 'Retrying (attempt 1/3, waiting 2s)...'}]);
	});

	it('uma notificação da extensão só vira evento se for um erro (a auditoria já tem o evento `veto`)', () => {
		const aviso = (level: string) => ({content: {text: 'A auditoria achou 1 alteração', type: 'text'}, _meta: {piAcp: {notify: {level}}}, sessionUpdate: 'agent_message_chunk'}) as AtualizacaoAcp;
		expect(rodar([aviso('warning'), aviso('info')])).toEqual([]);
		expect(rodar([aviso('error')])).toEqual([{tipo: 'erro', texto: 'A auditoria achou 1 alteração'}]);
	});
});

describe('normalizar: ferramentas', () => {
	it('read: começa quando roda, com os argumentos completos, e termina com o texto lido', () => {
		expect(rodar(SEQUENCIA_READ)).toEqual([
			{tipo: 'ferramenta_inicio', chamada: 'call_2', nome: 'read', args: {path: '/tmp/x/oi.txt'}},
			{tipo: 'ferramenta_fim', chamada: 'call_2', ok: true, resumo: 'linha um\nlinha dois'},
		]);
	});

	it('uma chamada ainda pendente (o modelo está escrevendo os argumentos) não aparece antes de rodar', () => {
		expect(rodar(SEQUENCIA_READ.slice(0, 1))).toEqual([]);
	});

	it('bash: o título é o comando, a saída do terminal vira progresso e resumo', () => {
		expect(rodar(SEQUENCIA_BASH)).toEqual([
			{tipo: 'ferramenta_inicio', chamada: 'call_1', nome: 'bash', args: {command: 'echo ola'}},
			{tipo: 'ferramenta_progresso', chamada: 'call_1', texto: 'ola\n'},
			{tipo: 'ferramenta_fim', chamada: 'call_1', ok: true, resumo: 'ola'},
		]);
	});

	it('uma ferramenta recusada falha com o motivo no resumo', () => {
		expect(rodar(SEQUENCIA_BARRADA)).toEqual([
			{tipo: 'ferramenta_inicio', chamada: 'call_1', nome: 'write', args: {path: 'x.txt', content: 'a'}},
			{tipo: 'ferramenta_fim', chamada: 'call_1', ok: false, resumo: 'Nenhum vídeo nesta sessão: crie um com video_criar.'},
		]);
	});

	it('o progresso de uma ferramenta do harness (render, conferir) vira `ferramenta_progresso`', () => {
		const ev = rodar([
			{toolCallId: 'c', title: 'render', kind: 'other', status: 'pending', rawInput: {}, sessionUpdate: 'tool_call'},
			{toolCallId: 'c', status: 'in_progress', rawInput: {}, sessionUpdate: 'tool_call_update'},
			{toolCallId: 'c', status: 'in_progress', content: [{type: 'content', content: {type: 'text', text: 'Frame 120/900'}}], sessionUpdate: 'tool_call_update'},
		]);
		expect(ev.at(-1)).toEqual({tipo: 'ferramenta_progresso', chamada: 'c', texto: 'Frame 120/900'});
	});

	it('uma edição vira "edição em <arquivo>" quando o ACP traz o diff', () => {
		const ev = rodar([
			{toolCallId: 'e', title: 'edit', kind: 'edit', status: 'in_progress', rawInput: {path: 'a.tsx'}, sessionUpdate: 'tool_call'},
			{toolCallId: 'e', status: 'completed', content: [{type: 'diff', path: 'a.tsx', oldText: 'a', newText: 'b'}], sessionUpdate: 'tool_call_update'},
		]);
		expect(ev.at(-1)).toMatchObject({tipo: 'ferramenta_fim', ok: true, resumo: 'edição em a.tsx'});
	});

	it('um resumo longo é cortado', () => {
		const longo = 'x'.repeat(5000);
		const ev = rodar([{toolCallId: 'l', title: 'read', kind: 'read', status: 'completed', content: [{type: 'content', content: {type: 'text', text: longo}}], sessionUpdate: 'tool_call'}]);
		const fim = ev.find((e) => e.tipo === 'ferramenta_fim');
		expect(fim?.tipo === 'ferramenta_fim' && fim.resumo.length).toBeLessThanOrEqual(600);
	});

	it('duas chamadas em paralelo não se misturam, e a segunda sequência recomeça limpa', () => {
		const n = new Normalizador();
		const a = SEQUENCIA_READ.map((u) => ({...u, toolCallId: 'A'}));
		const b = SEQUENCIA_BASH.map((u) => ({...u, toolCallId: 'B'}));
		const ev = [a[0]!, b[0]!, a[1]!, b[1]!, b[3]!, a[2]!, b[4]!].flatMap((u) => n.normalizar(u));
		expect(ev.filter((e) => e.tipo === 'ferramenta_fim')).toEqual([
			{tipo: 'ferramenta_fim', chamada: 'A', ok: true, resumo: 'linha um\nlinha dois'},
			{tipo: 'ferramenta_fim', chamada: 'B', ok: true, resumo: 'ola'},
		]);
	});

	it('textoDoConteudo lê texto e diff e ignora o resto', () => {
		expect(textoDoConteudo([{type: 'terminal', terminalId: 't'}, {type: 'content', content: {type: 'text', text: 'a'}}])).toBe('a');
		expect(textoDoConteudo(undefined)).toBe('');
	});
});
