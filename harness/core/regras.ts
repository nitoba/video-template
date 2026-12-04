import {homedir} from 'node:os';
import {posix, resolve, sep} from 'node:path';
import type {Autor, EventoNovo, Fase} from './esquemas';
import {defDaFase, EXIGE_PORTAO_APROVADO, fasesDa, ORDEM_DAS_FASES, SO_DO_PAPEL, SO_SEM_PAPEL, type NomeFerramenta} from './fases';
import {ehLegado, type VideoEstado} from './estado';

/** O motivo diz o que fazer, não só o que falhou. O `aviso` acompanha um `ok`: segue, mas leia. */
export type Veredito = {ok: true; aviso?: string} | {ok: false; motivo: string};

const ok: Veredito = {ok: true};
const recusa = (motivo: string): Veredito => ({ok: false, motivo});

/** Recusa de `anexar` por regra (não por erro de arquivo ou de histórico). */
export class ErroRegra extends Error {
	override name = 'ErroRegra';
}

const MOTIVO_LEGADO =
	'Este vídeo é legado (não tem historico.jsonl) e fica só para leitura. Para trabalhar num vídeo, crie um novo com `bun run novo <slug> --marca <id> --titulo "..."`.';

/** O que fazer para a fase andar: pedir a aprovação, ou concluí-la. */
export function comoAvancar(fase: Fase): string {
	return defDaFase(fase).portao?.tipo === 'aprovacao'
		? `Peça a aprovação com portao_pedir('${fase}') e termine o turno.`
		: `Conclua a fase com fase_concluir('${fase}').`;
}

function faseDoArgumento(args: unknown): Fase | undefined {
	if (typeof args !== 'object' || args === null || !('fase' in args)) return undefined;
	return ORDEM_DAS_FASES.find((f) => f === args.fase);
}

// Ferramentas

const papelDe = (autor?: Autor): string | undefined => (autor?.tipo === 'agente' ? autor.sessao.papel : undefined);

/** `autor` é quem chama: ele diz o papel da sessão, que algumas ferramentas exigem ou excluem. Sem autor, vale como sessão sem papel. */
export function podeUsar(e: VideoEstado, ferramenta: NomeFerramenta, args?: unknown, autor?: Autor): Veredito {
	if (ehLegado(e)) return recusa(MOTIVO_LEGADO);

	const papel = papelDe(autor);
	const exigido = SO_DO_PAPEL[ferramenta];
	if (exigido && papel !== exigido) {
		return recusa(`${ferramenta} é só da sessão com o papel "${exigido}" (a revisão de contexto limpo). ${papel ? `Esta sessão é "${papel}".` : 'Esta sessão não tem papel.'} Quem construiu o vídeo pede a revisão com revisao_pedir.`);
	}
	if (papel && SO_SEM_PAPEL.includes(ferramenta)) {
		return recusa(`${ferramenta} não existe numa sessão com papel (esta é "${papel}"): um papel não chama outro. Termine o seu trabalho e registre o resultado.`);
	}

	const fases = fasesDa(ferramenta);
	if (!fases.includes(e.fase)) {
		return recusa(`${ferramenta} só existe nas fases ${fases.join(', ')}; o vídeo está em "${e.fase}". ${comoAvancar(e.fase)}`);
	}

	const faseDoPortao = EXIGE_PORTAO_APROVADO[ferramenta];
	if (faseDoPortao) {
		const portao = e.portoes[faseDoPortao];
		if (portao?.situacao !== 'aprovado' && portao?.situacao !== 'vencido') {
			return recusa(`${ferramenta} só roda depois que o portão "${faseDoPortao}" for aprovado. Peça com portao_pedir('${faseDoPortao}') e termine o turno.`);
		}
	}

	const fase = faseDoArgumento(args);
	if (ferramenta === 'portao_pedir' && fase) {
		if (defDaFase(fase).portao === null) return recusa(`A fase "${fase}" não tem portão. Conclua-a com fase_concluir('${fase}').`);
		if (ORDEM_DAS_FASES.indexOf(fase) > ORDEM_DAS_FASES.indexOf(e.fase)) {
			return recusa(`A fase "${fase}" ainda não chegou; o vídeo está em "${e.fase}". ${comoAvancar(e.fase)}`);
		}
		if (fase === 'completo' && !e.renders.completo?.revisao) {
			return recusa(
				e.renders.completo
					? 'O guia pede a revisão de quem não construiu o vídeo antes de entregar, e o render completo vigente ainda não tem uma. Chame revisao_pedir, corrija o que ela apontar (um render novo pede outra revisão) e peça de novo.'
					: "Ainda não há render completo registrado. Rode render('completo'), depois revisao_pedir (a revisão de quem não construiu o vídeo) e peça de novo.",
			);
		}
		const atual = e.portoes[fase];
		if (atual?.situacao === 'pendente') {
			return recusa(`O portão "${fase}" já tem um pedido pendente (seq ${atual.pedido}). Termine o turno e espere a resposta de quem aprova.`);
		}
	}
	if (ferramenta === 'fase_concluir' && fase) {
		if (fase !== e.fase) return recusa(`Só a fase atual ("${e.fase}") se conclui; você pediu "${fase}".`);
		const portao = defDaFase(fase).portao;
		if (portao?.tipo === 'aprovacao') {
			return recusa(`A fase "${fase}" fecha com aprovação, não com fase_concluir. ${comoAvancar(fase)}`);
		}
		const estadoDoPortao = e.portoes[fase]?.situacao;
		const semVoz = fase === 'narracao' && !e.briefing.narracao; // vídeo sem narração: não há custo a aprovar
		if (portao && !semVoz && estadoDoPortao !== 'aprovado' && estadoDoPortao !== 'vencido') {
			return recusa(`A fase "${fase}" só conclui depois que o portão for ${portao.tipo === 'custo' ? 'aprovado (o custo)' : 'confirmado'}. Peça com portao_pedir('${fase}') e termine o turno.`);
		}
	}
	return ok;
}

// A chave da Gemini API

/**
 * A pasta fora do repositório onde moram a chave da Gemini API (`gemini.key`, que só `narracao_gerar` lê, na hora de gerar) e o
 * login do produto (`produto.json`, que só o navegador de captura lê, ao entrar). `podeLer` recusa a pasta inteira.
 */
export function diretorioDaChave(): string {
	return resolve(homedir(), '.config', 'video-harness');
}

export function arquivoDaChave(): string {
	return resolve(diretorioDaChave(), 'gemini.key');
}

const MOTIVO_CHAVE =
	'A chave da Gemini API fica fora do repositório e só o core a lê, dentro de narracao_gerar. O login do produto (produto.json) também: só o navegador de captura o lê, ao entrar. Não leia, liste nem copie esse caminho: use narracao_estimar e narracao_gerar, e tela_capturar (que entra sozinha).';

function expandir(caminho: string): string {
	return caminho
		.replace(/^@/, '')
		.replace(/^~(?=$|[\\/])/, homedir())
		.replace(/^\$\{?HOME\}?(?=$|[\\/])/, homedir());
}

const MOTIVO_CONTEXTO_LIMPO =
	'Uma sessão de papel tem contexto limpo: historico.jsonl, ANDAMENTO.md e o README do vídeo guardam as decisões e as justificativas de quem construiu, e ela não os lê. O que ela precisa ver é o vídeo e os arquivos que o contexto lista.';
const DO_HISTORICO_DO_VIDEO = /[\\/]src[\\/]videos[\\/][^\\/]+[\\/](historico\.jsonl|ANDAMENTO\.md|README\.md|\.trava)$/;

/**
 * Ler, listar ou procurar um caminho (as ferramentas `read`, `grep`, `find` e `ls` do pi). `base` é de onde o pi resolve caminhos
 * relativos. Uma sessão com papel também não lê o histórico do vídeo (uma rede, como `podeRodar`: um `grep` numa pasta o alcança).
 */
export function podeLer(_e: VideoEstado, caminho: string, base: string = process.cwd(), autor?: Autor): Veredito {
	const absoluto = resolve(base, expandir(caminho));
	const pasta = diretorioDaChave();
	if (absoluto === pasta || absoluto.startsWith(pasta + sep)) return recusa(MOTIVO_CHAVE);
	if (papelDe(autor) && DO_HISTORICO_DO_VIDEO.test(absoluto)) return recusa(MOTIVO_CONTEXTO_LIMPO);
	return ok;
}

// Arquivos

/** Os arquivos que só o core escreve, em qualquer vídeo. `.aprovados/<hash>` guarda o que cada aprovação viu (artefatos.ts). */
export const ARQUIVOS_DO_CORE = /^src\/videos\/[^/]+\/(historico\.jsonl|ANDAMENTO\.md|\.trava|\.aprovados\/[^/]+)$/;
const CENA = /^src\/videos\/([^/]+)\/.+\.tsx$/;
const AVISO_COMPARTILHADO =
	'Isto é compartilhado e vale para todos os vídeos: ao terminar, rode `bun run tipos` e uma folha do exemplo (`bun run folha exemplo-validacao 5 90 160`).';

/** `caminho` é relativo à raiz do repositório (quem chama o relativiza). */
export function podeEditar(e: VideoEstado, caminho: string): Veredito {
	if (ehLegado(e)) return recusa(MOTIVO_LEGADO);

	const p = posix.normalize(caminho.replaceAll('\\', '/'));
	if (p.startsWith('/') || p === '..' || p.startsWith('../')) {
		return recusa(`"${caminho}" não é um caminho dentro do repositório; passe-o relativo à raiz, como src/videos/${e.slug}/...`);
	}

	if (/^src\/videos\/_modelo[^/]*(\/|$)/.test(p)) {
		return recusa(`src/videos/_modelo e _modelo-luz são os moldes de todos os vídeos e nunca se editam. Edite src/videos/${e.slug}/, ou crie um vídeo com \`bun run novo\`.`);
	}
	const doCore = ARQUIVOS_DO_CORE.exec(p);
	if (doCore) {
		const arquivo = p.split('/').pop();
		return recusa(
			p.includes('/.aprovados/')
				? 'As cópias do que foi aprovado são do core: é o que "Ver diferença" mostra como o antes. Não as edite nem as apague.'
				: arquivo === 'historico.jsonl'
				? 'O histórico só o core escreve. Registre pelo que existe para isso: decisao_registrar, item_publicar, portao_pedir...'
				: arquivo === 'ANDAMENTO.md'
					? 'O ANDAMENTO.md é gerado do histórico. Para registrar algo, use decisao_registrar.'
					: 'A trava do vídeo é do core; não a edite nem a apague.',
		);
	}

	const cena = CENA.exec(p);
	if (cena) {
		if (cena[1] !== e.slug) return recusa(`${p} é cena de outro vídeo; esta sessão trabalha em ${e.slug}. Abra a sessão daquele vídeo.`);
		const tratamento = e.portoes.tratamento;
		if (tratamento?.situacao === 'aprovado') return ok;
		if (tratamento?.situacao === 'vencido') {
			return {ok: true, aviso: 'O tratamento mudou desde que foi aprovado. Siga, e peça nova aprovação com portao_pedir("tratamento") se a mudança for de direção.'};
		}
		return recusa('As cenas só entram depois que o tratamento for aprovado. Peça a aprovação com portao_pedir("tratamento") e termine o turno.');
	}

	if (/^src\/(kit|brands|core)\//.test(p)) return {ok: true, aviso: AVISO_COMPARTILHADO};
	return ok;
}

// Bash

type Rede = {casa: (t: string[]) => boolean; use: string};

const comeca = (...prefixo: string[]) => (t: string[]) => prefixo.every((x, i) => t[i] === x);
const EXECUTORES = [['bun', 'run'], ['bun'], ['npm', 'run'], ['pnpm', 'run'], ['pnpm'], ['yarn', 'run'], ['yarn']];
const doScript = (nome: string) => (t: string[]) => EXECUTORES.some((x) => comeca(...x, nome)(t));
const rodaArquivo = (interpretadores: string[], sufixo: string) => (t: string[]) =>
	interpretadores.includes(t[0] ?? '') && t.slice(1).some((x) => x.endsWith(sufixo));
/** Um script .mjs do repositório, chamado direto (pelo shebang) ou por um interpretador, inclusive via `bunx`/`npx`. */
const rodaScript = (sufixo: string) => (t: string[]) =>
	(t[0] ?? '').endsWith(sufixo) || rodaArquivo(['node', 'bun', 'deno', 'tsx', 'bunx', 'npx', 'pnpx'], sufixo)(t);
const USE_NARRACAO = 'narracao_gerar (e narracao_estimar para ver o custo antes)';

/** Uma rede, não uma prova: quem quiser contornar pelo bash consegue. O que custa dinheiro não depende dela. */
const REDE: Rede[] = [
	{casa: doScript('render'), use: 'render'},
	{casa: (t) => t[0] === 'scripts/render.sh' || t[0] === './scripts/render.sh' || rodaArquivo(['bash', 'sh'], 'scripts/render.sh')(t), use: 'render'},
	{casa: (t) => ['bunx', 'npx'].includes(t[0] ?? '') && t[1] === 'remotion' && t[2] === 'render', use: 'render'},
	{casa: doScript('narrar'), use: USE_NARRACAO},
	{casa: rodaScript('scripts/narrar.mjs'), use: USE_NARRACAO},
	// A voz custa dinheiro: dentro do harness ela só sai por narracao_gerar, depois do custo aprovado. O script fica para quem roda fora.
	{casa: doScript('voz'), use: USE_NARRACAO},
	{casa: rodaScript('scripts/voz.mjs'), use: USE_NARRACAO},
	{casa: doScript('conferir'), use: 'conferir'},
	{casa: rodaArquivo(['node', 'bun'], 'scripts/conferir.mjs'), use: 'conferir'},
	{casa: doScript('audio'), use: 'conferir'},
	{casa: (t) => comeca('uv', 'run')(t) && t.some((x) => x.endsWith('scripts/audio.py')), use: 'conferir'},
	{casa: rodaArquivo(['python', 'python3'], 'scripts/audio.py'), use: 'conferir'},
	{
		casa: (t) => ['curl', 'wget', 'http', 'https', 'xh'].includes(t[0] ?? '') && t.some((x) => x.toLowerCase().includes('generativelanguage.googleapis.com')),
		use: 'narracao_estimar e narracao_gerar (a chave da Gemini API não está neste ambiente)',
	},
];

function tokens(trecho: string): string[] {
	const partes = trecho.trim().split(/\s+/).filter(Boolean);
	const i = partes.findIndex((x) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(x)); // FOO=1 comando
	return i < 0 ? [] : partes.slice(i);
}

const MOTIVO_ARQUIVO_DO_CORE =
	'historico.jsonl, ANDAMENTO.md, .trava e .aprovados são do core: não os leia, grave nem mova pelo bash. Use video_estado para ler o estado e as ferramentas do harness para registrar.';
const MOTIVO_APROVAR = 'Quem aprova é você, o humano, pelo /aprovar ou pelo terminal. O agente pede com portao_pedir e termina o turno.';
const MOTIVO_LIBERAR = 'Liberar uma tomada incerta é decisão do humano (pode cobrar outra vez). Diga a ele qual tomada ficou incerta e termine o turno.';
const ehCli = (x: string) => x === 'harness' || x.includes('harness/cli');

/**
 * O que custa dinheiro ou é decisão do humano casa no texto inteiro do comando, não nos tokens: assim `sh -c '…'`, `env X=1 …`,
 * `cd scripts && ./voz.mjs`, aspas e caminhos absolutos do interpretador não passam por fora.
 */
const executa = (arquivo: string) =>
	new RegExp(`(^|[;&|(\\n'"]|\\b(?:node|bun|deno|tsx|bunx|npx|pnpx|exec)\\b)\\s*["']?(?:\\S*/)?${arquivo}\\.mjs\\b|\\b(?:run|bun|pnpm|yarn)\\s+["']?${arquivo}\\b`, 'i');
const SCRIPT_DA_VOZ = executa('voz');
const SCRIPT_DO_NARRAR = executa('narrar');
const CLI_COM = (acao: string) => new RegExp(`(\\brun\\s+["']?harness|harness/cli)[^;&|\\n]*\\b${acao}\\b`, 'i');

export function podeRodar(_e: VideoEstado, comando: string): Veredito {
	if (/video-harness|gemini\.key|produto\.json/i.test(comando)) return recusa(MOTIVO_CHAVE);
	if (/historico\.jsonl|ANDAMENTO\.md|\.trava\b|\.aprovados\b/.test(comando)) return recusa(MOTIVO_ARQUIVO_DO_CORE);
	if (SCRIPT_DA_VOZ.test(comando) || SCRIPT_DO_NARRAR.test(comando)) return recusa(`Não rode o script de voz nem o de narração pelo bash. Use a ferramenta ${USE_NARRACAO}: ela respeita o custo aprovado e registra cada geração.`);
	if (CLI_COM('liberar').test(comando)) return recusa(MOTIVO_LIBERAR);
	if (CLI_COM('aprovar').test(comando)) return recusa(MOTIVO_APROVAR);
	for (const trecho of comando.split(/&&|\|\||[;|\n]/)) {
		const t = tokens(trecho);
		if (t.includes('aprovar') && t.some(ehCli)) return recusa(MOTIVO_APROVAR);
		if (t.includes('liberar') && t.some(ehCli)) return recusa(MOTIVO_LIBERAR);
		const achada = REDE.find((r) => r.casa(t));
		if (achada) return recusa(`Não rode \`${t.join(' ')}\` pelo bash. Use a ferramenta ${achada.use}: ela respeita os portões e registra no histórico.`);
	}
	return ok;
}

// Histórico

/** O único ponto onde se decide se um evento pode entrar no histórico (chamado por `anexar`). */
export function podeAnexar(evento: Pick<EventoNovo, 'tipo' | 'por'>): Veredito {
	if (evento.tipo === 'portao_aprovado' && evento.por.tipo === 'agente') {
		return recusa('Quem aprova é você, o humano: o agente não pode anexar portao_aprovado. Peça com portao_pedir e termine o turno; a aprovação vem do Estúdio ou do terminal.');
	}
	return ok;
}
