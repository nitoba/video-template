/**
 * Acompanha o `historico.jsonl` de um vídeo e entrega cada evento novo, uma vez, em ordem de `seq`. O pi grava eventos pelo core
 * no processo dele (ferramentas, vetos da extensão), então a ponte só os percebe olhando o arquivo. Os eventos que a própria
 * ponte grava também passam por aqui: `verificarAgora` os entrega sem esperar o relógio.
 */
import {watch, type FSWatcher} from 'node:fs';
import {dirname} from 'node:path';
import {caminhoDoHistorico, ler, type Evento} from '../../../core';

export type Vigia = {
	/** O `seq` do último evento já entregue. */
	readonly ultimoSeq: number;
	verificarAgora(): void;
	parar(): void;
};

export type OpcoesDaVigia = {
	slug: string;
	raiz: string;
	/** Só os eventos com `seq` maior que este são entregues. */
	desde: number;
	aoEvento(evento: Evento): void;
	/** O relógio de reserva, para quando o sistema de arquivos não avisa. */
	intervaloMs?: number;
};

export function criarVigia({slug, raiz, desde, aoEvento, intervaloMs = 1000}: OpcoesDaVigia): Vigia {
	let ultimoSeq = desde;
	let parado = false;

	const verificarAgora = () => {
		if (parado) return;
		let eventos: Evento[];
		try {
			eventos = ler(slug, raiz);
		} catch {
			return; // uma escrita no meio (a última linha ainda incompleta): a próxima rodada lê inteiro
		}
		for (const ev of eventos) {
			if (ev.seq <= ultimoSeq) continue;
			ultimoSeq = ev.seq;
			aoEvento(ev);
		}
	};

	let observador: FSWatcher | undefined;
	try {
		const arquivo = caminhoDoHistorico(slug, raiz);
		observador = watch(dirname(arquivo), (_tipo, nome) => {
			if (!nome || nome === 'historico.jsonl') verificarAgora();
		});
		observador.on('error', () => {});
	} catch {
		// sem inotify, o relógio de reserva basta
	}
	const relogio = setInterval(verificarAgora, intervaloMs);
	relogio.unref();

	return {
		get ultimoSeq() {
			return ultimoSeq;
		},
		verificarAgora,
		parar() {
			parado = true;
			clearInterval(relogio);
			observador?.close();
		},
	};
}
