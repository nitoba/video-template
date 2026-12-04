// O provedor real de quadros: guarda uma sessão aberta por vídeo (abrir custa ~0,8 s e o pacote, ~15 s a frio) e a fecha depois de
// um tempo parada. A ferramenta, a conferência e a ponte do Estúdio falam com a interface `ProvedorDeQuadros`.
import {existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {executorReal, type Executor} from '../core/acoes';
import {interpretar, Timeline} from '../core/esquemas';
import {achadosDoDom, quadrosDosMarcos, type AchadoBruto} from './conferencia';
import {garantirPacote} from './pacote';
import {resolverPonto, type MedidasDoDom, type OpcoesDeMedida, type PontoDaPagina, type PontoResolvido, type ProvedorDeQuadros} from './ponto';
import {SessaoDeQuadros, type AbrirNavegador} from './sessao';

export type OpcoesDoProvedor = {
	raiz: string;
	executar?: Executor;
	/** O navegador. O padrão é o `Bun.WebView`; os testes passam um falso. */
	abrir?: AbrirNavegador;
	/** Quanto tempo uma sessão parada fica aberta. */
	ociosoMs?: number;
	aoEscrever?: (linha: string) => void;
};

export function timelineDoVideo(raiz: string, slug: string): Timeline | null {
	const arquivo = join(raiz, 'src', 'videos', slug, 'timeline.json');
	return existsSync(arquivo) ? interpretar(Timeline, JSON.parse(readFileSync(arquivo, 'utf8')), `${slug}/timeline.json`) : null;
}

export function criarProvedor(o: OpcoesDoProvedor): ProvedorDeQuadros {
	const executar = o.executar ?? executorReal;
	const sessoes = new Map<string, {sessao: Promise<SessaoDeQuadros>; ocioso?: ReturnType<typeof setTimeout>}>();

	const fecharSessao = async (slug: string) => {
		const e = sessoes.get(slug);
		if (!e) return;
		sessoes.delete(slug);
		clearTimeout(e.ocioso);
		await e.sessao.then((s) => s.fechar(), () => {});
	};

	/** A sessão do vídeo: a aberta, ou uma nova (pacote e navegador). Cada uso adia o fechamento por inatividade. */
	const sessaoDe = async (slug: string): Promise<SessaoDeQuadros> => {
		let e = sessoes.get(slug);
		if (!e) {
			const nova = (async () => {
				const pacote = await garantirPacote(o.raiz, executar, o.aoEscrever);
				return SessaoDeQuadros.abrir({dir: pacote.dir, raiz: o.raiz, slug, abrir: o.abrir});
			})();
			e = {sessao: nova};
			sessoes.set(slug, e);
			nova.catch(() => sessoes.delete(slug));
		}
		clearTimeout(e.ocioso);
		e.ocioso = setTimeout(() => void fecharSessao(slug), o.ociosoMs ?? 60_000);
		(e.ocioso as {unref?: () => void}).unref?.();
		return e.sessao;
	};

	return {
		async elementoNoPonto(slug, quadro, x, y): Promise<PontoResolvido> {
			const sessao = await sessaoDe(slug);
			const {width, height} = sessao.comp;
			// O Estúdio grava o alvo em fração da imagem (0 a 1); um pixel (1, 1) ou menos nunca é um ponto que alguém aponta.
			const [px, py] = x <= 1 && y <= 1 ? [x * width, y * height] : [x, y];
			const ponto: PontoDaPagina | null = await sessao.pontoNoQuadro(quadro, px, py);
			if (!ponto) throw new Error(`O ponto (${Math.round(px)}, ${Math.round(py)}) está fora do quadro de ${width}x${height}. Passe pixels da composição, os mesmos do MP4, ou frações de 0 a 1.`);
			return resolverPonto(ponto, slug, {x: px, y: py});
		},

		async medirMarcos(slug, opcoes: OpcoesDeMedida = {}): Promise<MedidasDoDom> {
			const t0 = performance.now();
			const timeline = timelineDoVideo(o.raiz, slug);
			if (!timeline) throw new Error(`src/videos/${slug}/timeline.json não existe: sem marcos não há onde medir.`);
			const quadros = quadrosDosMarcos(timeline);
			const sessao = await sessaoDe(slug);
			const brutos: {quadro: number; achados: AchadoBruto[]}[] = [];
			for (const quadro of quadros) {
				await sessao.irParaQuadro(quadro);
				brutos.push({quadro, achados: await sessao.medirQuadroAtual<AchadoBruto[]>({margem: opcoes.margem})});
			}
			return {ok: true, quadros, marcos: Object.keys(timeline.marks ?? {}).length, ms: Math.round(performance.now() - t0), achados: achadosDoDom(brutos, timeline, slug)};
		},

		async fechar() {
			await Promise.all([...sessoes.keys()].map(fecharSessao));
		},
	};
}

/** Um provedor por raiz, no processo: a ferramenta o reaproveita entre as chamadas. */
const doProcesso = new Map<string, ProvedorDeQuadros>();

export function provedorDoProcesso(raiz: string, executar?: Executor): ProvedorDeQuadros {
	let p = doProcesso.get(raiz);
	if (!p) {
		p = criarProvedor({raiz, executar});
		doProcesso.set(raiz, p);
	}
	return p;
}

export async function fecharProvedoresDoProcesso(): Promise<void> {
	const todos = [...doProcesso.values()];
	doProcesso.clear();
	await Promise.all(todos.map((p) => p.fechar()));
}
