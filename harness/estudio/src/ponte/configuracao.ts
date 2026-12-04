/**
 * As preferências do Estúdio em disco (`~/.config/video-harness/estudio.json`) e o que se pode dizer, sem expor segredo, do que
 * já está guardado em outro lugar: o login do pi (`~/.pi/agent/auth.json`) e a chave da ElevenLabs (`elevenlabs.key`).
 * Daqui só saem nomes, tipos e se o arquivo existe. Nenhum token, nenhuma chave é lido para fora deste módulo.
 */
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {delimiter, dirname, isAbsolute, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {diretorioDaChave} from '../../../core/regras';
import {localizarChrome, perfilPadrao} from '../../../navegador/chrome';
import {MODELO_DO_PAPEL, type ChaveGuardada, type ConfiguracoesDoEstudio, type NavegadorDeCaptura, type ProvedorDoPi} from './contrato';

export const CONFIGURACOES_PADRAO: ConfiguracoesDoEstudio = {
	modelo: 'claude-opus-5-5',
	raciocinio: 'medio',
	modeloDoRevisor: MODELO_DO_PAPEL,
	movimento: 'sistema',
	mostrarBroto: true,
	primeiroUso: {concluido: false},
};

export const arquivoDasConfiguracoes = (pasta: string = diretorioDaChave()): string => join(pasta, 'estudio.json');
export const pastaDoPi = (env: Record<string, string | undefined> = process.env): string => env.PI_CODING_AGENT_DIR ?? join(homedir(), '.pi', 'agent');

const RACIOCINIOS = ['baixo', 'medio', 'alto'] as const;
const MOVIMENTOS = ['sistema', 'reduzido', 'normal'] as const;
const texto = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined);

/** Aceita só o que o formato prevê; o resto (campo desconhecido, tipo errado) cai no padrão. Um arquivo ilegível vira o padrão. */
export function normalizar(bruto: unknown): ConfiguracoesDoEstudio {
	const o = typeof bruto === 'object' && bruto !== null ? (bruto as Record<string, unknown>) : {};
	const p = CONFIGURACOES_PADRAO;
	const uso = typeof o.primeiroUso === 'object' && o.primeiroUso !== null ? (o.primeiroUso as Record<string, unknown>) : {};
	const largura = o.larguraDoPainel;
	// A pasta do primeiro uso já morou em `primeiroUso.pasta`: um arquivo antigo continua valendo.
	const pasta = texto(o.pastaDoTemplate) ?? texto(uso.pasta);
	return {
		modelo: texto(o.modelo) ?? p.modelo,
		raciocinio: RACIOCINIOS.find((r) => r === o.raciocinio) ?? p.raciocinio,
		modeloDoRevisor: texto(o.modeloDoRevisor) ?? p.modeloDoRevisor,
		...(pasta && {pastaDoTemplate: pasta}),
		movimento: MOVIMENTOS.find((m) => m === o.movimento) ?? p.movimento,
		mostrarBroto: typeof o.mostrarBroto === 'boolean' ? o.mostrarBroto : p.mostrarBroto,
		...(typeof largura === 'number' && Number.isFinite(largura) && {larguraDoPainel: Math.round(largura)}),
		primeiroUso: {
			concluido: uso.concluido === true,
			...(texto(uso.modelo) && {modelo: texto(uso.modelo)}),
			...(texto(uso.provedor) && {provedor: texto(uso.provedor)}),
		},
	};
}

export function lerConfiguracoes(arquivo: string): ConfiguracoesDoEstudio {
	try {
		return normalizar(JSON.parse(readFileSync(arquivo, 'utf8')));
	} catch {
		return normalizar({});
	}
}

/** Grava a mistura do que há com o que veio (o `primeiroUso` se mistura por dentro), por um arquivo temporário. Devolve o resultado. */
export function gravarConfiguracoes(arquivo: string, parcial: Partial<ConfiguracoesDoEstudio>): ConfiguracoesDoEstudio {
	const atual = lerConfiguracoes(arquivo);
	const novo = normalizar({...atual, ...parcial, primeiroUso: {...atual.primeiroUso, ...parcial.primeiroUso}});
	mkdirSync(dirname(arquivo), {recursive: true});
	const temporario = `${arquivo}.${process.pid}.tmp`;
	writeFileSync(temporario, `${JSON.stringify(novo, null, '\t')}\n`);
	renameSync(temporario, arquivo);
	return novo;
}

/** Os provedores com login no `auth.json` do pi. Lê o arquivo, guarda só o nome e se o login é OAuth; descarta o resto na hora. */
export function provedoresDoPi(pasta: string = pastaDoPi()): ProvedorDoPi[] {
	try {
		const auth = JSON.parse(readFileSync(join(pasta, 'auth.json'), 'utf8')) as unknown;
		if (typeof auth !== 'object' || auth === null) return [];
		return Object.entries(auth as Record<string, unknown>).map(([id, v]) => ({id, login: typeof v === 'object' && v !== null && (v as {type?: unknown}).type === 'oauth' ? 'oauth' : 'chave'}));
	} catch {
		return [];
	}
}

const noPath = (nome: string, env: Record<string, string | undefined>): boolean => (env.PATH ?? '').split(delimiter).some((d) => d !== '' && existsSync(join(d, nome)));

/** Há pi nesta máquina: o executável no PATH, ou a pasta de agente dele. */
export const piEncontrado = (pasta: string = pastaDoPi(), env: Record<string, string | undefined> = process.env): boolean => existsSync(pasta) || noPath('pi', env);

/** Onde as chaves e logins estão guardados e se estão lá. Só `existsSync`: o conteúdo não é lido (nem o `produto.json`, que o navegador de captura abre sozinho ao entrar). */
export function chavesGuardadas(pastaDasChaves: string = diretorioDaChave(), pastaDoPiAgente: string = pastaDoPi()): ChaveGuardada[] {
	const curto = (caminho: string) => (caminho.startsWith(homedir()) ? `~${caminho.slice(homedir().length)}` : caminho);
	return [
		{id: 'elevenlabs', rotulo: 'Chave da ElevenLabs', onde: curto(join(pastaDasChaves, 'elevenlabs.key')), existe: existsSync(join(pastaDasChaves, 'elevenlabs.key'))},
		{id: 'produto', rotulo: 'Login do produto', onde: curto(join(pastaDasChaves, 'produto.json')), existe: existsSync(join(pastaDasChaves, 'produto.json'))},
		{id: 'pi', rotulo: 'Login do pi', onde: curto(join(pastaDoPiAgente, 'auth.json')), existe: existsSync(join(pastaDoPiAgente, 'auth.json'))},
	];
}

/** O `estudio.json` existe? Sem ele é o primeiro uso (um arquivo ilegível também: ele não guardou nada que valha). */
export const configuracoesExistem = (arquivo: string): boolean => existsSync(arquivo);

// A pasta do template

export type ResultadoDaPasta = {ok: true; raiz: string} | {ok: false; erro: string};

/** `~` e `~/x` viram a casa do usuário; caminho relativo vira absoluto a partir de `base`; a barra do fim some. */
export function caminhoDaPasta(texto: string, base: string = process.cwd(), casa: string = homedir()): string {
	const t = texto.trim();
	const comCasa = t === '~' ? casa : t.startsWith('~/') ? join(casa, t.slice(2)) : t;
	const absoluto = isAbsolute(comCasa) ? comCasa : resolve(base, comCasa);
	return absoluto.length > 1 ? absoluto.replace(/\/+$/, '') : absoluto;
}

/**
 * A pasta é um template de vídeos? Tem de ter `remotion.config.ts`, a pasta `src/videos/` e um `package.json` com o script `novo`
 * (o `bun run novo` que cria os vídeos), e a extensão do pi do harness (`harness/pi/index.ts`), que as sessões carregam. A resposta diz tudo o que falta, para o erro caber no campo.
 */
export function validarPastaDoTemplate(pasta: string): ResultadoDaPasta {
	if (pasta.trim() === '') return {ok: false, erro: 'Escolha a pasta do template.'};
	const raiz = caminhoDaPasta(pasta);
	let ehPasta = false;
	try {
		ehPasta = statSync(raiz).isDirectory();
	} catch {
		// não existe
	}
	if (!ehPasta) return {ok: false, erro: `${raiz} não é uma pasta que existe.`};
	const faltas: string[] = [];
	if (!existsSync(join(raiz, 'remotion.config.ts'))) faltas.push('remotion.config.ts');
	try {
		if (!statSync(join(raiz, 'src', 'videos')).isDirectory()) faltas.push('src/videos/');
	} catch {
		faltas.push('src/videos/');
	}
	let temScriptNovo = false;
	try {
		const pacote = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf8')) as {scripts?: Record<string, unknown>};
		temScriptNovo = typeof pacote.scripts?.novo === 'string';
	} catch {
		// sem package.json, ou ilegível
	}
	if (!temScriptNovo) faltas.push('o script "novo" no package.json');
	// O pi das sessões carrega a extensão do harness da própria pasta: sem ela, a sessão não abre.
	if (!existsSync(join(raiz, 'harness', 'pi', 'index.ts'))) faltas.push('harness/pi/index.ts (a extensão do pi)');
	if (faltas.length > 0) return {ok: false, erro: `Esta pasta não parece o template: falta ${faltas.join(', ')}.`};
	return {ok: true, raiz};
}

// O navegador de captura e o "Sobre"

/** Onde estão o Chrome da captura e o perfil com o login do produto: só caminhos, `existsSync` e nada mais. */
export function navegadorDeCaptura(env: Record<string, string | undefined> = process.env): NavegadorDeCaptura {
	const perfil = perfilPadrao(env);
	return {chrome: localizarChrome(undefined, env), perfil, perfilExiste: existsSync(perfil)};
}

const versaoDe = (arquivo: string, pacote?: string): string | undefined => {
	try {
		const j = JSON.parse(readFileSync(arquivo, 'utf8')) as {version?: string; dependencies?: Record<string, string>};
		return pacote ? j.dependencies?.[pacote] : j.version;
	} catch {
		return undefined;
	}
};

/** A versão do pi (`pi --version`): sem pi, ou se ele demora mais de 5 s, `undefined`. Nunca toca modelo nem rede. */
export function versaoDoPi(env: Record<string, string | undefined> = process.env, bin: string = env.PI_BIN ?? 'pi'): Promise<string | undefined> {
	return new Promise((resolver) => {
		let saida = '';
		const filho = spawn(bin, ['--version'], {env: {...env, PI_OFFLINE: '1', PI_SKIP_VERSION_CHECK: '1', PI_TELEMETRY: '0'} as NodeJS.ProcessEnv, stdio: ['ignore', 'pipe', 'pipe']});
		const timer = setTimeout(() => (filho.kill('SIGKILL'), resolver(undefined)), 5000);
		const ler = (b: Buffer) => (saida += b.toString());
		filho.stdout.on('data', ler);
		filho.stderr.on('data', ler);
		filho.on('error', () => (clearTimeout(timer), resolver(undefined)));
		filho.on('close', (codigo) => {
			clearTimeout(timer);
			resolver(codigo === 0 ? /\d+\.\d+\.\d+\S*/.exec(saida)?.[0] : undefined);
		});
	});
}

const RAIZ_DO_ESTUDIO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** As linhas do "Sobre": o que o Estúdio usa e a versão que está de fato instalada ou fixada, lida dos `package.json`. */
export function sobreDoEstudio(raizDoTemplate: string, pi: string | undefined | 'procurando'): {nome: string; valor: string}[] {
	const dele = join(RAIZ_DO_ESTUDIO, 'package.json');
	const instalada = (pacote: string) => versaoDe(join(RAIZ_DO_ESTUDIO, 'node_modules', pacote, 'package.json')) ?? versaoDe(dele, pacote) ?? 'não encontrada';
	return [
		{nome: 'pi', valor: pi === 'procurando' ? 'procurando…' : (pi ?? 'não encontrado')},
		{nome: 'pi-acp', valor: instalada('pi-acp')},
		{nome: 'GPUIX', valor: instalada('@gpuix/react')},
		{nome: 'Remotion', valor: versaoDe(join(raizDoTemplate, 'node_modules', 'remotion', 'package.json')) ?? versaoDe(join(raizDoTemplate, 'package.json'), 'remotion') ?? 'não encontrada'},
	];
}
