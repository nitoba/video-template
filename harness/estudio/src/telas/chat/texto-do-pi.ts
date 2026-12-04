// Funções puras do chat: o texto do pi em partes (texto e código), os argumentos de uma chamada em uma linha, o ícone de
// cada ferramenta e a duração. Testadas em chat.test.ts.
import type {ParteDaMensagem} from '../../componentes/chat/mensagem';
import type {DadosDaFerramenta} from '../../dados/chat';
import type {Chamada} from '../../estado/modelo';
import {formatarDuracao} from '../../estado/formatos';

/** Separa os blocos de código (```linguagem ... ```) do texto. Um bloco ainda aberto (o pi está escrevendo) já conta como código. */
export function partesDoTexto(texto: string): ParteDaMensagem[] {
	const partes: ParteDaMensagem[] = [];
	const re = /```([\w+-]*)\n?([\s\S]*?)(?:```|$)/g;
	let fim = 0;
	for (const m of texto.matchAll(re)) {
		const antes = texto.slice(fim, m.index).trim();
		if (antes) partes.push({tipo: 'texto', texto: antes});
		partes.push({tipo: 'codigo', linguagem: m[1] || 'texto', codigo: (m[2] ?? '').replace(/\n$/, '')});
		fim = (m.index ?? 0) + m[0].length;
	}
	const resto = texto.slice(fim).trim();
	if (resto || partes.length === 0) partes.push({tipo: 'texto', texto: resto});
	return partes;
}

const ICONES: Record<string, string> = {
	render: 'clapperboard',
	conferir: 'scan-search',
	bash: 'terminal',
	folha: 'images',
	write: 'file-pen',
	edit: 'pencil',
	read: 'file-text',
	tela_capturar: 'camera',
	narracao_estimar: 'mic',
	narracao_gerar: 'mic',
	achado_responder: 'message-square-reply',
	item_publicar: 'upload',
	portao_pedir: 'hand',
	video_estado: 'list-checks',
	revisao_pedir: 'scan-eye',
};
export const iconeDaFerramenta = (nome: string): string => ICONES[nome] ?? 'wrench';

const valorCurto = (v: unknown): string => (Array.isArray(v) ? v.map(valorCurto).join(', ') : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v));

/** `{alcance: 'prova'}` vira `alcance: prova`; um caminho ou comando vai sozinho; nada vira vazio. */
export function resumoDosArgs(args: unknown, limite = 90): string {
	if (args === null || args === undefined) return '';
	if (typeof args !== 'object') return String(args).slice(0, limite);
	const o = args as Record<string, unknown>;
	const unico = (['path', 'caminho', 'comando', 'command'] as const).map((k) => o[k]).find((v) => typeof v === 'string') as string | undefined;
	const texto = unico ?? Object.entries(o).map(([k, v]) => `${k}: ${valorCurto(v)}`).join(' · ');
	return texto.length > limite ? `${texto.slice(0, limite - 1)}…` : texto;
}

export function dadosDaFerramenta(c: Chamada, agora: number): DadosDaFerramenta {
	return {
		rotulo: c.nome,
		icone: iconeDaFerramenta(c.nome),
		args: resumoDosArgs(c.args),
		status: c.status,
		...(c.status === 'concluida' || c.status === 'rodando' ? {duracao: formatarDuracao((c.fim ?? agora) - c.inicio)} : {}),
	};
}

/** Quantas chamadas pedem agrupar numa linha do tempo recolhível. */
export const MINIMO_PARA_AGRUPAR = 3;
