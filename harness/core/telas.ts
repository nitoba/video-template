import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import Type from 'typebox';
import {ErroDoNavegadorDeCaptura, VARIAVEL_DO_NAVEGADOR, type AlvoNaPagina, type NavegadorDeCaptura, type Par} from '../navegador/protocolo';
import {clienteDoAmbiente} from '../navegador/cliente';
import {abrirNavegadorProprio} from '../navegador/proprio';
import {artefatoDe} from './artefatos';
import {sessaoId} from './autores';
import type {Ctx, Retorno} from './ferramentas';

/** Um navegador aberto para uma chamada de `tela_capturar`: o do Estúdio (que não se fecha) ou o headless do terminal (que se fecha ao fim). */
export type SessaoDeNavegador = {navegador: NavegadorDeCaptura; origem: 'estudio' | 'proprio'; fechar(): Promise<void>};
export type AbrirNavegador = (o: {raiz: string; sinal?: AbortSignal; env?: Record<string, string | undefined>}) => Promise<SessaoDeNavegador>;

/** O navegador do Estúdio, quando este processo foi aberto por ele (`HARNESS_NAVEGADOR`); senão um headless próprio, com o mesmo bloqueio e o mesmo perfil. */
export const abrirNavegadorPadrao: AbrirNavegador = async ({raiz, sinal, env = process.env}) => {
	const cliente = clienteDoAmbiente(env, {sinal});
	if (cliente) return {navegador: cliente, origem: 'estudio', fechar: async () => {}};
	const proprio = await abrirNavegadorProprio({raiz, sinal});
	return {navegador: proprio.navegador, origem: 'proprio', fechar: proprio.fechar};
};

/** O clique ia gravar dados, ou o bloqueio de escrita não ligou: é uma regra, não uma falha (vira veto). */
export class RecusaDaCaptura extends Error {
	override name = 'RecusaDaCaptura';
}

const AlvoDaPagina = {
	seletor: Type.Optional(Type.String({description: 'Seletor CSS do elemento.'})),
	texto: Type.Optional(Type.String({description: 'Ou o texto que o elemento mostra (o mais interno que contém esse texto).'})),
};

export const ParametrosDaTela = Type.Object(
	{
		nome: Type.String({pattern: '^[a-z0-9]+(-[a-z0-9]+)*$', description: 'Nome do arquivo, em kebab-case: vira public/<slug>/telas/<nome>.jpg e o item "tela-<nome>".'}),
		url: Type.Optional(Type.String({description: 'Onde abrir antes de tudo, com o "#" das rotas do web/CMS: http://localhost:4200/#/dashboard/... Sem ela, segue na página que já está aberta.'})),
		certificadora: Type.Optional(
			Type.String({
				minLength: 1,
				description:
					'Certificadora (programa) em que a tela deve ser capturada, pelo nome exato ("ATER - JBS") ou pelo slug ("ater-jbs"); sem acento nem caixa. O sistema tem as do Agrotrace (AGRO) e as do Pectrace (PEC), e cada tela só existe na certificadora que a tem: informe a certificadora de cada captura do plano. Sem ela, vale a padrão do login cadastrado. Se a sessão está em outra, a ferramenta troca pela troca de contexto do produto (e lê o código de verificação por e-mail no Mailpit local, quando a certificadora o exige).',
			}),
		),
		passos: Type.Optional(
			Type.Array(
				Type.Object(
					{
						acao: Type.Union([Type.Literal('clicar'), Type.Literal('esperar')]),
						...AlvoDaPagina,
						ms: Type.Optional(Type.Integer({minimum: 100, maximum: 60000, description: 'Só em "esperar": quanto esperar o elemento aparecer. Padrão 8000.'})),
					},
					{additionalProperties: false},
				),
				{description: 'Como chegar ao estado da tela, na ordem. "clicar" só em alvos de navegação (aba, menu, linha); "esperar" até o elemento aparecer.'},
			),
		),
		abreviar: Type.Optional(
			Type.Array(Type.Object({de: Type.String({minLength: 1}), para: Type.String()}, {additionalProperties: false}), {
				description: 'Dados pessoais a abreviar antes da captura, como {de: "Wesley Santos", para: "Wesley S."}. A troca vale em texto e em campos de formulário; a captura só sai com nenhum original sobrando.',
			}),
		),
		alvos: Type.Optional(
			Type.Array(Type.Object({nome: Type.String({pattern: '^[A-Za-z][A-Za-z0-9]*$', description: 'Nome do ponto no story.ts, em camelCase: abaValidacao.'}), ...AlvoDaPagina}, {additionalProperties: false}), {
				description: 'Elementos que o cursor do vídeo vai clicar: a ferramenta mede cada um e devolve o centro em px da tela.',
			}),
		),
		tamanho: Type.Optional(Type.Union([Type.Literal('1440x900'), Type.Literal('1680x1050')], {description: 'Janela em px CSS; a captura sai em 2x. Padrão 1440x900; use 1680x1050 se a navbar quebrar a 1440.'})),
		posicao: Type.Optional(Type.Object({n: Type.Integer({minimum: 1}), de: Type.Integer({minimum: 1})}, {additionalProperties: false, description: 'Quando for uma de várias telas ("3 de 6"): o véu do Estúdio mostra "pi capturando 3 de 6".'})),
	},
	{additionalProperties: false},
);
export type ParametrosDaTela = Type.Static<typeof ParametrosDaTela>;

export const DESCRICAO_DA_CAPTURA =
	'Captura uma tela real do produto em escala 2 (PNG 2880x1800 de uma janela 1440x900, entregue em JPEG em public/<slug>/telas/<nome>.jpg), com dados pessoais abreviados e os pontos de clique medidos, e a publica como item "tela". ' +
	'Roda no navegador da aba Produto do Estúdio (se o pi foi aberto por ele) ou num navegador headless próprio, sempre com o bloqueio de escrita ligado: nenhuma requisição que grava dados sai do navegador. ' +
	'Esse bloqueio é a rede de segurança, não a regra: NUNCA clique em ação que grava dados (Salvar, Ligar, Dispensar, Tratar, Pré-carregar, Enviar formulário); os passos "clicar" são só para navegar (aba, menu, linha), e a ferramenta recusa o que parece gravar. ' +
	'Estados que só existem depois de gravar viram remendo desenhado por cima da captura, nunca clique. ' +
	'Você nunca digita senha nem código de verificação: se houver login do produto cadastrado (~/.config/video-harness/produto.json, que o agente não lê), a ferramenta entra sozinha, uma vez, e a senha nunca passa por você. ' +
	'Informe `certificadora` em cada captura (cada tela só existe na certificadora que a tem: o Agrotrace e o Pectrace têm dezenas): a ferramenta põe a sessão nela, trocando de certificadora se preciso, e deixa a interface em português. O código de verificação por e-mail (2FA) ela lê sozinha no Mailpit local; o app autenticador ela não resolve. ' +
	'Sem login cadastrado, ou se o produto recusar ou pedir o app autenticador, ela para e você pede à pessoa que entre pelo Estúdio ou cadastre o login. Não tente entrar de novo. ' +
	'A abreviação cobre texto e campos de formulário; imagens com dado pessoal (assinaturas) ela não vê. Olhe a imagem depois e procure o que escapou; capture de novo com o mesmo nome para corrigir. ' +
	'Os pontos devolvidos (px da tela de 1440x900) vão para o story.ts do vídeo.';

const LARGURA_PADRAO = 1440;

function tamanhoDe(texto: string | undefined): {largura: number; altura: number} {
	if (!texto) return {largura: LARGURA_PADRAO, altura: 900};
	const [largura, altura] = texto.split('x').map(Number);
	return {largura: largura!, altura: altura!};
}

/** Largura e altura do PNG, lidas do cabeçalho (IHDR). */
export function dimensoesDoPng(png: Buffer): {largura: number; altura: number} {
	return {largura: png.readUInt32BE(16), altura: png.readUInt32BE(20)};
}

const CADASTRAR_LOGIN = 'Também dá para a pessoa cadastrar o login do produto em ~/.config/video-harness/produto.json: aí a ferramenta entra sozinha, sem você ver a senha.';

const PEDIR_LOGIN = {
	estudio: `A página pede login. A ferramenta não digita senha nem código: peça à pessoa para entrar na aba Produto do Estúdio (login e verificação em duas etapas), espere ela avisar e capture de novo. ${CADASTRAR_LOGIN}`,
	proprio: `A página pede login, e o navegador de captura do terminal não tem sessão (a ferramenta não digita senha nem código). Peça à pessoa para entrar uma vez pela aba Produto do Estúdio, que guarda o perfil (ESTUDIO_PERFIL, se ela usa outro), e peça de novo. ${CADASTRAR_LOGIN}`,
} as const;

/** O pedido de login com o motivo de `entrar` (sem login cadastrado, o produto recusou, pede código...), que nunca leva a senha. */
const pedirLogin = (origem: 'estudio' | 'proprio', motivo?: string): string => (motivo ? `${PEDIR_LOGIN[origem]} (O login automático não entrou: ${motivo}.)` : PEDIR_LOGIN[origem]);

function traduzir(erro: unknown, origem: 'estudio' | 'proprio'): Error {
	if (!(erro instanceof ErroDoNavegadorDeCaptura)) return erro instanceof Error ? erro : new Error(String(erro));
	switch (erro.codigo) {
		case 'login':
			return new Error(pedirLogin(origem));
		case 'acao-que-grava':
		case 'modo-captura':
			return new RecusaDaCaptura(erro.message);
		case 'servidor-fora':
			return new Error(`${erro.message} Peça à pessoa para subir só a API e o frontend necessário (e estar logada), confirme com ela e tente de novo.`);
		case 'navegador-ausente':
			return new Error('O navegador de captura (o chrome-headless-shell do Remotion) não está instalado. Peça à pessoa para rodar `bunx remotion browser ensure`.');
		case 'sem-navegador':
			return new Error(`${erro.message}${origem === 'estudio' ? '' : ' Tente de novo.'}`);
		default:
			return new Error(erro.message);
	}
}

const alvoDe = (p: {seletor?: string; texto?: string}): AlvoNaPagina => ({...(p.seletor !== undefined && {seletor: p.seletor}), ...(p.texto !== undefined && {texto: p.texto})});
const comoTexto = ({seletor, texto}: AlvoNaPagina) => (seletor !== undefined ? seletor : `"${texto}"`);

function validar(p: ParametrosDaTela): Par[] {
	const pares = p.abreviar ?? [];
	for (const [i, par] of pares.entries()) {
		if (par.de.trim() === '') throw new Error(`abreviar[${i}]: o texto original está vazio.`);
		if (par.de === par.para) throw new Error(`abreviar[${i}]: o texto novo é igual ao original; não abrevia nada.`);
	}
	const nomes = (p.alvos ?? []).map((a) => a.nome);
	const repetido = nomes.find((n, i) => nomes.indexOf(n) !== i);
	if (repetido) throw new Error(`alvos: o nome "${repetido}" aparece duas vezes.`);
	for (const a of p.alvos ?? []) if ((a.seletor === undefined) === (a.texto === undefined)) throw new Error(`alvos.${a.nome}: passe o seletor ou o texto (um dos dois).`);
	for (const [i, s] of (p.passos ?? []).entries()) if ((s.seletor === undefined) === (s.texto === undefined)) throw new Error(`passos[${i}]: passe o seletor ou o texto (um dos dois).`);
	return pares;
}

export async function capturarTela(ctx: Ctx, p: ParametrosDaTela): Promise<Retorno> {
	const pares = validar(p);
	const tamanho = tamanhoDe(p.tamanho);
	const abrir = ctx.deps.navegador ?? abrirNavegadorPadrao;
	const interrompido = () => {
		if (ctx.sinal?.aborted) throw new Error('A captura foi interrompida.');
	};

	ctx.progresso('Abrindo o navegador de captura...');
	const sessao = await abrir({raiz: ctx.deps.raiz, sinal: ctx.sinal}).catch((erro) => {
		throw traduzir(erro, process.env[VARIAVEL_DO_NAVEGADOR] ? 'estudio' : 'proprio');
	});
	const {navegador: nav, origem} = sessao;
	let veuLigado = false;

	try {
		const barradasAntes = (await nav.estado()).bloqueios; // o que a página tentar gravar ao carregar também conta
		if (p.posicao) {
			veuLigado = true;
			await nav.veu({atual: p.posicao.n, total: p.posicao.de, nome: p.nome});
		}
		if (p.url) {
			ctx.progresso(`Abrindo ${p.url}`);
			await nav.abrir(p.url); // liga o bloqueio de escrita antes de navegar
		}
		// O bloqueio de escrita é obrigatório: sem ele ligado, nada mais acontece.
		const ligado = await nav.modoCaptura(true);
		if (!ligado.modoCaptura) throw new RecusaDaCaptura('Não consegui ligar o modo captura (o bloqueio de escrita do navegador); sem ele a ferramenta não clica em nada nem captura.');
		interrompido();
		let chegou = await nav.estado();
		if (!chegou.aberto) throw new Error('Não há página aberta no navegador de captura: passe `url`.');
		// Uma tentativa só: o login e a certificadora são digitados e escolhidos dentro do navegador, com o que está em produto.json
		// (a senha e o código de verificação não passam por aqui). Sem login cadastrado, só atrapalha quem pediu certificadora ou quem
		// está sem sessão; uma sessão aberta à mão na aba Produto segue como está.
		ctx.progresso(chegou.loginPendente ? 'A página pede login: entrando com o login cadastrado do produto...' : p.certificadora ? `Conferindo a certificadora "${p.certificadora}"...` : 'Conferindo a certificadora da sessão...');
		const login = await nav.entrar(p.url, p.certificadora);
		if (!login.entrou) {
			if (login.semCredencial && !chegou.loginPendente && p.certificadora === undefined) {
				// sessão aberta à mão, e nada a ajustar
			} else if (login.semCredencial && !chegou.loginPendente) {
				throw new Error(`A captura pede a certificadora "${p.certificadora}", mas ${login.motivo ?? 'não há login do produto cadastrado'}: a ferramenta não consegue trocar a certificadora. ${CADASTRAR_LOGIN}`);
			} else {
				throw new Error(pedirLogin(origem, login.motivo));
			}
		} else {
			interrompido();
			if (p.url) await nav.abrir(p.url); // o login leva ao painel do produto; volta para onde a captura pediu
			chegou = await nav.estado();
			if (chegou.loginPendente) throw new Error(pedirLogin(origem, 'a página voltou a pedir login logo depois de entrar (confira se a rota de `url` existe: o produto manda rota desconhecida para o login)'));
		}
		if (chegou.loginPendente) throw new Error(pedirLogin(origem));

		const passos = p.passos ?? [];
		for (const [i, passo] of passos.entries()) {
			interrompido();
			const alvo = alvoDe(passo);
			if (passo.acao === 'esperar') {
				ctx.progresso(`Passo ${i + 1} de ${passos.length}: esperando ${comoTexto(alvo)}`);
				if (!(await nav.esperar(alvo, passo.ms))) throw new Error(`Passo ${i + 1}: ${comoTexto(alvo)} não apareceu na página.`);
			} else {
				ctx.progresso(`Passo ${i + 1} de ${passos.length}: clicando em ${comoTexto(alvo)}`);
				await nav.clicar(alvo);
			}
		}
		if (passos.length && (await nav.estado()).loginPendente) throw new Error(pedirLogin(origem, 'a sessão caiu no meio dos passos'));

		if (pares.length) {
			ctx.progresso(`Abreviando ${pares.length} ${pares.length === 1 ? 'nome' : 'nomes'}...`);
			const r = await nav.abreviar(pares);
			if (r.sobrou.length) {
				throw new Error(`Depois de abreviar ainda aparece o original: ${r.sobrou.map((s) => `"${s.de}" em ${s.onde}`).join('; ')}. Nada foi capturado. Confira o texto exato (maiúsculas, espaços).`);
			}
		}

		interrompido();
		const medidas = p.alvos?.length ? (ctx.progresso(`Medindo ${p.alvos.length} ${p.alvos.length === 1 ? 'alvo' : 'alvos'}...`), await nav.medir(p.alvos.map((a) => ({nome: a.nome, alvo: alvoDe(a)})))) : [];

		ctx.progresso('Capturando em escala 2...');
		const captura = await nav.capturar({pares, tamanho});
		const barradasDepois = (await nav.estado()).bloqueios;
		const barradas = barradasDepois >= barradasAntes ? barradasDepois - barradasAntes : barradasDepois; // um navegador novo recomeça a contagem

		// Os arquivos no lugar onde a skill capturar-telas os deixa, para o Video.tsx usar igual.
		const pasta = join(ctx.deps.raiz, 'public', ctx.slug, 'telas');
		const caminhoPng = `public/${ctx.slug}/telas/${p.nome}.png`;
		const caminhoJpg = `public/${ctx.slug}/telas/${p.nome}.jpg`;
		const caminhoPontos = `public/${ctx.slug}/telas/${p.nome}.json`;
		mkdirSync(pasta, {recursive: true});
		writeFileSync(join(ctx.deps.raiz, caminhoPng), captura.png);
		const pixels = dimensoesDoPng(captura.png);

		ctx.progresso('Convertendo para JPEG...');
		const conversao = await ctx.deps.executar('ffmpeg', ['-y', '-loglevel', 'error', '-i', caminhoPng, '-q:v', '2', caminhoJpg], {cwd: ctx.deps.raiz, sinal: ctx.sinal}).catch((erro: unknown) => ({
			codigo: 1,
			stdout: '',
			stderr: erro instanceof Error ? erro.message : String(erro),
		}));
		const virouJpeg = conversao.codigo === 0;
		if (virouJpeg) rmSync(join(ctx.deps.raiz, caminhoPng), {force: true});
		const imagem = virouJpeg ? caminhoJpg : caminhoPng;

		const pontos = Object.fromEntries(medidas.map((m) => [m.nome, m.ponto]));
		const caixas = Object.fromEntries(medidas.map((m) => [m.nome, {x: round(m.caixa.x), y: round(m.caixa.y), largura: round(m.caixa.largura), altura: round(m.caixa.altura)}]));
		// Só a contagem das trocas: os nomes originais não ficam em arquivo nenhum.
		writeFileSync(
			join(ctx.deps.raiz, caminhoPontos),
			`${JSON.stringify({nome: p.nome, largura: captura.tamanho.largura, altura: captura.tamanho.altura, escala: captura.escala, imagem: `${p.nome}.${virouJpeg ? 'jpg' : 'png'}`, pontos, caixas, textosAbreviados: captura.trocas}, null, '\t')}\n`,
		);

		const item = `tela-${p.nome}`;
		const artefatos = [imagem, caminhoPontos].map((c) => artefatoDe(ctx.deps.raiz, c));
		ctx.anexar({tipo: 'item_publicado', item, tipoItem: 'tela', titulo: `Tela ${p.nome} (${captura.tamanho.largura}×${captura.tamanho.altura}, ${captura.escala}x)`, artefatos, sessao: sessaoId(ctx.autor)});

		const avisos = [
			!virouJpeg && `O ffmpeg não converteu para JPEG (${conversao.stderr.trim().split('\n').pop() || `código ${conversao.codigo}`}); a captura ficou em PNG em ${caminhoPng}.`,
			pixels.largura !== captura.tamanho.largura * captura.escala && `O PNG tem ${pixels.largura}×${pixels.altura}, não ${captura.tamanho.largura * captura.escala}×${captura.tamanho.altura * captura.escala}: confira a escala.`,
			...medidas.filter((m) => !m.dentro).map((m) => `O alvo "${m.nome}" está fora da janela capturada (caixa em y=${round(m.caixa.y)}, x=${round(m.caixa.x)}): o ponto não aparece nesta captura.`),
		].filter((a): a is string => typeof a === 'string');

		const linhasDePontos = medidas.map((m) => `  ${m.nome}: {x: ${m.ponto.x}, y: ${m.ponto.y}}`);
		const texto = [
			`Tela "${p.nome}" capturada: ${imagem} (${pixels.largura}×${pixels.altura}; janela ${captura.tamanho.largura}×${captura.tamanho.altura} a ${captura.escala}x). ${captura.trocas ? `${captura.trocas} textos abreviados, e nenhum original sobrou no DOM.` : 'Nada abreviado.'}${barradas > 0 ? ` O modo captura barrou ${barradas} ${barradas === 1 ? 'escrita' : 'escritas'} que a página tentou fazer.` : ''}`,
			medidas.length ? `Pontos medidos, em px da tela ${captura.tamanho.largura}×${captura.tamanho.altura} (o centro de cada alvo; vão para o story.ts, e ficam também em ${caminhoPontos}):\n${linhasDePontos.join('\n')}` : '',
			`Item ${item} publicado. Olhe a imagem agora e procure nome ou dado pessoal que você não listou em \`abreviar\`; se achar, capture de novo com o mesmo nome.`,
		].filter(Boolean);
		return {texto: texto.join('\n'), ...(avisos.length && {aviso: avisos.join(' ')}), dados: {item, imagem, pontos: caminhoPontos, medidas: pontos, largura: captura.tamanho.largura, altura: captura.tamanho.altura, escala: captura.escala, textosAbreviados: captura.trocas, escritasBarradas: barradas}};
	} catch (erro) {
		throw traduzir(erro, origem);
	} finally {
		if (veuLigado) await nav.veu(null).catch(() => {});
		await sessao.fechar().catch(() => {});
	}
}

const round = (n: number) => Math.round(n * 10) / 10;
