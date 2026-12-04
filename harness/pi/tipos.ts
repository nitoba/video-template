/**
 * O pedaço da API de extensões do pi que `harness/pi/index.ts` usa, escrito à mão.
 *
 * O pi entrega `@earendil-works/pi-coding-agent` às extensões em tempo de execução (ele mapeia o pacote para a cópia dele), mas
 * o pacote não está nas dependências deste repositório, então o `bun run tipos` não o enxerga. Estes tipos são só a parte
 * usada, conferida contra a documentação do pi 1.6.1 (docs/extensions.md); a prova de que casam é carregar a extensão no pi de
 * verdade (`pi --mode rpc -e ./harness/pi/index.ts`).
 */
import type Type from 'typebox';

export type ConteudoDeTexto = {type: 'text'; text: string};
export type ResultadoDeFerramenta = {content: ConteudoDeTexto[]; details: unknown};

export type InterfaceDoPi = {
	notify(mensagem: string, tipo?: 'info' | 'warning' | 'error'): void;
	confirm(titulo: string, mensagem: string): Promise<boolean>;
	select(titulo: string, opcoes: string[]): Promise<string | undefined>;
	setStatus?(chave: string, texto: string | undefined): void;
};

export type EntradaDeSessao = {type: string; customType?: string; data?: unknown};

export type ContextoPi = {
	cwd: string;
	hasUI: boolean;
	ui: InterfaceDoPi;
	model?: {provider: string; id: string};
	sessionManager: {getSessionId(): string; getBranch(): EntradaDeSessao[]};
};

export type EventoToolCall = {toolName: string; toolCallId: string; input: Record<string, unknown>};
export type EventoBeforeAgentStart = {systemPrompt: string; prompt?: string};
export type EventoSessionStart = {reason: string};

export type DefinicaoDeFerramentaPi = {
	name: string;
	label: string;
	description: string;
	promptSnippet?: string;
	parameters: Type.TSchema;
	executionMode?: 'sequential' | 'parallel';
	execute(
		toolCallId: string,
		params: unknown,
		signal: AbortSignal | undefined,
		onUpdate: ((parcial: ResultadoDeFerramenta) => void) | undefined,
		ctx: ContextoPi,
	): Promise<ResultadoDeFerramenta>;
};

export type ExtensionAPI = {
	on(evento: 'tool_call', handler: (e: EventoToolCall, ctx: ContextoPi) => {block: true; reason?: string} | undefined | Promise<{block: true; reason?: string} | undefined>): unknown;
	on(evento: 'before_agent_start', handler: (e: EventoBeforeAgentStart, ctx: ContextoPi) => {systemPrompt: string} | undefined | Promise<{systemPrompt: string} | undefined>): unknown;
	on(evento: 'agent_end', handler: (e: unknown, ctx: ContextoPi) => void | Promise<void>): unknown;
	on(evento: 'session_start', handler: (e: EventoSessionStart, ctx: ContextoPi) => void | Promise<void>): unknown;
	registerTool(def: DefinicaoDeFerramentaPi): void;
	registerCommand(nome: string, opcoes: {description?: string; handler(args: string, ctx: ContextoPi): Promise<void> | void}): void;
	appendEntry(customType: string, data?: unknown): void;
	getAllTools?(): {name: string}[];
	getActiveTools?(): string[];
	sendUserMessage(conteudo: string, opcoes?: {deliverAs?: 'steer' | 'followUp'}): void;
};
