import {createInterface} from 'node:readline/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {agenteDoTerminal, humano} from '../core/autores';
import {textoDoCusto} from '../core/custos';
import {ehLegado} from '../core/estado';
import {carregar} from '../core/historico';
import {depsPadrao, FERRAMENTAS, usarFerramenta, type Deps} from '../core/ferramentas';
import {aprovar, liberarGeracao, listarVideos, pedidosPendentes} from '../core/videos';

export type Io = {
	out(texto: string): void;
	err(texto: string): void;
	confirmar(pergunta: string): Promise<boolean>;
};

const AJUDA = `Uso: bun run harness <comando> ...

  listar                              os vídeos, a fase e se algum portão espera você
  estado <slug> [--json]              o estado, o contexto da fase e o que falta
  aprovar <slug> <pedido> [--sim]     aprova um pedido de portão (pergunta antes, a não ser com --sim)
  liberar <slug> <chave> [--sim]      gera de novo uma tomada incerta da narração (pode cobrar outra vez; pergunta antes)
  revisar <slug> [--modelo p/id]      pede a revisão de contexto limpo do render vigente (outra sessão do pi, só de leitura)
  <ferramenta> <slug> ['<json>']      chama uma ferramenta do agente com os argumentos em JSON (--json imprime o resultado em JSON)

Ferramentas: ${FERRAMENTAS.map((f) => f.nome).join(', ')}.
Código de saída: 0 deu certo; 1 foi recusado ou falhou; 2 uso errado.`;

const json = (valor: unknown) => JSON.stringify(valor, null, 2);

/** A linha de comando do harness: as mesmas ferramentas que o pi usa, para scripts, testes e a aprovação pelo terminal. Devolve o código de saída. */
export async function principal(argv: string[], io: Io, deps: Deps = depsPadrao()): Promise<number> {
	const flags = new Set(argv.filter((a) => a.startsWith('--')));
	const iModelo = argv.indexOf('--modelo');
	const modelo = iModelo >= 0 ? argv[iModelo + 1] : undefined;
	const [comando, slug, ...resto] = argv.filter((a, i) => !a.startsWith('--') && (iModelo < 0 || i !== iModelo + 1));
	const saidaJson = flags.has('--json');

	if (!comando || comando === 'ajuda') {
		io.out(AJUDA);
		return 0;
	}
	if (comando === 'listar') {
		const videos = listarVideos(deps.raiz);
		if (saidaJson) io.out(json(videos));
		else
			io.out(
				videos
					.map((v) => (v.legado ? `${v.slug}  legado (só leitura)` : 'ilegivel' in v ? `${v.slug}  HISTÓRICO ILEGÍVEL: ${v.erro}` : `${v.slug}  ${v.fase}${v.esperando ? '  ESPERA VOCÊ' : ''}  gasto ${v.gasto}`))
					.join('\n') || '(nenhum vídeo)',
			);
		return 0;
	}
	if (!slug) {
		io.err(`Falta o slug.\n\n${AJUDA}`);
		return 2;
	}

	try {
		if (comando === 'estado') {
			if (ehLegado(carregar(slug, deps.raiz))) {
				io.out(saidaJson ? json({legado: true, slug}) : `${slug}: vídeo legado (sem historico.jsonl), só leitura.`);
				return 0;
			}
			const r = await usarFerramenta('video_estado', {}, {slug, autor: humano(), deps});
			if (!r.ok) throw new Error(r.motivo);
			io.out(saidaJson ? json(r.dados) : r.texto);
			return 0;
		}

		if (comando === 'aprovar') {
			const pedido = Number(resto[0]);
			if (!Number.isInteger(pedido)) {
				io.err('Falta o número do pedido (o seq do portao_pedir; veja `bun run harness estado <slug>`).');
				return 2;
			}
			const e = carregar(slug, deps.raiz);
			const alvo = ehLegado(e) ? undefined : pedidosPendentes(e).find((p) => p.pedido === pedido);
			if (alvo && !flags.has('--sim')) {
				const o = alvo.artefato ? `${alvo.artefato.caminho} (${alvo.artefato.hash.slice(0, 8)})` : alvo.custo ? textoDoCusto(alvo.custo) : 'sem arquivo';
				if (!(await io.confirmar(`Aprovar o portão "${alvo.fase}" de ${slug}?\n  ${alvo.resumo}\n  ${o}`))) {
					io.out('Nada foi aprovado.');
					return 1;
				}
			}
			const ev = aprovar(slug, pedido, humano(), {raiz: deps.raiz});
			io.out(`Pedido ${pedido} aprovado (evento ${ev.seq}). O agente segue sozinho até o próximo portão.`);
			return 0;
		}

		if (comando === 'liberar') {
			const chave = resto[0];
			if (!chave) {
				io.err('Falta a chave da geração incerta (narracao_gerar a mostra quando recusa).');
				return 2;
			}
			const e = carregar(slug, deps.raiz);
			const reserva = ehLegado(e) ? undefined : e.reservas[chave];
			if (reserva && !flags.has('--sim')) {
				const pergunta = `A tomada ${reserva.arquivo} de ${slug} começou e não terminou: o Gemini pode já ter cobrado ${textoDoCusto(reserva.custo)}.\n  Liberar faz a próxima narracao_gerar chamar de novo, e cobrar outra vez. Liberar?`;
				if (!(await io.confirmar(pergunta))) {
					io.out('Nada foi liberado.');
					return 1;
				}
			}
			const ev = liberarGeracao(slug, chave, humano(), {raiz: deps.raiz});
			io.out(`Geração ${chave} liberada (evento ${ev.seq}). A próxima narracao_gerar a gera de novo.`);
			return 0;
		}

		let entrada: unknown = {};
		if (comando === 'revisar') {
			if (iModelo >= 0 && !modelo) {
				io.err('Falta o modelo depois de --modelo (provedor/id, como anthropic/claude-opus-5-5).');
				return 2;
			}
			entrada = modelo ? {modelo} : {};
		} else if (resto[0] !== undefined) {
			try {
				entrada = JSON.parse(resto[0]);
			} catch {
				io.err(`O argumento da ferramenta não é JSON: ${resto[0]}`);
				return 2;
			}
		}
		const ferramenta = comando === 'revisar' ? 'revisao_pedir' : comando;
		if (!FERRAMENTAS.some((f) => f.nome === ferramenta)) {
			io.err(`Comando desconhecido: ${comando}\n\n${AJUDA}`);
			return 2;
		}
		const r = await usarFerramenta(ferramenta, entrada, {slug, autor: agenteDoTerminal(), deps, progresso: (l) => io.err(l)});
		if (!r.ok) {
			io.err(saidaJson ? json(r) : `${r.recusada ? 'Recusado' : 'Falhou'}: ${r.motivo}`);
			return 1;
		}
		io.out(saidaJson ? json(r) : `${r.texto}${r.aviso ? `\nAviso: ${r.aviso}` : ''}`);
		return 0;
	} catch (erro) {
		io.err(`Falhou: ${erro instanceof Error ? erro.message : String(erro)}`);
		return 1;
	}
}

const terminal: Io = {
	out: (t) => console.log(t),
	err: (t) => console.error(t),
	async confirmar(pergunta) {
		const leitor = createInterface({input: process.stdin, output: process.stdout});
		try {
			return /^(s|sim|y|yes)$/i.test((await leitor.question(`${pergunta}\n[s/N] `)).trim());
		} finally {
			leitor.close();
		}
	},
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	process.exitCode = await principal(process.argv.slice(2), terminal);
}
