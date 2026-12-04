// Formatos de texto do Estúdio (DESIGN.md, "Público e voz"): hora 14h30, data 26/11, dólares como US$ 0,43,
// segundos com vírgula. Funções puras, sem ICU.
import type {Modelo} from './tipos-do-core';

const dois = (n: number) => String(n).padStart(2, '0');

/** `14h31`. Milissegundos desconhecidos (0) dão texto vazio. */
export function formatarHora(ms: number): string {
	if (!ms) return '';
	const d = new Date(ms);
	return `${dois(d.getHours())}h${dois(d.getMinutes())}`;
}

/** `26/11`. */
export function formatarData(ms: number): string {
	const d = new Date(ms);
	return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`;
}

/** `14h31` no dia de `agora`; `ontem 18h10` no dia anterior; `26/11 18h10` antes disso. */
export function formatarQuando(ms: number, agora: number): string {
	if (!ms) return '';
	const dia = (t: number) => {
		const d = new Date(t);
		return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
	};
	const dias = Math.round((dia(agora) - dia(ms)) / 86_400_000);
	if (dias <= 0) return formatarHora(ms);
	if (dias === 1) return `ontem ${formatarHora(ms)}`;
	return `${formatarData(ms)} ${formatarHora(ms)}`;
}

/** `38 s`, `1m 12s`. */
export function formatarDuracao(ms: number): string {
	const s = Math.max(0, Math.round(ms / 1000));
	return s < 60 ? `${s} s` : `${Math.floor(s / 60)}m ${dois(s % 60)}s`;
}

/** `claude-opus-5-5` vira `Opus 5.5`; o que não segue esse formato volta como o id. */
export function nomeDoModelo(m: Pick<Modelo, 'id'>): string {
	const partes = m.id.replace(/^claude-/, '').split('-');
	const nome = partes.find((p) => /^[a-z]+$/.test(p));
	const versao = partes.filter((p) => /^\d+$/.test(p));
	if (!nome || versao.length === 0 || partes[0] !== nome) return m.id;
	return `${nome[0]!.toUpperCase()}${nome.slice(1)} ${versao.join('.')}`;
}

/** `3880` vira `3.880`. */
export const milhar = (n: number): string => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** `0.43` vira `US$ 0,43`; abaixo de dez centavos, três casas (`US$ 0,043`). */
export const formatarDolares = (n: number): string => (n === 0 ? 'US$ 0' : `US$ ${n.toFixed(n < 0.1 ? 3 : 2).replace('.', ',')}`);

/** `1000000` vira `1M`; `200000` vira `200k`. */
export function janelaCurta(n: number): string {
	if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`.replace('.', ',');
	if (n >= 1000) return `${Math.round(n / 1000)}k`;
	return String(n);
}

/** Os primeiros caracteres de um hash, como o desenho mostra. */
export const hashCurto = (hash: string, n = 8): string => hash.slice(0, n);

/** `18.7` vira `18,7 s`. */
export const segundosComVirgula = (s: number): string => `${(Math.round(s * 10) / 10).toString().replace('.', ',')} s`;

const PROVEDORES: Record<string, string> = {anthropic: 'Anthropic', openai: 'OpenAI', 'openai-codex': 'OpenAI (Codex)', google: 'Google', 'google-gemini-cli': 'Google (Gemini)', kiro: 'Kiro'};

/** O nome de um provedor do pi para mostrar (o id vem do auth.json; ids que não conhecemos aparecem como estão). */
export const nomeDoProvedor = (id: string): string => PROVEDORES[id] ?? id;
