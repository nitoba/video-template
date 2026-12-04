/**
 * Cliente ACP (Bun) para os adaptadores `pi-acp`. Prova, sem chamar modelo, o caminho que o Estúdio vai usar:
 * initialize -> session/new -> comandos disponíveis -> session/prompt "/video ferramentas" -> session/load -> encerrar.
 *
 * Uso: bun cliente.ts <adaptador> [--comando "/video ferramentas"] [--runtime bun|node] [--roteiro ferramentas] [--portao] [--recusar] [--seguinte] [--concorrencia]
 *
 * Nada chega a um provedor: o pi roda com PI_OFFLINE, num diretório de agente descartável (sem auth.json, sem
 * extensões globais) e só com a extensão do harness. Os adaptadores exigem que o pi tenha um modelo configurado
 * (senão session/new responde "authentication required"), então o único provedor é um servidor HTTP local deste
 * arquivo, com resposta fixa e custo zero. `/video ferramentas` é comando de extensão, o pi o responde antes de
 * qualquer modelo: o servidor local fecha o relatório com 0 requisições. Com `--roteiro ferramentas` ele devolve
 * chamadas de ferramenta fixas (read, bash, write) para provar o que o adaptador faz com permissão, fs e terminal.
 */
import {client, methods, ndJsonStream, PROTOCOL_VERSION} from '@agentclientprotocol/sdk';
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

const AQUI = import.meta.dir;
// harness/experimentos/pi-acp -> raiz do repositório
const RAIZ = resolve(AQUI, '../../..');
const EXTENSAO = join(RAIZ, 'harness/pi/index.ts');
const PI = process.env.PI_BIN ?? join(process.env.HOME ?? '', '.bun/bin/pi');

type Adaptador = {pacote: string; entrada: string; nota: string; nativo?: boolean};
const ADAPTADORES: Record<string, Adaptador> = {
	svkozak: {pacote: 'pi-acp@0.0.35', entrada: 'node_modules/pi-acp/dist/index.js', nota: 'sobe `pi --mode rpc` como filho'},
	geohar: {pacote: '@geohar/pi-acp@0.4.0', entrada: 'node_modules/@geohar/pi-acp/dist/index.js', nota: 'fork do svkozak, sobe `pi --mode rpc`'},
	victor: {pacote: '@victor-software-house/pi-acp@0.17.1', entrada: 'node_modules/@victor-software-house/pi-acp/dist/index.mjs', nota: 'embute o SDK do pi'},
	acpinator: {pacote: 'pi-acpinator@0.1.0', entrada: 'node_modules/@ahmadsandid/pi-acpinator-linux-x64/bin/pi-acpinator', nota: 'binário Rust, sobe `pi --mode rpc` com uma extensão de permissão', nativo: true},
};

const args = process.argv.slice(2);
const nome = args[0] ?? '';
const opcao = (n: string) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : undefined);
const comando = opcao('comando') ?? (opcao('roteiro') ? 'execute o roteiro' : '/video ferramentas');
const runtime = opcao('runtime') ?? 'bun';
const roteiro = opcao('roteiro');
const TEMPO_PROMPT = Number(opcao('tempo-prompt') ?? 20_000);
const binario = opcao('binario');
if (!ADAPTADORES[nome] && !binario) {
	console.error(`Uso: bun cliente.ts <${Object.keys(ADAPTADORES).join('|')}> [--binario <caminho> --nome <rotulo>] [--comando "..."] [--runtime bun|node] [--roteiro ferramentas]`);
	process.exit(2);
}

const log = (rotulo: string, ...resto: unknown[]) => console.log(`[${rotulo}]`, ...resto);
const curto = (v: unknown, n = 160) => {
	const s = typeof v === 'string' ? v : JSON.stringify(v);
	return s.length > n ? `${s.slice(0, n)}…(+${s.length - n})` : s;
};
const comTempo = <T>(p: Promise<T>, ms: number, o: string) =>
	Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error(`tempo esgotado (${ms} ms) em ${o}`)), ms))]);


/** Provedor falso local. Conta requisições; no roteiro "ferramentas" pede read, bash e write antes de responder. */
type Requisicao = {n: number; passo: number};
const requisicoes: Requisicao[] = [];
function sse(delta: Record<string, unknown>, fim: string | null) {
	const base = {id: 'roteiro', object: 'chat.completion.chunk', created: 0, model: 'fixo'};
	const partes = [{...base, choices: [{index: 0, delta, finish_reason: null}]}];
	if (fim) partes.push({...base, choices: [{index: 0, delta: {}, finish_reason: fim}], usage: {prompt_tokens: 1, completion_tokens: 1, total_tokens: 2}} as never);
	return `${partes.map((p) => `data: ${JSON.stringify(p)}\n\n`).join('')}${fim ? 'data: [DONE]\n\n' : ''}`;
}
function iniciarProvedor(cenario: string | undefined, arquivoDeEscrita: string) {
	return Bun.serve({
		port: 0,
		hostname: '127.0.0.1',
		async fetch(req) {
			const corpo: any = await req.json().catch(() => ({}));
			const passo = (corpo.messages ?? []).filter((m: any) => m.role === 'tool').length;
			requisicoes.push({n: requisicoes.length + 1, passo});
			if (JSON.stringify(corpo.messages ?? []).includes('lento')) await Bun.sleep(4000);
			console.log(`[PROVEDOR-LOCAL] requisição #${requisicoes.length} (passo ${passo}) ${req.method} ${new URL(req.url).pathname}`);
			const chamadas: [string, unknown][] = [
				['read', {path: join(RAIZ, 'package.json'), limit: 3}],
				['bash', {command: 'echo ola-do-roteiro'}],
				['write', {path: arquivoDeEscrita, content: 'escrito pelo roteiro\n'}],
			];
			const cabecalhos = {'content-type': 'text/event-stream'};
			if (cenario === 'ferramentas' && passo < chamadas.length) {
				const [nome, argumentos] = chamadas[passo]!;
				const tc = [{index: 0, id: `call_${passo}`, type: 'function', function: {name: nome, arguments: JSON.stringify(argumentos)}}];
				return new Response(sse({role: 'assistant', content: null, tool_calls: tc}, 'tool_calls'), {headers: cabecalhos});
			}
			return new Response(sse({role: 'assistant', content: 'resposta fixa do provedor local'}, 'stop'), {headers: cabecalhos});
		},
	});
}

/** Diretório de agente descartável: só a extensão do harness, nada do usuário, nada de rede. */
function prepararAmbiente(porta: number) {
	const base = mkdtempSync(join(tmpdir(), 'pi-acp-exp-'));
	const agente = join(base, 'agent');
	const casa = join(base, 'home');
	mkdirSync(agente, {recursive: true});
	mkdirSync(casa, {recursive: true});
	const settings: Record<string, unknown> = {extensions: args.includes('--portao') ? [join(AQUI, 'portao-permissao.ts'), EXTENSAO] : [EXTENSAO], quietStartup: true, enableSkillCommands: false};
	settings.defaultProvider = 'roteiro';
	settings.defaultModel = 'fixo';
	writeFileSync(
		join(agente, 'models.json'),
		JSON.stringify({providers: {roteiro: {baseUrl: `http://127.0.0.1:${porta}/v1`, api: 'openai-completions', apiKey: 'nenhuma', models: [{id: 'fixo', name: 'Resposta fixa local', reasoning: false, input: ['text'], contextWindow: 32000, maxTokens: 2000, cost: {input: 0, output: 0, cacheRead: 0, cacheWrite: 0}}]}}}),
	);
	writeFileSync(join(agente, 'settings.json'), JSON.stringify(settings, null, 2));
	const env: Record<string, string> = {
		PATH: process.env.PATH ?? '',
		HOME: casa,
		LANG: 'C.UTF-8',
		PI_CODING_AGENT_DIR: agente,
		PI_OFFLINE: '1',
		PI_SKIP_VERSION_CHECK: '1',
		PI_TELEMETRY: '0',
		PI_ACP_PI_COMMAND: PI,
		PI_ACPINATOR_PI_BIN: PI,
	};
	return {base, agente, env};
}

function descendentes(pid: number): number[] {
	const r = spawnSync('pgrep', ['-P', String(pid)], {encoding: 'utf8'});
	const filhos = r.stdout.split('\n').filter(Boolean).map(Number);
	return filhos.flatMap((f) => [f, ...descendentes(f)]);
}
const vivo = (pid: number) => existsSync(`/proc/${pid}`) && !readFileSync(`/proc/${pid}/stat`, 'utf8').includes(') Z');

type Sessao = {id: string; novaResposta: any};
const resumo: Record<string, unknown> = {adaptador: nome || binario, runtime, comando};

async function executar(env: Record<string, string>, fase: 'principal' | 'recarga', sessaoAnterior?: string) {
	const adp = ADAPTADORES[nome];
	const alvo = binario ? binario.split(' ') : adp!.nativo ? [join(AQUI, adp!.entrada)] : [runtime, join(AQUI, adp!.entrada)];
	log(fase, `spawn: ${alvo.join(' ')}`);
	const filho = Bun.spawn(alvo, {cwd: RAIZ, env, stdin: 'pipe', stdout: 'pipe', stderr: 'pipe'});
	let erroAdaptador = '';
	void (async () => {
		const dec = new TextDecoder();
		for await (const pedaco of filho.stderr) erroAdaptador += dec.decode(pedaco);
	})();

	const saida = new WritableStream<Uint8Array>({
		write(c) {
			filho.stdin.write(c);
			filho.stdin.flush();
		},
		close() {
			filho.stdin.end();
		},
	});
	const stream = ndJsonStream(saida, filho.stdout);

	const atualizacoes: any[] = [];
	const permissoes: any[] = [];
	const delegacoes: string[] = [];
	let comandosDisponiveis: any[] | undefined;
	const ferramentas: {id: string; status: string; saida: string}[] = [];
	const info: Record<string, unknown> = {};

	const app = client({name: 'estudio-experimento'})
		.onNotification(methods.client.session.update, ({params}) => {
			const u: any = params.update;
			atualizacoes.push(u);
			if (u.sessionUpdate === 'available_commands_update') comandosDisponiveis = u.availableCommands;
			const texto = u.content?.text ?? u.title ?? (u.availableCommands ? `${u.availableCommands.length} comandos` : '');
			log('update', u.sessionUpdate, curto(texto), u._meta ? `meta=${curto(u._meta)}` : '');
			if (fase === 'principal' && !info.prompt && u.sessionUpdate === 'tool_call_update' && (u.status === 'completed' || u.status === 'failed')) {
				const saida = (u.content ?? []).map((c: any) => c.content?.text ?? c.text ?? '').join(' ').trim() || curto(u.rawOutput ?? '', 200);
				ferramentas.push({id: u.toolCallId, status: u.status, saida: curto(saida, 220)});
				log('ferramenta', u.toolCallId, u.status, curto(saida, 220));
			}
		})
		.onRequest(methods.client.session.requestPermission, ({params}) => {
			permissoes.push(params);
			log('PERMISSAO', curto(params.toolCall), curto(params.options));
			const permitir = args.includes('--recusar') ? (params.options.find((o: any) => o.kind.startsWith('reject')) ?? params.options[0]) : (params.options.find((o: any) => o.kind === 'allow_once') ?? params.options[0]);
			return {outcome: {outcome: 'selected', optionId: permitir!.optionId}};
		})
		.onRequest(methods.client.fs.readTextFile, ({params}) => {
			delegacoes.push(`fs/read_text_file ${params.path}`);
			log('FS', 'read_text_file', params.path);
			return {content: readFileSync(params.path, 'utf8')};
		})
		.onRequest(methods.client.fs.writeTextFile, ({params}) => {
			delegacoes.push(`fs/write_text_file ${params.path}`);
			log('FS', 'write_text_file RECUSADO', params.path);
			throw new Error('experimento: escrita recusada');
		})
		.onRequest(methods.client.terminal.create, ({params}) => {
			delegacoes.push(`terminal/create ${params.command}`);
			log('TERMINAL', 'create RECUSADO', params.command);
			throw new Error('experimento: terminal recusado');
		});

	const conexao = app.connect(stream);
	const ag = conexao.agent;
	let sessao: Sessao | undefined;
	let encerrouSozinho = false;
	let sinal = 'nenhum';
	let orfaos: number[] = [];
	try {
		const ini: any = await comTempo(
			ag.request(methods.agent.initialize, {
				protocolVersion: PROTOCOL_VERSION,
				clientCapabilities: {fs: {readTextFile: true, writeTextFile: true}, terminal: true},
				clientInfo: {name: 'estudio-experimento', version: '0.0.0'},
			}),
			30_000,
			'initialize',
		);
		log('initialize', curto(ini, 1500));
		info.initialize = {protocolVersion: ini.protocolVersion, agentInfo: ini.agentInfo, agentCapabilities: ini.agentCapabilities, authMethods: ini.authMethods?.map((m: any) => m.id ?? m.type)};

		if (fase === 'recarga') {
			// processo novo: o adaptador precisa reencontrar a sessão no disco
			const t0 = Date.now();
			try {
				const r: any = await comTempo(ag.request(methods.agent.session.load, {sessionId: sessaoAnterior!, cwd: RAIZ, mcpServers: []}), 30_000, 'session/load');
				info.load = {ok: true, ms: Date.now() - t0, replay: atualizacoes.map((u) => u.sessionUpdate), resposta: curto(r, 300)};
			} catch (e: any) {
				info.load = {ok: false, erro: String(e?.message ?? e), dados: curto(e?.data ?? '', 300)};
				log('load', 'FALHOU', info.load);
			}
		} else {
			const nova: any = await comTempo(ag.request(methods.agent.session.new, {cwd: RAIZ, mcpServers: []}), 60_000, 'session/new');
			sessao = {id: nova.sessionId, novaResposta: nova};
			log('session/new', curto({sessionId: nova.sessionId, modes: nova.modes?.currentModeId, models: nova.models?.currentModelId, configOptions: nova.configOptions?.map((o: any) => o.id)}, 600));
			info.sessionNew = {sessionId: nova.sessionId, modes: nova.modes?.availableModes?.map((m: any) => m.id), modelos: nova.models?.availableModels?.length, configOptions: nova.configOptions?.map((o: any) => o.id)};

			// os comandos chegam como notificação logo depois do session/new
			for (let i = 0; i < 100 && !comandosDisponiveis; i++) await Bun.sleep(50);
			const nomes = comandosDisponiveis?.map((c: any) => c.name) ?? [];
			info.comandos = {total: nomes.length, video: nomes.includes('video'), aprovar: nomes.includes('aprovar'), nomes};
			log('comandos', nomes.length ? nomes.join(' ') : '(nenhum recebido)');

			/** Envia um prompt; se o turno não fecha no prazo, tenta session/cancel e diz se isso destravou a sessão. */
			const perguntar = async (texto: string, cancelaSeTravar: boolean) => {
				const antes = atualizacoes.length;
				const t0 = Date.now();
				log('session/prompt', JSON.stringify(texto));
				const pedido = ag.request(methods.agent.session.prompt, {sessionId: sessao!.id, prompt: [{type: 'text', text: texto}]}) as Promise<any>;
				pedido.catch(() => {});
				const dado: Record<string, unknown> = {};
				try {
					const r = await comTempo(pedido, TEMPO_PROMPT, 'session/prompt');
					dado.stopReason = r.stopReason;
					dado.ms = Date.now() - t0;
				} catch (e: any) {
					dado.erro = String(e?.message ?? e);
					log('prompt', 'NÃO FECHOU', dado.erro);
					if (cancelaSeTravar) {
						await ag.notify(methods.agent.session.cancel, {sessionId: sessao!.id});
						try {
							const r = await comTempo(pedido, 10_000, 'session/prompt depois do cancel');
							dado.aposCancel = `fechou com stopReason=${r.stopReason}`;
						} catch (e2: any) {
							dado.aposCancel = `continuou travado (${String(e2?.message ?? e2)})`;
						}
						log('cancel', String(dado.aposCancel));
					}
				}
				const novas = atualizacoes.slice(antes);
				dado.tipos = novas.map((u) => u.sessionUpdate);
				dado.texto = novas.filter((u) => u.sessionUpdate === 'agent_message_chunk').map((u) => u.content?.text ?? '').join('');
				return dado;
			};
			info.prompt = await perguntar(comando, true);
			if (args.includes('--seguinte')) info.promptSeguinte = await perguntar('ola', false);
			if (args.includes('--concorrencia')) {
				// Duas sessões no mesmo processo do adaptador: abrir a segunda mata o turno da primeira?
				const pedidoA = ag.request(methods.agent.session.prompt, {sessionId: sessao.id, prompt: [{type: 'text', text: 'lento'}]}) as Promise<any>;
				pedidoA.catch(() => {});
				await Bun.sleep(1500);
				const t1 = Date.now();
				const b: any = await comTempo(ag.request(methods.agent.session.new, {cwd: RAIZ, mcpServers: []}), 30_000, 'session/new B');
				log('concorrência', `sessão B criada (${b.sessionId}) em ${Date.now() - t1} ms, com o turno de A em andamento`);
				try {
					const r = await comTempo(pedidoA, 15_000, 'turno de A');
					info.concorrencia = {turnoDeA: `fechou com stopReason=${r.stopReason}`, respondeu: atualizacoes.some((u) => u.content?.text === 'resposta fixa do provedor local')};
				} catch (e: any) {
					info.concorrencia = {turnoDeA: `NÃO fechou: ${String(e?.message ?? e)}`};
				}
				log('concorrência', curto(info.concorrencia, 400));
			}
			// load na mesma conexão (a sessão ainda está viva na memória do adaptador)
			if (ini.agentCapabilities?.loadSession) {
				const t1 = Date.now();
				const antesLoad = atualizacoes.length;
				try {
					await comTempo(ag.request(methods.agent.session.load, {sessionId: sessao.id, cwd: RAIZ, mcpServers: []}), 30_000, 'session/load (mesma conexão)');
					info.loadMesmaConexao = {ok: true, ms: Date.now() - t1, replay: atualizacoes.slice(antesLoad).map((u) => u.sessionUpdate)};
				} catch (e: any) {
					info.loadMesmaConexao = {ok: false, erro: String(e?.message ?? e)};
				}
				log('load(mesma conexão)', curto(info.loadMesmaConexao));
			} else info.loadMesmaConexao = 'não anunciado';
		}
	} catch (e: any) {
		info.erro = String(e?.message ?? e);
		log('ERRO', info.erro);
	}

	// Encerramento: ACP v1 não tem `shutdown`; o cliente fecha o stdin e espera o adaptador sair.
	const descendentesAntes = filho.pid ? descendentes(filho.pid) : [];
	try {
		conexao.close();
	} catch {}
	try {
		filho.stdin.end();
	} catch {}
	const saiu = await Promise.race([filho.exited.then(() => true), Bun.sleep(4000).then(() => false)]);
	if (saiu) {
		encerrouSozinho = true;
		sinal = 'fechar stdin bastou';
	} else {
		filho.kill('SIGTERM');
		sinal = 'SIGTERM';
		if (!(await Promise.race([filho.exited.then(() => true), Bun.sleep(4000).then(() => false)]))) {
			filho.kill('SIGKILL');
			sinal = 'SIGKILL';
			await filho.exited;
		}
	}
	await Bun.sleep(500);
	orfaos = descendentesAntes.filter(vivo);
	for (const o of orfaos) process.kill(o, 'SIGKILL');
	log('encerramento', `${sinal}; exit=${filho.exitCode}; filhos órfãos depois=${orfaos.length}${orfaos.length ? ` (${orfaos})` : ''}; filhos vistos=${descendentesAntes.length}`);
	if (erroAdaptador.trim()) log('stderr do adaptador', curto(erroAdaptador.trim(), 1200));

	return {sessao, info: {...info, ferramentas, permissoes: permissoes.length, delegacoes, encerramento: {sinal, encerrouSozinho, exit: filho.exitCode, orfaos: orfaos.length}}};
}

const provedor = iniciarProvedor(roteiro, join(tmpdir(), `pi-acp-roteiro-${process.pid}.txt`));
const amb = prepararAmbiente(provedor.port as number);
log('ambiente', `agente=${amb.agente} cwd=${RAIZ} extensão=${EXTENSAO}`);
try {
	const principal = await executar(amb.env, 'principal');
	resumo.principal = principal.info;
	if (principal.sessao && (principal.info as any).initialize?.agentCapabilities?.loadSession) {
		log('recarga', 'novo processo do adaptador, mesmo diretório de agente');
		resumo.aposReinicio = (await executar(amb.env, 'recarga', principal.sessao.id)).info;
	}
} finally {
	provedor.stop(true);
	rmSync(amb.base, {recursive: true, force: true});
	rmSync(join(tmpdir(), `pi-acp-roteiro-${process.pid}.txt`), {force: true});
}
resumo.requisicoesAoProvedorLocal = requisicoes.length;
console.log('\n===== RESUMO =====');
console.log(JSON.stringify(resumo, null, 2));
