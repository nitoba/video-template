/**
 * Um papel (revisor...) roda como outro processo do pi, não pelo ACP (`rodarPapel` do core: `pi -p --mode json`). Aqui ele vira
 * uma sessão do Estúdio: a ponte traduz o progresso e a resposta dele em `EventoAgente`.
 */
import type {Modelo} from '../../../core';
import {rodarPapel, type DepsDoPapel} from '../../../core/papel';
import type {EventoAgente} from './contrato';

/** `progressoDoRegistro` do core escreve `[papel] ferramenta {args}`. */
const LINHA = /^\[[^\]]*\]\s+(\S+)\s*(.*)$/;

function argumentos(texto: string): unknown {
	try {
		return JSON.parse(texto);
	} catch {
		return texto;
	}
}

export async function executarSessaoDePapel(p: {papel: string; slug: string; modelo: Modelo; deps: Omit<DepsDoPapel, 'progresso'>; emitir(ev: EventoAgente): void}): Promise<void> {
	const {papel, slug, modelo, deps, emitir} = p;
	emitir({tipo: 'turno_inicio', modelo, papel});
	let n = 0;
	try {
		const r = await rodarPapel(
			{papel, slug, modelo: `${modelo.provedor}/${modelo.id}`},
			{
				...deps,
				progresso: (linha) => {
					const m = LINHA.exec(linha);
					if (!m) return;
					const chamada = `${papel}-${++n}`;
					emitir({tipo: 'ferramenta_inicio', chamada, nome: m[1]!, args: argumentos(m[2] ?? '')});
					emitir({tipo: 'ferramenta_fim', chamada, ok: true, resumo: ''}); // o pi -p só conta o início de cada ferramenta
				},
			},
		);
		if (r.resposta) emitir({tipo: 'texto', delta: r.resposta});
		if (r.erroDoModelo) emitir({tipo: 'erro', texto: r.erroDoModelo});
	} catch (erro) {
		if (!deps.sinal?.aborted) emitir({tipo: 'erro', texto: erro instanceof Error ? erro.message : String(erro)});
	}
	emitir({tipo: 'turno_fim'});
}
