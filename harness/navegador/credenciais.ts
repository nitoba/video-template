/**
 * O login do produto que o harness digita sozinho (`entrar`), lido de `~/.config/video-harness/produto.json`:
 *
 *   {"produtos": {"agrotrace": {"url": "http://localhost:4200", "login": "/#/login/agro", "email": "...", "senha": "...",
 *                                "certificadora": "PROGRAMA DEMONSTRAÇÃO", "mailpit": "http://localhost:8025"}}}
 *
 * O arquivo mora fora do repositório, como a chave da ElevenLabs, e o agente não o lê: `podeLer` e `podeRodar` (core/regras.ts)
 * recusam o caminho. Só este módulo o abre, dentro do processo do navegador, e nada daqui volta ao agente: os erros são frases
 * fixas, nunca o conteúdo do arquivo nem a mensagem do `JSON.parse` (que cita um trecho do texto lido).
 */
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {diretorioDaChave} from '../core/regras';

export type CredencialDoProduto = {
	/** Onde o produto roda: só a origem importa para casar com a página ("http://localhost:4200"). */
	url: string;
	/** Caminho da tela de login, com o "#" das rotas: "/#/login/agro". */
	login: string;
	email: string;
	senha: string;
	/** A certificadora padrão (nome ou slug): a que vale quando a captura não pede outra. */
	certificadora?: string;
	/** A caixa de e-mail local (Mailpit, "http://localhost:8025") de onde `entrar` tira o código da verificação por e-mail. Só localhost. */
	mailpit?: string;
};

export type LeituraDaCredencial = {ok: true; credencial: CredencialDoProduto} | {ok: false; motivo: string};

export const arquivoDoProduto = (): string => resolve(diretorioDaChave(), 'produto.json');

const texto = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined);

const origemDe = (url: string): string | undefined => {
	try {
		return new URL(url).origin;
	} catch {
		return undefined;
	}
};

/** A credencial do produto que roda em `origem` ("http://localhost:4200"). Nunca lança e nunca cita o conteúdo do arquivo. */
export function lerCredencial(origem: string, arquivo: string = arquivoDoProduto()): LeituraDaCredencial {
	let bruto: unknown;
	try {
		bruto = JSON.parse(readFileSync(arquivo, 'utf8'));
	} catch (erro) {
		const ausente = (erro as NodeJS.ErrnoException | undefined)?.code === 'ENOENT';
		return {ok: false, motivo: ausente ? 'não há login do produto cadastrado' : 'o arquivo do login do produto não pôde ser lido (confira o JSON)'};
	}
	const produtos = typeof bruto === 'object' && bruto !== null ? (bruto as {produtos?: unknown}).produtos : undefined;
	if (typeof produtos !== 'object' || produtos === null) return {ok: false, motivo: 'o arquivo do login do produto não tem "produtos"'};
	for (const p of Object.values(produtos as Record<string, unknown>)) {
		if (typeof p !== 'object' || p === null) continue;
		const o = p as Record<string, unknown>;
		const url = texto(o.url);
		if (!url || origemDe(url) !== origem) continue;
		const email = texto(o.email);
		const senha = texto(o.senha);
		if (!email || !senha) return {ok: false, motivo: `o login cadastrado para ${origem} não tem e-mail e senha`};
		return {ok: true, credencial: {url, login: texto(o.login) ?? '/#/login', email, senha, ...(texto(o.certificadora) && {certificadora: texto(o.certificadora)}), ...(texto(o.mailpit) && {mailpit: texto(o.mailpit)})}};
	}
	return {ok: false, motivo: `não há login do produto cadastrado para ${origem}`};
}

/** Tira de uma frase o e-mail, a senha e o código de verificação (quando já há um), onde quer que apareçam: a última rede antes de um texto sair do processo do navegador. */
export function semSegredos(frase: string, c: Pick<CredencialDoProduto, 'email' | 'senha'> & {codigo?: string}): string {
	let limpa = frase;
	for (const segredo of [c.senha, c.email, c.codigo]) if (segredo) limpa = limpa.split(segredo).join('***');
	return limpa;
}
