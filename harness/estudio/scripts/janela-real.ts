// `bun run janela-real`: abre o app do Estúdio numa janela de verdade com a PONTE REAL (`ESTUDIO_PONTE=real`) e confere o
// player e os comentários com dados de verdade, sem ninguém clicando:
//   1. um vídeo cujo portão da prova foi aprovado, mas que nunca rodou `render` (`patrimonio-checkwork`), mostra o render
//      dele no player, em vez de "Sem render", e o abre só para ver (sem o botão Comentar);
//   2. comentar no player grava um `comentario` no `historico.jsonl` do vídeo que a tela mandou (`slug` explícito), com o
//      marco da timeline, e não no do vídeo irmão que tem o mesmo item;
//   3. responder ao ponto grava um `comentario` com `respondeA` e a conversa mostra as duas mensagens;
//   4. o fps e o total de quadros vêm da `timeline.json` do vídeo (o tempo total do player).
//   5. (sem janela, depois que ela fecha) a ponte real cria um vídeo vertical, em luz e sem voz com o `bun run novo` de verdade, numa
//      raiz temporária: a `timeline.json` sai 1080×1920, o briefing nasce sem narração e a composição entra com largura e altura;
//   6. (sem janela) um turno vetado, o Estúdio reinicia (outra ponte, as mesmas pastas) e Desfazer ainda devolve o arquivo, e recusa
//      quando o arquivo mudou de novo depois do turno. O pi é um adaptador falso: nenhuma sessão de verdade, nada de API paga.
//
// Nada do repositório é tocado. A ponte trabalha numa raiz de template TEMPORÁRIA: cópias das pastas dos vídeos (os
// `historico.jsonl` de `src/videos/` são arquivos reais do projeto, alguns fora do git) e links para os MP4 de `out/`, mais
// `remotion.config.ts`, `package.json` e `harness/pi/index.ts` de mentira só para a pasta valer como template. A pasta
// entra pelo `estudio.json` de um HOME temporário. No fim o script confere o sha256 de todos os `historico.jsonl` reais.
// Também não sobe nada: um `bunx` de mentira no PATH impede o pacote do Remotion (o "elemento no ponto", que a prova não
// mede) de baixar ou rodar coisa, e nenhuma sessão do pi é aberta (nada de API paga).
// A janela rouba o foco por uns segundos (no Linux o GPUIX ignora `focus: false`).
import {launch} from '@gpuix/react/automation';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {carregar, ler, type Estado} from '../../core';
import {ATE_O_TRATAMENTO, gravarHistorico} from '../../core/fixtures';
import {criarAdaptadorFalso} from '../src/ponte/adaptador-falso';
import {criarPonteReal} from '../src/ponte/ponte-real';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
/** A raiz do repositório de verdade: de onde saem os vídeos copiados e onde nada pode mudar. */
const REPOSITORIO = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
/** Sem portão de prova no histórico e sem item de render: o caso do "Sem render". */
const SEM_ITEM = 'patrimonio-checkwork';
/** Com o item `render-152`, o MP4 em `out/` e uma timeline. A cópia `-b` tem o mesmo item: só o `slug` diz qual é qual. */
const COM_ITEM = 'teste-estudio';
const IRMAO = `${COM_ITEM}-b`;

const falhas: string[] = [];
const confere = (ok: boolean, o_que: string) => {
	console.log(`${ok ? 'ok    ' : 'FALHOU'} ${o_que}`);
	if (!ok) falhas.push(o_que);
};
const dorme = (ms: number) => Bun.sleep(ms);

// --- o que não pode mudar: o sha256 de cada historico.jsonl real, antes e depois
function shasDosHistoricos(): Record<string, string> {
	const pasta = join(REPOSITORIO, 'src', 'videos');
	const shas: Record<string, string> = {};
	for (const slug of readdirSync(pasta)) {
		const arquivo = join(pasta, slug, 'historico.jsonl');
		if (existsSync(arquivo)) shas[slug] = createHash('sha256').update(readFileSync(arquivo)).digest('hex');
	}
	return shas;
}
const antes = shasDosHistoricos();

// --- a raiz de template temporária e o HOME temporário
const TEMPORARIA = mkdtempSync(join(tmpdir(), 'estudio-janela-real-'));
const RAIZ_TEMP = join(TEMPORARIA, 'template');
const HOME_TEMP = join(TEMPORARIA, 'home');
const BIN_TEMP = join(TEMPORARIA, 'bin');

function copiarVideo(de: string, para: string) {
	cpSync(join(REPOSITORIO, 'src', 'videos', de), join(RAIZ_TEMP, 'src', 'videos', para), {recursive: true});
}
function ligarMp4(nome: string) {
	const real = join(REPOSITORIO, 'out', nome);
	if (!existsSync(real)) throw new Error(`falta ${real}: esta prova usa os MP4 que já estão em out/ (nada é renderizado aqui)`);
	mkdirSync(join(RAIZ_TEMP, 'out'), {recursive: true});
	symlinkSync(real, join(RAIZ_TEMP, 'out', nome));
}

mkdirSync(join(RAIZ_TEMP, 'harness', 'pi'), {recursive: true});
writeFileSync(join(RAIZ_TEMP, 'harness', 'pi', 'index.ts'), '');
writeFileSync(join(RAIZ_TEMP, 'remotion.config.ts'), '');
writeFileSync(join(RAIZ_TEMP, 'package.json'), JSON.stringify({scripts: {novo: 'true'}}));
copiarVideo(SEM_ITEM, SEM_ITEM);
copiarVideo(COM_ITEM, COM_ITEM);
copiarVideo(COM_ITEM, IRMAO);
// as capturas do irmão (public/<slug>/), para o menu "@" listar também os arquivos de lá
if (existsSync(join(REPOSITORIO, 'public', COM_ITEM, 'telas'))) cpSync(join(REPOSITORIO, 'public', COM_ITEM, 'telas'), join(RAIZ_TEMP, 'public', IRMAO, 'telas'), {recursive: true});
ligarMp4(`${SEM_ITEM}.mp4`);
ligarMp4(`${COM_ITEM}.mp4`);
mkdirSync(join(HOME_TEMP, '.config', 'video-harness'), {recursive: true});
writeFileSync(join(HOME_TEMP, '.config', 'video-harness', 'estudio.json'), JSON.stringify({pastaDoTemplate: RAIZ_TEMP, movimento: 'reduzido', mostrarBroto: false, primeiroUso: {concluido: true}}));
mkdirSync(BIN_TEMP, {recursive: true});
writeFileSync(join(BIN_TEMP, 'bunx'), '#!/bin/sh\necho "janela-real: bunx desligado" >&2\nexit 1\n');
chmodSync(join(BIN_TEMP, 'bunx'), 0o755);

const historicoTemp = (slug: string) => {
	const arquivo = join(RAIZ_TEMP, 'src', 'videos', slug, 'historico.jsonl');
	return readFileSync(arquivo, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((l) => JSON.parse(l) as {seq: number; tipo: string; item?: string; texto?: string; respondeA?: number; alvo?: {quadro: number; marco: string}; por: {tipo: string}});
};

const app = await launch({
	command: 'bun',
	args: ['src/app/main.tsx'],
	cwd: RAIZ,
	env: {
		HOME: HOME_TEMP,
		PI_CODING_AGENT_DIR: join(TEMPORARIA, 'pi'),
		PATH: `${BIN_TEMP}:${process.env.PATH ?? ''}`,
		GPUIX_BACKGROUND: '1',
		ESTUDIO_AUDIO: '0',
		ESTUDIO_PONTE: 'real',
		ESTUDIO_VIDEO: SEM_ITEM,
		ESTUDIO_MOVIMENTO_REDUZIDO: '1',
	},
} as never);

async function ate<T>(f: () => Promise<T | false | null | undefined>, ms = 8000): Promise<T | null> {
	const fim = performance.now() + ms;
	while (performance.now() < fim) {
		const v = await f().catch(() => null);
		if (v) return v;
		await dorme(100);
	}
	return null;
}
const temId = async (id: string) => (await app.getByTestId(id).count()) > 0;
const textoDe = async (id: string) => (await app.getByTestId(id).textContent().catch(() => '')) ?? '';
/** Espera o player ao vivo terminar de abrir o arquivo (o quadro aparece e o carregando some). */
const playerPronto = () => ate(async () => ((await temId('player-imagem')) && !(await temId('player-carregando')) ? true : null), 30000);

// --- 5 e 6: a ponte real sem janela. O adaptador do pi é falso (nenhuma sessão de verdade); o `bun run novo` e o git são os de verdade.
const arquivoDe = (raiz: string, caminho: string) => readFileSync(join(raiz, caminho), 'utf8');
const git = (raiz: string, ...args: string[]) => spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...args], {cwd: raiz, encoding: 'utf8'});

async function provaDoNovoVideo() {
	// Um template mínimo com o script de verdade: o `novo-video.mjs` e o que ele usa (scripts/lib, brands, moldes), o core por link.
	const raiz = join(TEMPORARIA, 'template-do-novo');
	for (const d of ['src/videos', 'scripts', 'public']) mkdirSync(join(raiz, d), {recursive: true});
	cpSync(join(REPOSITORIO, 'scripts', 'lib'), join(raiz, 'scripts', 'lib'), {recursive: true});
	cpSync(join(REPOSITORIO, 'scripts', 'novo-video.mjs'), join(raiz, 'scripts', 'novo-video.mjs'));
	cpSync(join(REPOSITORIO, 'src', 'brands'), join(raiz, 'src', 'brands'), {recursive: true});
	for (const f of ['_modelo', '_modelo-luz', 'index.ts']) cpSync(join(REPOSITORIO, 'src', 'videos', f), join(raiz, 'src', 'videos', f), {recursive: true});
	symlinkSync(join(REPOSITORIO, 'harness'), join(raiz, 'harness'));
	symlinkSync(join(REPOSITORIO, 'node_modules'), join(raiz, 'node_modules'));
	writeFileSync(join(raiz, 'remotion.config.ts'), '');
	writeFileSync(join(raiz, 'package.json'), JSON.stringify({scripts: {novo: 'bun scripts/novo-video.mjs'}}));
	const config = join(TEMPORARIA, 'config-do-novo');
	const ponte = criarPonteReal({raiz, criarAdaptador: criarAdaptadorFalso(['s1']).criar, pastas: {configuracao: config, pi: join(TEMPORARIA, 'pi-do-novo')}, quadros: false, env: {...process.env, HOME: HOME_TEMP}});
	try {
		const r = await ponte.enviar({tipo: 'video_novo', titulo: 'Alertas por e-mail', slug: 'reel-de-alertas', pedido: 'Novo vídeo: Alertas por e-mail', marca: 'pectrace', estilo: 'luz', vertical: true, narracao: false});
		confere(r.ok && r.slug === 'reel-de-alertas', `video_novo pela ponte real cria o vídeo com o slug escolhido${r.ok ? '' : ` (${r.erro})`}`);
		const tl = JSON.parse(arquivoDe(raiz, 'src/videos/reel-de-alertas/timeline.json')) as {width: number; height: number};
		confere(tl.width === 1080 && tl.height === 1920, `a timeline.json do vídeo criado é vertical: ${tl.width}×${tl.height}`);
		const e = carregar('reel-de-alertas', raiz) as Estado;
		confere(e.briefing.narracao === false && e.briefing.formato === 'vertical' && e.briefing.marca === 'pectrace', `o briefing registra narração: ${e.briefing.narracao}, formato ${e.briefing.formato}, marca ${e.briefing.marca}`);
		const andamento = arquivoDe(raiz, 'src/videos/reel-de-alertas/ANDAMENTO.md');
		confere(e.briefing.padroesAplicados.some((p) => p.startsWith('narração: não')) && !e.briefing.padroesAplicados.some((p) => p.startsWith('narração: sim')) && /estilo: luz/.test(e.briefing.padroesAplicados.join('\n')) && andamento.length > 0, 'os padrões aplicados dizem narração: não e estilo: luz (nada de "narração: sim" velha)');
		confere(/id: 'reel-de-alertas'.*width: 1080, height: 1920/.test(arquivoDe(raiz, 'src/videos/index.ts')), 'a composição foi registrada em src/videos/index.ts com 1080×1920');
		confere(arquivoDe(raiz, 'src/videos/reel-de-alertas/trilha.mjs').includes('estilo "luz"'), 'o molde copiado é o _modelo-luz (a trilha cita o estilo luz)');
		const dupla = await ponte.enviar({tipo: 'video_novo', titulo: 'Outro', slug: 'reel-de-alertas', pedido: 'p'});
		confere(!dupla.ok && /já existe/.test(dupla.erro), 'o mesmo slug de novo é recusado, sem renomear por baixo');
		confere(ler('reel-de-alertas', raiz).length === 2, 'o histórico do vídeo criado tem só video_criado e o pedido (nada foi gravado pelo pedido recusado)');
	} finally {
		await ponte.fechar();
	}
}

async function provaDoDesfazer() {
	const raiz = join(TEMPORARIA, 'repo-do-desfazer');
	const CENA = 'src/videos/x/Cena.tsx';
	mkdirSync(join(raiz, 'src', 'videos', 'x'), {recursive: true});
	writeFileSync(join(raiz, CENA), 'versão commitada\n');
	gravarHistorico(raiz, 'x', ATE_O_TRATAMENTO);
	git(raiz, 'init', '-q');
	git(raiz, 'add', '-A');
	git(raiz, 'commit', '-q', '-m', 'inicio');
	const pastas = {configuracao: join(TEMPORARIA, 'config-do-desfazer'), pi: join(TEMPORARIA, 'pi-do-desfazer')};
	const abrir = (id: string) => {
		const adaptador = criarAdaptadorFalso([id]);
		return {adaptador, ponte: criarPonteReal({raiz, criarAdaptador: adaptador.criar, pastas, quadros: false, intervaloDaVigiaMs: 40, env: {...process.env, HOME: HOME_TEMP}})};
	};
	const um = abrir('s1');
	await um.ponte.enviar({tipo: 'assinar', slug: 'x'});
	await um.ponte.enviar({tipo: 'sessao_nova', slug: 'x'});
	writeFileSync(join(raiz, CENA), 'trabalho do humano, sem commit\n');
	um.adaptador.ultima().aoReceber = () => writeFileSync(join(raiz, CENA), 'versão do agente\n'); // o agente escreve uma cena na fase do tratamento: veto
	await um.ponte.enviar({tipo: 'mensagem', sessao: 's1', texto: 'escreva a cena', quando: 'agora'});
	const veto = await ate(async () => ler('x', raiz).find((ev) => ev.tipo === 'veto' && ev.camada === 'auditoria')?.seq, 8000);
	confere(!!veto, 'o turno do agente numa fase que não permite cenas termina com um veto da auditoria');
	await um.ponte.fechar();
	const pasta = join(pastas.configuracao, 'desfazer');
	confere(existsSync(pasta) && !git(raiz, 'status', '--porcelain').stdout.includes('desfazer'), 'o "antes" foi para o disco, fora do repositório (nada novo no git status)');
	// o Estúdio reinicia: outra ponte, as mesmas pastas
	const dois = abrir('s2');
	try {
		writeFileSync(join(raiz, CENA), 'e o humano mexeu depois\n');
		const recusa = await dois.ponte.enviar({tipo: 'desfazer_veto', slug: 'x', veto: veto!});
		confere(!recusa.ok && /mudou depois do turno/.test(recusa.erro) && arquivoDe(raiz, CENA) === 'e o humano mexeu depois\n', 'depois do reinício, desfazer recusa o arquivo que mudou de novo e não o toca');
		writeFileSync(join(raiz, CENA), 'versão do agente\n');
		const desfez = await dois.ponte.enviar({tipo: 'desfazer_veto', slug: 'x', veto: veto!});
		confere(desfez.ok && arquivoDe(raiz, CENA) === 'trabalho do humano, sem commit\n', `depois do reinício, desfazer devolve o que o humano tinha antes do turno${desfez.ok ? '' : ` (${desfez.erro})`}`);
		confere(ler('x', raiz).at(-1)?.tipo === 'decisao', 'e o histórico registra a decisão de desfazer');
		const outra = await dois.ponte.enviar({tipo: 'desfazer_veto', slug: 'x', veto: veto!});
		confere(!outra.ok && /Não há o que desfazer/.test(outra.erro), 'desfazer o mesmo veto de novo não acha mais o que desfazer');
	} finally {
		await dois.ponte.fechar();
	}
}

try {
	await app.getByTestId('tela-do-video').waitFor({timeoutMs: 30000});
	console.log(`janela aberta com a ponte real; raiz temporária ${RAIZ_TEMP}`);

	// --- 1. o render do portão aparece, em vez de "Sem render"
	const aparece = await ate(async () => ((await textoDe('player-do-video')).includes('Prova aprovada') ? true : null), 20000);
	const painel = await textoDe('player-do-video');
	console.log(`      player de ${SEM_ITEM}: ${JSON.stringify(painel.slice(0, 120))}`);
	confere(!!aparece && !painel.includes('Sem render'), `${SEM_ITEM} mostra o render da prova aprovada no player, não "Sem render"`);
	confere(await playerPronto().then(Boolean), 'o MP4 abre e o quadro aparece (ffmpeg lê out/patrimonio-checkwork.mp4)');
	const leitura = await textoDe('player-leitura');
	console.log(`      leitura do player: ${JSON.stringify(leitura)}`);
	confere(/01:48/.test(leitura), 'o tempo total do player é o da timeline.json (3261 quadros a 30 fps, 01:48)');
	await app.getByTestId('player-comentar').click();
	await dorme(300);
	confere(!(await temId('player-dica-comentar')), 'o render do portão (sem item do feed) abre só para ver: o botão Comentar não liga o modo comentar');

	// --- 2. comentar grava no vídeo que a tela mandou, não no irmão que tem o mesmo item
	await app.getByTestId(`lateral-video-${IRMAO}`).click();
	await ate(async () => ((await textoDe('player-do-video')).includes('render 152') ? true : null), 20000);
	confere(await playerPronto().then(Boolean), `o player de ${IRMAO} abre o MP4`);
	const antesDoIrmao = historicoTemp(IRMAO).length;
	const antesDoOriginal = historicoTemp(COM_ITEM).length;
	await app.getByTestId('player-comentar').click();
	await dorme(300);
	confere(await temId('player-dica-comentar'), `o render do item do feed liga o modo comentar`);
	const imagem = await app.getByTestId('player-imagem').bounds();
	await app.mouse.click({x: imagem.x + imagem.width * 0.3, y: imagem.y + imagem.height * 0.4});
	await ate(async () => ((await temId('thread-resposta')) ? true : null), 5000);
	await app.getByTestId('thread-resposta').click();
	await app.getByTestId('thread-resposta').fill('O logo entra tarde');
	await app.getByTestId('thread-resposta').press('enter');
	const gravou = await ate(async () => (historicoTemp(IRMAO).length > antesDoIrmao ? true : null), 8000);
	const novo = historicoTemp(IRMAO).at(-1);
	console.log(`      último evento de ${IRMAO}: ${JSON.stringify(novo)}`);
	confere(!!gravou && novo?.tipo === 'comentario' && novo.item === 'render-152' && novo.texto === 'O logo entra tarde' && novo.por.tipo === 'humano', `o comentário foi gravado no historico.jsonl de ${IRMAO}`);
	confere(historicoTemp(COM_ITEM).length === antesDoOriginal, `o vídeo irmão ${COM_ITEM}, com o mesmo item, não ganhou nenhum evento`);
	confere(!!novo?.alvo?.marco && novo.alvo.marco !== '', `o alvo leva o marco da timeline ("${novo?.alvo?.marco ?? ''}") e o quadro ${novo?.alvo?.quadro}`);

	// --- 3. responder ao ponto: respondeA, e a conversa mostra as duas mensagens
	const raiz = novo!.seq;
	await ate(async () => ((await temId(`ponto-comentario-c${raiz}`)) ? true : null), 8000);
	await app.getByTestId(`ponto-comentario-c${raiz}`).click();
	await ate(async () => ((await temId('thread-resposta')) ? true : null), 5000);
	await app.getByTestId('thread-resposta').click();
	await app.getByTestId('thread-resposta').fill('E o contraste dele também');
	await app.getByTestId('thread-resposta').press('enter');
	const respondeu = await ate(async () => (historicoTemp(IRMAO).length > antesDoIrmao + 1 ? true : null), 8000);
	const resposta = historicoTemp(IRMAO).at(-1);
	console.log(`      último evento de ${IRMAO}: ${JSON.stringify(resposta)}`);
	confere(!!respondeu && resposta?.tipo === 'comentario' && resposta.respondeA === raiz && resposta.texto === 'E o contraste dele também', `a resposta foi gravada com respondeA = ${raiz}`);
	confere(historicoTemp(COM_ITEM).length === antesDoOriginal, `${COM_ITEM} continua sem evento novo`);
	confere(!(await temId(`ponto-comentario-c${resposta?.seq}`)), 'a resposta não vira um ponto novo na linha do tempo');
	const conversa = await textoDe('thread-do-comentario');
	confere(conversa.includes('O logo entra tarde') && conversa.includes('E o contraste dele também'), 'a conversa do ponto mostra o comentário e a resposta, juntos');

	// --- 4. o menu "@" lista os arquivos de verdade do vídeo aberto (a cópia de ${COM_ITEM}): os de src/videos/<slug>/ e as capturas de public/<slug>/
	const tratamentoReal = `src/videos/${IRMAO}/tratamento.md`;
	const capturaReal = `public/${IRMAO}/telas/lista.jpg`;
	await app.getByTestId('composer-texto').click();
	await app.getByTestId('composer-texto').fill('Olha o @');
	const menuDeArquivos = await ate(async () => ((await temId('composer-menu-arquivos')) ? true : null), 8000);
	confere(!!menuDeArquivos, '"@" no composer abre o menu com os arquivos do vídeo, da ponte real');
	confere(await temId(`composer-item-${tratamentoReal}`), `o menu lista ${tratamentoReal} (arquivo real da cópia do vídeo)`);
	await app.getByTestId('composer-texto').fill('Olha o @lista');
	await ate(async () => ((await temId(`composer-item-${capturaReal}`)) ? true : null), 4000);
	confere(await temId(`composer-item-${capturaReal}`), `digitar "@lista" filtra e mostra a captura ${capturaReal}`);
	confere(!(await temId(`composer-item-${tratamentoReal}`)), 'e o filtro esconde o que não combina');
	await app.getByTestId(`composer-item-${capturaReal}`).click();
	await dorme(400);
	confere(!(await temId('composer-menu-arquivos')), 'escolher o arquivo fecha o menu (o caminho entra no texto)');
} catch (e) {
	confere(false, `a janela falhou: ${e instanceof Error ? e.message : String(e)}`);
} finally {
	await app.close?.();
	// --- 5 e 6, sem janela
	for (const prova of [provaDoNovoVideo, provaDoDesfazer]) {
		await prova().catch((e) => confere(false, `${prova.name} falhou: ${e instanceof Error ? e.message : String(e)}`));
	}
	// --- nada do repositório mudou
	const depois = shasDosHistoricos();
	const mudaram = Object.keys({...antes, ...depois}).filter((s) => antes[s] !== depois[s]);
	console.log(Object.entries(depois).map(([s, h]) => `      sha256 ${h}  src/videos/${s}/historico.jsonl`).join('\n'));
	confere(mudaram.length === 0, `nenhum historico.jsonl de src/videos/ mudou (${Object.keys(depois).length} conferidos${mudaram.length ? `; mudaram: ${mudaram.join(', ')}` : ''})`);
	rmSync(TEMPORARIA, {recursive: true, force: true});
}

console.log(falhas.length ? `\n${falhas.length} falha(s)` : '\ntudo certo');
process.exit(falhas.length ? 1 : 0);
