import {userInfo} from 'node:os';
import type {Autor, Sessao} from './esquemas';

/** O nome de quem aprova vem do usuário do sistema, nunca de um e-mail (`USER=ana@x.com` vira `ana`). */
export function nomeDoHumano(env: Record<string, string | undefined> = process.env): string {
	let bruto = env.USER?.trim();
	if (!bruto) {
		try {
			bruto = userInfo().username;
		} catch {
			bruto = '';
		}
	}
	const nome = bruto.split('@')[0]?.trim();
	return nome || 'humano';
}

export function humano(nome = nomeDoHumano()): Autor {
	return {tipo: 'humano', nome};
}

/** A sessão que a linha de comando usa ao chamar uma ferramenta: um agente de mentira, para as regras valerem como valem para o pi. */
export const SESSAO_DO_TERMINAL: Sessao = {id: 'cli', modelo: {provedor: 'cli', id: 'harness'}, origem: 'terminal'};

export function agenteDoTerminal(): Autor {
	return {tipo: 'agente', sessao: SESSAO_DO_TERMINAL};
}

/** O texto que os eventos guardam em `sessao` (itens, vetos, metas): a sessão do agente, ou quem é o humano. */
export function sessaoId(autor: Autor): string {
	return autor.tipo === 'agente' ? autor.sessao.id : `humano:${autor.nome}`;
}
