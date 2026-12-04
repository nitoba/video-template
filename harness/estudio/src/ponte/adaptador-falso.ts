/**
 * Um adaptador do pi que não abre processo: os testes da ponte mandam o `session/update` que querem (`emitir`) e dizem quando o
 * turno fecha. É o `ProcessoAcp` da ponte, trocado por quem o controla.
 */
import type {Modelo} from '../../../core';
import type {AtualizacaoAcp} from './normalizar';
import type {CriarAdaptador, ParadaAcp, PedidoDeAdaptador, ProcessoAcp} from './sessao-acp';

export class SessaoFalsa implements ProcessoAcp {
	readonly prompts: string[] = [];
	cancelamentos = 0;
	fechada = false;
	modeloAtual: Modelo;
	/** Roda quando o prompt chega, antes de o turno fechar: o agente "trabalhando" (grava arquivos, emite atualizações). */
	aoReceber?: (texto: string, sessao: SessaoFalsa) => void | Promise<void>;
	/** Se verdadeiro (o padrão), o turno fecha sozinho depois de `aoReceber`. Senão, o teste chama `concluir`. */
	automatica = true;
	private pendente?: {resolver(p: ParadaAcp): void; rejeitar(e: Error): void};

	constructor(
		readonly id: string,
		readonly pedido: PedidoDeAdaptador,
	) {
		this.modeloAtual = pedido.modelo ?? {provedor: 'falso', id: 'padrao'};
	}

	get emTurno(): boolean {
		return this.pendente !== undefined;
	}

	emitir(u: AtualizacaoAcp): void {
		this.pedido.aoAtualizar(u);
	}

	texto(delta: string): void {
		this.emitir({sessionUpdate: 'agent_message_chunk', content: {type: 'text', text: delta}});
	}

	concluir(parada: ParadaAcp = 'end_turn'): void {
		const p = this.pendente;
		this.pendente = undefined;
		p?.resolver(parada);
	}

	quebrar(erro: Error): void {
		const p = this.pendente;
		this.pendente = undefined;
		p?.rejeitar(erro);
	}

	/** O adaptador morre sem ser pedido. */
	sair(motivo = 'o adaptador saiu (código 1)'): void {
		this.pedido.aoSair(motivo);
		this.quebrar(new Error(motivo));
	}

	prompt(texto: string): Promise<ParadaAcp> {
		this.prompts.push(texto);
		return new Promise<ParadaAcp>((resolver, rejeitar) => {
			this.pendente = {resolver, rejeitar};
			void Promise.resolve(this.aoReceber?.(texto, this)).then(() => {
				if (this.automatica) this.concluir();
			});
		});
	}

	async cancelar(): Promise<void> {
		this.cancelamentos += 1;
		this.concluir('cancelled');
	}

	async trocarModelo(modelo: Modelo): Promise<void> {
		this.modeloAtual = modelo;
	}

	modelo(): Modelo {
		return this.modeloAtual;
	}

	async fechar(): Promise<void> {
		this.fechada = true;
	}
}

export type AdaptadorFalso = {criar: CriarAdaptador; sessoes: SessaoFalsa[]; ultima(): SessaoFalsa; ids: string[]; falharAoCriar?: Error};

/** `ids` são os ids que as próximas sessões recebem (para casar com os `sessao.id` que os eventos do histórico trazem). */
export function criarAdaptadorFalso(ids: string[] = []): AdaptadorFalso {
	const a: AdaptadorFalso = {
		ids,
		sessoes: [],
		ultima: () => a.sessoes.at(-1)!,
		criar: async (pedido) => {
			if (a.falharAoCriar) throw a.falharAoCriar;
			const s = new SessaoFalsa(a.ids.shift() ?? `falsa-${a.sessoes.length + 1}`, pedido);
			a.sessoes.push(s);
			return s;
		},
	};
	return a;
}
