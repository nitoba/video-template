/**
 * O código de verificação por e-mail (2FA) do login do produto, lido do Mailpit, a caixa de e-mail do ambiente LOCAL: o produto manda
 * o e-mail dali para o Mailpit, e este módulo pega o código da mensagem mais nova para o e-mail de captura, criada depois do envio.
 *
 * Só localhost/127.0.0.1: com um endereço de fora, nada é consultado. O código e o e-mail nunca aparecem num motivo de erro, e o
 * código só volta para quem o digita (`fonte.ts`), dentro do processo do navegador.
 */

export type Busca = typeof globalThis.fetch;

const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** O endereço do Mailpit, se for local (http, localhost ou 127.0.0.1); `undefined` para qualquer outro. */
export function mailpitLocal(endereco: string): URL | undefined {
	let url: URL;
	try {
		url = new URL(endereco);
	} catch {
		return undefined;
	}
	return url.protocol === 'http:' && HOSTS_LOCAIS.has(url.hostname) && url.username === '' && url.password === '' ? url : undefined;
}

type MensagemDaLista = {ID: string; Created: string};

const buscarMensagens = async (base: URL, email: string, busca: Busca): Promise<MensagemDaLista[]> => {
	const r = await busca(new URL(`/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=20`, base), {signal: AbortSignal.timeout(5000)});
	if (!r.ok) throw new Error(`o Mailpit respondeu HTTP ${r.status}`);
	const corpo = (await r.json()) as {messages?: MensagemDaLista[]};
	return corpo.messages ?? [];
};

/** Os ids das mensagens que já estão na caixa para `email`: o que existe antes do envio, para não confundir com o código novo. Vazio se não deu para ler. */
export async function idsDaCaixa(mailpit: string, email: string, busca: Busca = globalThis.fetch): Promise<Set<string>> {
	const base = mailpitLocal(mailpit);
	if (!base) return new Set();
	try {
		return new Set((await buscarMensagens(base, email, busca)).map((m) => m.ID));
	} catch {
		return new Set();
	}
}

/** O código de seis dígitos do texto de um e-mail: a linha que só tem o código; senão o primeiro número de seis dígitos solto. */
export function codigoDoTexto(texto: string): string | undefined {
	return /^\s*(\d{6})\s*$/m.exec(texto)?.[1] ?? /(?<!\d)(\d{6})(?!\d)/.exec(texto)?.[1];
}

export type OpcoesDoCodigo = {
	mailpit: string;
	email: string;
	/** Os ids que já existiam antes do envio (`idsDaCaixa`). */
	idsAntes: ReadonlySet<string>;
	/** Quando o envio começou (ms desde 1970): uma mensagem criada antes disso, com folga de `folgaMs`, não é a nova. */
	enviadoEm: number;
	busca?: Busca;
	/** Quanto esperar o e-mail chegar. Padrão 20 s. */
	esperaMs?: number;
	intervaloMs?: number;
	folgaMs?: number;
};

export type ResultadoDoCodigo = {ok: true; codigo: string} | {ok: false; motivo: string};

/**
 * Espera chegar uma mensagem nova (id que não estava na caixa e criada depois do envio) e devolve o código dela. Uma busca só:
 * não dispara reenvio nenhum. Os motivos são frases fixas, sem e-mail nem código.
 */
export async function buscarCodigo(o: OpcoesDoCodigo): Promise<ResultadoDoCodigo> {
	const base = mailpitLocal(o.mailpit);
	if (!base) return {ok: false, motivo: 'o Mailpit cadastrado não é local (só localhost ou 127.0.0.1 é aceito para ler o código)'};
	const busca = o.busca ?? globalThis.fetch;
	const limite = Date.now() + (o.esperaMs ?? 20_000);
	const desde = o.enviadoEm - (o.folgaMs ?? 5000);
	let falhaDeRede = false;
	for (;;) {
		try {
			const novas = (await buscarMensagens(base, o.email, busca))
				.filter((m) => !o.idsAntes.has(m.ID) && Date.parse(m.Created) >= desde)
				.sort((a, b) => Date.parse(b.Created) - Date.parse(a.Created));
			for (const m of novas) {
				const r = await busca(new URL(`/api/v1/message/${encodeURIComponent(m.ID)}`, base), {signal: AbortSignal.timeout(5000)});
				if (!r.ok) continue;
				const codigo = codigoDoTexto(String(((await r.json()) as {Text?: string}).Text ?? ''));
				if (codigo) return {ok: true, codigo};
			}
			falhaDeRede = false;
		} catch {
			falhaDeRede = true;
		}
		if (Date.now() >= limite) {
			return {ok: false, motivo: falhaDeRede ? 'não consegui falar com o Mailpit para ler o código de verificação' : 'o e-mail com o código de verificação não chegou ao Mailpit a tempo'};
		}
		await new Promise((resolver) => setTimeout(resolver, o.intervaloMs ?? 500));
	}
}
