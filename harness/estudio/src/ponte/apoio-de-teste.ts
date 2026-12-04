/**
 * Apoio dos testes que usam o pi de verdade: um provedor HTTP local que responde por roteiro (nenhum modelo pago, custo zero)
 * e um diretório de agente descartável que só conhece esse provedor. Vem do experimento em harness/experimentos/pi-acp.
 */
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {artefatoDe} from '../../../core/artefatos';
import {agente, raizDeTeste, type Passo} from '../../../core/fixtures';
import {join} from 'node:path';

export type RespostaDoRoteiro = {texto?: string; ferramenta?: {nome: string; args: unknown}; atrasoMs?: number; status?: number};
export type Requisicao = {n: number; passo: number; mensagens: unknown[]; /** O corpo inteiro do pedido: o modelo e o `reasoning_effort` que o pi mandou. */ corpo: Record<string, unknown>};

/** `passo` é quantas respostas de ferramenta a conversa já tem: o passo 0 é a primeira ida ao modelo do turno... e cresce a cada ferramenta. */
export type Roteiro = (requisicao: Requisicao) => RespostaDoRoteiro;

function sse(delta: Record<string, unknown>, fim: string) {
	const base = {id: 'roteiro', object: 'chat.completion.chunk', created: 0, model: 'fixo'};
	const partes = [
		{...base, choices: [{index: 0, delta, finish_reason: null}]},
		{...base, choices: [{index: 0, delta: {}, finish_reason: fim}], usage: {prompt_tokens: 1, completion_tokens: 1, total_tokens: 2}},
	];
	return `${partes.map((p) => `data: ${JSON.stringify(p)}\n\n`).join('')}data: [DONE]\n\n`;
}

export async function iniciarProvedorFalso(roteiro: Roteiro) {
	const requisicoes: Requisicao[] = [];
	const servidor = createServer((req, res) => {
		let corpo = '';
		req.on('data', (c) => (corpo += c));
		req.on('end', () => {
			void (async () => {
				let mensagens: {role?: string}[] = [];
				let inteiro: Record<string, unknown> = {};
				try {
					inteiro = JSON.parse(corpo) as Record<string, unknown>;
					mensagens = (inteiro.messages as {role?: string}[] | undefined) ?? [];
				} catch {}
				const requisicao: Requisicao = {n: requisicoes.length + 1, passo: mensagens.filter((m) => m.role === 'tool').length, mensagens, corpo: inteiro};
				requisicoes.push(requisicao);
				const r = roteiro(requisicao);
				if (r.atrasoMs) await new Promise((ok) => setTimeout(ok, r.atrasoMs));
				if (r.status) {
					res.writeHead(r.status).end('{"error":"falha do roteiro"}');
					return;
				}
				res.writeHead(200, {'content-type': 'text/event-stream'});
				if (r.ferramenta) {
					const chamada = [{index: 0, id: `call_${requisicao.n}`, type: 'function', function: {name: r.ferramenta.nome, arguments: JSON.stringify(r.ferramenta.args)}}];
					res.end(sse({role: 'assistant', content: null, tool_calls: chamada}, 'tool_calls'));
				} else res.end(sse({role: 'assistant', content: r.texto ?? 'resposta fixa do provedor local'}, 'stop'));
			})();
		});
	});
	await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
	const porta = (servidor.address() as AddressInfo).port;
	return {
		porta,
		requisicoes,
		parar: () =>
			new Promise<void>((ok) => {
				servidor.closeAllConnections();
				servidor.close(() => ok());
			}),
	};
}

export const MODELO_FALSO = {provedor: 'roteiro', id: 'fixo'};

/** Um diretório de agente que só tem o provedor falso (nenhuma extensão do usuário, nenhuma credencial) e uma casa vazia. */
export function prepararPi(porta: number) {
	const base = mkdtempSync(join(tmpdir(), 'estudio-ponte-'));
	const agente = join(base, 'agent');
	const casa = join(base, 'home');
	mkdirSync(agente, {recursive: true});
	mkdirSync(casa, {recursive: true});
	writeFileSync(
		join(agente, 'models.json'),
		JSON.stringify({
			providers: {
				roteiro: {
					baseUrl: `http://127.0.0.1:${porta}/v1`,
					api: 'openai-completions',
					apiKey: 'nenhuma',
					models: [
						{id: 'fixo', name: 'Resposta fixa local', reasoning: false, input: ['text'], contextWindow: 32000, maxTokens: 2000, cost: {input: 0, output: 0, cacheRead: 0, cacheWrite: 0}},
						// Um modelo que raciocina: o pi manda o nível como `reasoning_effort`, que o teste lê no corpo do pedido.
						{id: 'pensa', name: 'Resposta fixa que raciocina', reasoning: true, input: ['text'], contextWindow: 32000, maxTokens: 2000, cost: {input: 0, output: 0, cacheRead: 0, cacheWrite: 0}},
					],
				},
			},
		}),
	);
	writeFileSync(join(agente, 'settings.json'), JSON.stringify({quietStartup: true, enableSkillCommands: false, defaultProvider: 'roteiro', defaultModel: 'fixo'}, null, 2));
	const env: Record<string, string> = {
		PATH: process.env.PATH ?? '',
		HOME: casa,
		LANG: 'C.UTF-8',
		PI_CODING_AGENT_DIR: agente,
		PI_OFFLINE: '1',
		PI_SKIP_VERSION_CHECK: '1',
		PI_TELEMETRY: '0',
	};
	return {base, agente, casa, env, limpar: () => rmSync(base, {recursive: true, force: true, maxRetries: 10, retryDelay: 100})};
}

const pastasCriadas: string[] = [];
process.on('exit', () => pastasCriadas.forEach((p) => rmSync(p, {recursive: true, force: true})));

/**
 * Onde a ponte de um teste guarda `estudio.json` e lê o login do pi: pastas descartáveis. Sem elas a ponte leria as preferências de
 * verdade do dono (`~/.config/video-harness`), e o modelo, a pasta do template e o raciocínio dele mudariam o resultado do teste.
 */
export function pastasDeTeste(): {configuracao: string; pi: string} {
	const base = mkdtempSync(join(tmpdir(), 'estudio-config-teste-'));
	pastasCriadas.push(base);
	return {configuracao: join(base, 'config'), pi: join(base, 'pi')};
}

/**
 * Os passos com um render da prova revisável no fim (o `render_feito` e o item dele no feed): o revisor só abre preso a um render
 * assim. `arquivos` é o MP4 que o render registra, para escrever na raiz do teste (o hash precisa bater com o disco).
 */
export function comRenderDaProva(passos: Passo[]): {passos: Passo[]; arquivos: Record<string, string>} {
	const arquivos = {'out/x.mp4': 'mp4 da prova'};
	const artefato = artefatoDe(raizDeTeste('x', arquivos), 'out/x.mp4');
	const seq = passos.length + 1;
	return {
		arquivos,
		passos: [
			...passos,
			{tipo: 'render_feito', alcance: 'prova', artefato, por: agente},
			{tipo: 'item_publicado', item: `prova-${seq}`, tipoItem: 'prova', titulo: 'Prova', artefatos: [artefato], sessao: 's1', por: agente},
		],
	};
}
