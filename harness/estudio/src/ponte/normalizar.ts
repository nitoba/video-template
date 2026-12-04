/**
 * Normaliza o `session/update` do ACP (como o pi-acp o emite) em `EventoAgente`. Pura: nenhum I/O, nenhum relógio.
 *
 * O pi-acp emite uma chamada de ferramenta em partes: `tool_call` (pending, com os argumentos ainda parciais) quando o
 * modelo começa a escrevê-la, `tool_call_update` com os argumentos completos, `in_progress` quando a ferramenta roda,
 * e `completed`/`failed` no fim. O normalizador guarda o estado de cada chamada e só emite `ferramenta_inicio` quando ela
 * começa a rodar (com os argumentos completos), então uma chamada barrada antes de rodar ainda aparece, inteira, no fim.
 */
import type {EventoAgente} from './contrato';

export type AtualizacaoAcp = {sessionUpdate: string} & Record<string, unknown>;

type Chamada = {nome: string; args: unknown; iniciada: boolean; saida: string};

const ROTULO_MAX = 600;

const objeto = (v: unknown): Record<string, unknown> | undefined => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined);
const texto = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

const corta = (s: string, n = ROTULO_MAX): string => {
	const t = s.trim();
	return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** O texto de uma lista de `ToolCallContent` do ACP: texto, diff (vira "edição em <arquivo>"). */
export function textoDoConteudo(conteudo: unknown): string {
	if (!Array.isArray(conteudo)) return '';
	return conteudo
		.flatMap((c) => {
			const o = objeto(c);
			if (!o) return [];
			if (o.type === 'diff') return [`edição em ${texto(o.path) ?? 'arquivo'}`];
			const interno = objeto(o.content);
			const t = texto(interno?.text) ?? texto(o.text);
			return t ? [t] : [];
		})
		.join('\n');
}

/** O texto de um resultado cru do pi (`{content: [{type: 'text', text}]}`), quando o ACP não trouxe `content`. */
function textoDoResultado(bruto: unknown): string {
	const o = objeto(bruto);
	if (!o) return typeof bruto === 'string' ? bruto : '';
	if (Array.isArray(o.content)) {
		const partes = o.content.flatMap((c) => {
			const t = texto(objeto(c)?.text);
			return t ? [t] : [];
		});
		if (partes.length) return partes.join('');
	}
	return texto(o.stdout) ?? texto(o.output) ?? '';
}

function nomeEArgs(u: Record<string, unknown>): {nome: string; args: unknown} {
	const titulo = texto(u.title) ?? 'ferramenta';
	// O pi-acp põe o comando no título de uma ferramenta de execução (`kind: execute`); o nome da ferramenta é bash.
	if (u.kind === 'execute') return {nome: 'bash', args: u.rawInput ?? {command: titulo}};
	return {nome: titulo, args: u.rawInput};
}

export class Normalizador {
	private readonly chamadas = new Map<string, Chamada>();

	normalizar(u: AtualizacaoAcp): EventoAgente[] {
		switch (u.sessionUpdate) {
			case 'agent_message_chunk':
				return this.mensagem(u);
			case 'agent_thought_chunk': {
				const delta = texto(objeto(u.content)?.text);
				return delta ? [{tipo: 'raciocinio', delta}] : [];
			}
			case 'plan':
				return this.plano(u);
			case 'tool_call':
				return this.ferramenta(u, true);
			case 'tool_call_update':
				return this.ferramenta(u, false);
			case 'usage_update':
				return typeof u.used === 'number' && typeof u.size === 'number' ? [{tipo: 'contexto', usado: u.used, janela: u.size}] : [];
			default:
				// session_info_update, available_commands_update, config_option_update, current_mode_update e user_message_chunk
				// (o replay do session/load) não são conversa nova.
				return [];
		}
	}

	private mensagem(u: AtualizacaoAcp): EventoAgente[] {
		const delta = texto(objeto(u.content)?.text);
		if (!delta) return [];
		const aviso = objeto(objeto(objeto(u._meta)?.piAcp)?.notify);
		if (aviso) return aviso.level === 'error' ? [{tipo: 'erro', texto: delta}] : []; // as notificações da extensão: a auditoria já vira evento `veto`
		if (/^Retrying(\.\.\.| \(attempt )/.test(delta)) return [{tipo: 'erro', texto: delta}]; // o provedor falhou; o pi tenta de novo
		if (RUIDO_DO_ADAPTADOR.some((r) => r.test(delta))) return [];
		return [{tipo: 'texto', delta}];
	}

	private plano(u: AtualizacaoAcp): EventoAgente[] {
		if (!Array.isArray(u.entries)) return [];
		const passos = u.entries.flatMap((e) => {
			const o = objeto(e);
			const t = texto(o?.content);
			return t ? [{texto: t, feito: o?.status === 'completed'}] : [];
		});
		return [{tipo: 'plano', passos}];
	}

	private ferramenta(u: AtualizacaoAcp, nova: boolean): EventoAgente[] {
		const id = texto(u.toolCallId);
		if (!id) return [];
		const status = texto(u.status);
		let c = this.chamadas.get(id);
		if (!c) {
			c = {...nomeEArgs(u), iniciada: false, saida: ''};
			this.chamadas.set(id, c);
		} else if (!nova) {
			// as atualizações trazem só o que mudou: os argumentos completos chegam num `rawInput` tardio
			if (u.rawInput !== undefined) c.args = u.rawInput;
		}

		const saida: EventoAgente[] = [];
		const rodando = status === 'in_progress' || status === 'completed' || status === 'failed';
		if (rodando && !c.iniciada) {
			c.iniciada = true;
			saida.push({tipo: 'ferramenta_inicio', chamada: id, nome: c.nome, args: c.args ?? {}});
		}

		const meta = objeto(u._meta);
		const terminal = texto(objeto(meta?.terminal_output)?.data);
		if (terminal) c.saida += terminal;

		if (status === 'completed' || status === 'failed') {
			const doConteudo = textoDoConteudo(u.content);
			const resumo = corta(doConteudo || c.saida || textoDoResultado(u.rawOutput));
			saida.push({tipo: 'ferramenta_fim', chamada: id, ok: status === 'completed', resumo});
			this.chamadas.delete(id);
		} else if (status === 'in_progress') {
			const progresso = terminal ?? textoDoConteudo(u.content);
			if (progresso) saida.push({tipo: 'ferramenta_progresso', chamada: id, texto: progresso});
		}
		return saida;
	}
}

/** O que o adaptador escreve por conta própria (fila, retentativa, compactação): não é fala do agente. */
const RUIDO_DO_ADAPTADOR = [/^Queued message \(position \d+\)\.?$/, /^Starting queued message\./, /^Cleared queued prompts\.?$/, /^Retry finished, resuming\.?$/, /^Context nearing limit, running automatic compaction/, /^Automatic compaction finished/];
