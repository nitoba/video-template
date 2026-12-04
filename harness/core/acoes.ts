import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import Type from 'typebox';
import {Achado, interpretar} from './esquemas';

/** Roda um comando e devolve o que ele escreveu. Os testes passam um falso: nenhuma ação chama um script de verdade fora do `executorReal`. */
export type Executor = (
	comando: string,
	args: string[],
	opcoes: {cwd: string; sinal?: AbortSignal; aoEscrever?: (linha: string) => void; env?: Record<string, string>},
) => Promise<{codigo: number; stdout: string; stderr: string}>;

export const executorReal: Executor = (comando, args, {cwd, sinal, aoEscrever, env}) =>
	new Promise((resolver, rejeitar) => {
		const filho = spawn(comando, args, {cwd, signal: sinal, stdio: ['ignore', 'pipe', 'pipe'], ...(env && {env: {...process.env, ...env}})});
		let stdout = '';
		let stderr = '';
		const linhas = (texto: string) => texto.split('\n').filter((l) => l.trim()).forEach((l) => aoEscrever?.(l));
		filho.stdout.on('data', (b: Buffer) => {
			stdout += b;
			linhas(b.toString());
		});
		filho.stderr.on('data', (b: Buffer) => {
			stderr += b;
			linhas(b.toString());
		});
		filho.on('error', rejeitar);
		filho.on('close', (codigo) => resolver({codigo: codigo ?? 1, stdout, stderr}));
	});

export class ErroDeAcao extends Error {
	override name = 'ErroDeAcao';
}

export type Ambiente = {raiz: string; executar: Executor; sinal?: AbortSignal; aoEscrever?: (linha: string) => void};

const cauda = (texto: string, n = 1500) => (texto.length > n ? `...${texto.slice(-n)}` : texto).trim();

async function rodarScript(a: Ambiente, script: string, args: string[]) {
	const r = await a.executar('bun', ['run', script, ...args], {cwd: a.raiz, sinal: a.sinal, aoEscrever: a.aoEscrever});
	if (r.codigo !== 0) throw new ErroDeAcao(`bun run ${script} ${args.join(' ')} falhou (código ${r.codigo}):\n${cauda(r.stderr || r.stdout)}`);
	return r;
}

// novo

/** As direções visuais do template (guia, "Estilos"): papel é `_modelo`, luz é `_modelo-luz`. */
export type EstiloDoVideo = 'papel' | 'luz';

/** `narracao: false` nasce o briefing sem voz (`--sem-narracao`); omitido, o padrão do template (com voz). */
export type PedidoNovo = {slug: string; marca?: string; titulo?: string; estilo?: EstiloDoVideo; vertical?: boolean; narracao?: boolean};

/** `bun run novo`: o próprio script cria a pasta, registra a composição e abre o `historico.jsonl` com `video_criado`. */
export async function novo(a: Ambiente, p: PedidoNovo): Promise<{saida: string}> {
	const args = [p.slug, ...(p.marca ? ['--marca', p.marca] : []), ...(p.titulo ? ['--titulo', p.titulo] : []), ...(p.estilo ? ['--estilo', p.estilo] : []), ...(p.vertical ? ['--vertical'] : []), ...(p.narracao === false ? ['--sem-narracao'] : [])];
	const r = await rodarScript(a, 'novo', args);
	return {saida: r.stdout};
}

// render

/** `bun run render` (a imagem, em `out/<slug>.mp4`) e, no alcance completo, `bun run narrar` (mistura a voz: `out/<slug>-narrado.mp4`). */
export async function render(a: Ambiente, slug: string, alcance: 'prova' | 'completo', comVoz = true): Promise<{arquivo: string}> {
	await rodarScript(a, 'render', [slug]);
	const narrado = alcance === 'completo' && comVoz;
	if (narrado) await rodarScript(a, 'narrar', [slug]);
	const arquivo = narrado ? `out/${slug}-narrado.mp4` : `out/${slug}.mp4`;
	if (!existsSync(join(a.raiz, arquivo))) throw new ErroDeAcao(`O render terminou mas ${arquivo} não existe.`);
	return {arquivo};
}

// folha

export type PedidoFolha = {tempos: number[]} | {marcos: string[]};

/** `bun run folha`: tempos da música, ou `--marcos [nomes]` (sem nomes, todos). Devolve o caminho da imagem. */
export async function folha(a: Ambiente, slug: string, p: PedidoFolha): Promise<{arquivo: string}> {
	const args = 'tempos' in p ? p.tempos.map(String) : ['--marcos', ...p.marcos];
	await rodarScript(a, 'folha', [slug, ...args]);
	const arquivo = `out/folha-${slug}.jpg`;
	if (!existsSync(join(a.raiz, arquivo))) throw new ErroDeAcao(`A folha terminou mas ${arquivo} não existe.`);
	return {arquivo};
}

// conferir e audio, em JSON

export const RelatorioDeConferir = Type.Object({
	arquivo: Type.String(),
	imagem: Type.Object({largura: Type.Number(), altura: Type.Number(), fps: Type.Number(), quadros: Type.Number(), duracao: Type.Number(), quadrosDaTimeline: Type.Union([Type.Number(), Type.Null()])}),
	som: Type.Union([Type.Object({lufs: Type.Number(), picoReal: Type.Number(), lra: Type.Number()}), Type.Null()]),
	parados: Type.Object({total: Type.Number(), segundos: Type.Number(), porcento: Type.Number()}),
	achados: Type.Array(Achado),
	/** A medida no DOM (texto cortado, contraste, área segura), feita no mesmo `conferir`. Ausente nos relatórios de antes dela; `ok: false` quando ela não pôde rodar (os achados do MP4 valem do mesmo jeito). */
	dom: Type.Optional(Type.Object({ok: Type.Boolean(), quadros: Type.Number(), marcos: Type.Number(), ms: Type.Number(), erro: Type.Optional(Type.String())})),
});
export type RelatorioDeConferir = Type.Static<typeof RelatorioDeConferir>;

export const RelatorioDeAudio = Type.Object({
	trilha: Type.String(),
	duracao: Type.Number(),
	duracaoDoVideo: Type.Number(),
	bpm: Type.Number(),
	beat: Type.Number(),
	curva: Type.Array(Type.Object({de: Type.Number(), marco: Type.String(), dbAbaixoDoTopo: Type.Number()})),
	marcos: Type.Array(Type.Object({marco: Type.String(), em: Type.Number(), quadros: Type.Number(), nota: Type.String()})),
	somAtrasado: Type.Array(Type.String()),
	semSom: Type.Array(Type.String()),
	achados: Type.Array(Achado),
});
export type RelatorioDeAudio = Type.Static<typeof RelatorioDeAudio>;

async function relatorioJson<T extends Type.TSchema>(a: Ambiente, script: string, args: string[], esquema: T): Promise<Type.Static<T>> {
	const r = await a.executar('bun', ['run', script, ...args, '--json'], {cwd: a.raiz, sinal: a.sinal});
	// `bun run` escreve a linha do comando no stderr, então o stdout é só o JSON; um script que falha ainda assim escreve {"erro"}.
	let json: unknown;
	try {
		json = JSON.parse(r.stdout.trim().split('\n').pop() ?? '');
	} catch {
		throw new ErroDeAcao(`bun run ${script} --json não devolveu JSON (código ${r.codigo}):\n${cauda(r.stderr || r.stdout)}`);
	}
	if (typeof json === 'object' && json !== null && 'erro' in json) throw new ErroDeAcao(`bun run ${script}: ${String(json.erro)}`);
	if (r.codigo !== 0) throw new ErroDeAcao(`bun run ${script} falhou (código ${r.codigo}):\n${cauda(r.stderr)}`);
	return interpretar(esquema, json, `saída de bun run ${script} --json`);
}

/**
 * `conferir` e `audio`, ambos com `--json`. `mp4` (relativo à raiz) fixa o arquivo que o `conferir` mede; sem ele o script
 * escolhe o `-narrado` e depois o simples.
 */
export async function conferir(a: Ambiente, slug: string, mp4?: string): Promise<{conferir: RelatorioDeConferir; audio: RelatorioDeAudio}> {
	const doMp4 = await relatorioJson(a, 'conferir', [slug, ...(mp4 ? ['--mp4', mp4] : [])], RelatorioDeConferir);
	const doAudio = await relatorioJson(a, 'audio', [slug], RelatorioDeAudio);
	return {conferir: doMp4, audio: doAudio};
}
