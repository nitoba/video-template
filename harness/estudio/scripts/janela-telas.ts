// `bun run janela-telas`: abre o app do Estúdio numa janela de verdade (ponte de roteiro), faz o fluxo do desenho com
// cliques e teclas e confere o que aparece: trocar de vídeo, mensagem e turno roteirizado, parada e aprovação, Ctrl K,
// detalhe de um item e voltar, e as animações do Broto e do Indicador. `ESTUDIO_JANELA=1280x800` testa o tamanho mínimo.
// A janela rouba o foco por uns segundos (no Linux o GPUIX ignora `focus: false`).
import {launch} from '@gpuix/react/automation';
import {fileURLToPath} from 'node:url';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
/** A raiz do repositório (um template de verdade: remotion.config.ts, src/videos/, o script novo e harness/pi/index.ts). */
const RAIZ_DO_TEMPLATE = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
const [LARGURA, ALTURA] = (process.env.ESTUDIO_JANELA ?? '1440x900').split('x').map(Number) as [number, number];
const falhas: string[] = [];
const confere = (ok: boolean, o_que: string) => {
	console.log(`${ok ? 'ok    ' : 'FALHOU'} ${o_que}`);
	if (!ok) falhas.push(o_que);
};
const dorme = (ms: number) => Bun.sleep(ms);

const MEDIDAS = `/tmp/estudio-medidas-${process.pid}.json`;
const t0 = performance.now();
const app = await launch({command: 'bun', args: ['src/app/main.tsx'], cwd: RAIZ, env: {GPUIX_BACKGROUND: '1', ESTUDIO_AUDIO: '0', ESTUDIO_JANELA: `${LARGURA}x${ALTURA}`, ESTUDIO_MOVIMENTO_REDUZIDO: '0', ESTUDIO_MEDIDAS: MEDIDAS}} as never);

/** Espera até `f` dar um valor, olhando a cada 100 ms. */
async function ate<T>(f: () => Promise<T | false | null | undefined>, ms = 8000): Promise<T | null> {
	const fim = performance.now() + ms;
	while (performance.now() < fim) {
		const v = await f().catch(() => null);
		if (v) return v;
		await dorme(100);
	}
	return null;
}
/** Os limites de um elemento pintado; espera ele aparecer e diz qual faltou. */
async function limites(id: string) {
	const b = await ate(async () => app.getByTestId(id).bounds().catch(() => null), 6000);
	if (!b) throw new Error(`o elemento "${id}" não foi pintado`);
	return b;
}
const tem = async (texto: string) => (await app.getByText(texto).count()) > 0;
const temId = async (id: string) => (await app.getByTestId(id).count()) > 0;
const esperaTexto = (texto: string, ms?: number) => ate(async () => (await tem(texto)) || null, ms);

const POSES = ['ocioso', 'pensando', 'trabalhando', 'espera', 'comemorando', 'falhou', 'dormindo'] as const;
/** Quais poses do Broto estão na tela agora (o `testId` de cada `<img>` é `broto-<pose>`). */
async function posesNaTela(): Promise<string[]> {
	const vistas: string[] = [];
	for (const p of POSES) if (await temId(`broto-${p}`)) vistas.push(p);
	return vistas;
}
/** Quadros pintados por segundo pela janela, medidos pelo contador do GPUIX (o app grava em `ESTUDIO_MEDIDAS`). */
async function quadrosPorSegundo(arquivo: string, ms = 2000): Promise<number> {
	const ler = async () => JSON.parse(await Bun.file(arquivo).text()) as {t: number; frames: number};
	const a = await ler();
	await dorme(ms);
	const b = await ler();
	return ((b.frames - a.frames) / (b.t - a.t)) * 1000;
}

try {
	await app.getByTestId('tela-do-video').waitFor({timeoutMs: 30000});
	console.log(`janela aberta em ${Math.round(performance.now() - t0)} ms (${LARGURA}x${ALTURA})`);
	await esperaTexto('Aprovar a prova?', 15000);
	await dorme(800);

	// --- layout: nada cortado, sem rolagem horizontal
	const estudio = await limites('estudio');
	const painel = await limites('painel-do-video');
	const chat = await limites('chat');
	const lateral = await limites('lateral-recolher');
	confere(Math.round(estudio.width) === LARGURA && Math.round(estudio.height) >= ALTURA - 40, `a raiz ocupa a janela (${Math.round(estudio.width)}x${Math.round(estudio.height)})`);
	confere(Math.round(painel.x + painel.width) <= LARGURA + 1, `o painel do vídeo termina dentro da janela (borda direita em ${Math.round(painel.x + painel.width)} de ${LARGURA})`);
	confere(chat.width >= 560, `o chat tem a largura mínima do desenho: ${Math.round(chat.width)} px (>= 560)`);
	confere(Math.round(painel.x + painel.width) <= LARGURA + 1, `lateral + chat + painel cabem lado a lado (${Math.round(painel.x + painel.width)} de ${LARGURA})`);
	const cabecalho = await limites('cabecalho-do-video');
	const composer = await limites('composer');
	confere(composer.y + composer.height <= ALTURA + 1 && cabecalho.y >= 0, `o composer termina dentro da janela (borda de baixo em ${Math.round(composer.y + composer.height)} de ${ALTURA})`);
	const trilha = await limites('cabecalho-fase-completo');
	confere(trilha.x + trilha.width <= LARGURA && trilha.width > 60, `a trilha das 8 fases cabe no cabeçalho (última fase termina em ${Math.round(trilha.x + trilha.width)}, ${Math.round(trilha.width)} px de largura)`);

	// --- estado da tela do vídeo (1.1)
	confere(await tem('Aprovar a prova?'), 'a parada da prova aparece no chat');
	confere(await tem('Parada • prova • espera você'), 'o cartão de parada diz "espera você"');
	confere(await tem('pi espera você'), 'o cabeçalho mostra o pi esperando você');
	confere(await temId('feed-item-prova-31'), 'o feed lista a prova (render 31)');

	// --- Broto: poses de acordo com o estado do pi, e a janela pintando em movimento
	const posesEspera = await posesNaTela();
	confere(posesEspera.includes('espera') && posesEspera.includes('ocioso'), `parada esperando: o Broto de mão levantada (cabeçalho e cartão) e o ocioso nas mensagens (poses na tela: ${posesEspera.join(', ')})`);
	const fpsAnimando = await quadrosPorSegundo(MEDIDAS);
	confere(fpsAnimando >= 20, `com o Broto animando a janela pinta ${fpsAnimando.toFixed(1)} quadros/s (>= 20; o Broto troca de quadro a 30/s)`);

	// --- Ctrl K abre a paleta
	await app.getByTestId('lateral-novo-video').press('ctrl-k');
	const abriu = await ate(async () => (await temId('paleta')) || null, 3000);
	confere(!!abriu, 'Ctrl K abre a paleta');
	if (abriu) {
		await app.getByTestId('paleta-busca').fill('alertas');
		await dorme(300);
		confere(await temId('paleta-item-video:alertas-por-email'), 'a paleta filtra por "alertas" e acha o vídeo');
		await app.getByTestId('paleta-item-video:alertas-por-email').click();
		await dorme(600);
		confere(!(await temId('paleta')) && (await esperaTexto('Alertas por e-mail', 4000)) !== null, 'clicar no vídeo da paleta fecha a paleta e abre o vídeo');
	}

	// --- trocar de vídeo na lateral e mandar uma mensagem (turno roteirizado, sem parada pendente)
	await app.getByTestId('lateral-video-reserva-de-horario').click();
	await esperaTexto('Escreva para o pi', 6000);
	await dorme(500);
	confere(await tem('Reserva de horário'), 'trocar de vídeo na lateral abre a Reserva de horário');
	confere(await tem('O pi não tem conversa aberta'), 'um vídeo sem conversa mostra o estado "sem conversa"');
	const caixa = app.getByTestId('composer-texto');
	await caixa.click();
	await caixa.fill('Anota que a abertura é o zip chegando');
	confere((await posesNaTela()).includes('dormindo'), 'sem conversa aberta o Broto dorme (estado vazio e cabeçalho)');
	await caixa.press('enter');
	const vistasNoTurno = new Set<string>();
	const fimDoTurno = performance.now() + 12000;
	while (performance.now() < fimDoTurno && !(await tem('Li o andamento'))) {
		for (const p of await posesNaTela()) vistasNoTurno.add(p);
		await dorme(80);
	}
	for (const p of await posesNaTela()) vistasNoTurno.add(p);
	confere(vistasNoTurno.has('pensando') || vistasNoTurno.has('trabalhando'), `durante o turno o Broto muda de pose conforme o estado do pi (poses vistas: ${[...vistasNoTurno].join(', ')})`);
	const resposta = await esperaTexto('Li o andamento', 12000);
	confere(await tem('Anota que a abertura é o zip chegando'), 'a sua mensagem aparece no chat');
	confere(!!resposta, 'o turno roteirizado responde com texto (streaming até "Li o andamento")');
	confere(await tem('2 ferramentas') || (await tem('video_estado')) || (await tem('read')), 'as chamadas de ferramenta do turno aparecem (video_estado, read)');

	// --- a meta definida pela interface: o botão Meta abre o menu das condições, escolher uma acende o chip e Cancelar meta o apaga
	await ate(async () => (!(await temId('composer-parar')) ? true : null), 15000); // o turno roteirizado acaba antes
	confere(!(await temId('chip-de-meta')), 'sem meta definida não há chip (o vídeo da reserva, depois do turno, sem parada esperando)');
	await app.getByTestId('composer-meta').click();
	const menuDaMeta = await ate(async () => (await temId('menu-proximo_portao')) || null, 3000);
	confere(!!menuDaMeta && (await temId('menu-conferencia_limpa')) && (await tem('Até o próximo portão')) && (await tem('Até a conferência ficar limpa')), 'o botão Meta abre o menu com as condições do core (próximo portão e conferência limpa)');
	confere(await tem('Não há comentário aberto.'), 'a opção dos comentários, sem comentário aberto, aparece desabilitada com o motivo');
	if (menuDaMeta) {
		await app.getByTestId('menu-proximo_portao').click();
		const chipDefinido = await ate(async () => (await temId('chip-de-meta')) || null, 4000);
		confere(!!chipDefinido && (await tem('Meta: até o próximo portão')), 'escolher "Até o próximo portão" acende o chip "Meta: até o próximo portão" acima do composer');
		confere(!(await temId('composer-parar')), 'definir a meta não vira mensagem nem prende a sessão do pi (o composer segue com "enviar")');
		if (chipDefinido) {
			await app.getByTestId('meta-cancelar').click();
			confere(!!(await ate(async () => (!(await temId('chip-de-meta')) ? true : null), 3000)), 'Cancelar meta tira o chip da meta definida pela interface');
		}
	}

	// --- um comando que não vale agora explica por quê, em vez de não fazer nada
	await caixa.click();
	await caixa.fill('/aprovar');
	await dorme(300);
	await caixa.press('enter');
	const recusa = await ate(async () => (await temId('composer-aviso')) || null, 3000);
	confere(!!recusa && (await tem('Não há parada esperando você.')), '"/aprovar" sem parada esperando mostra "Não há parada esperando você." embaixo do texto');
	confere(!(await temId('composer-parar')), 'o comando recusado não vira mensagem para o pi');
	await caixa.fill('');
	confere(!!(await ate(async () => (!(await temId('composer-aviso')) ? true : null), 3000)), 'o aviso some quando o texto muda');

	// --- a parada: aprovar encolhe e o pi segue
	await app.getByTestId('lateral-video-validacao-atendimentos-2').click();
	await esperaTexto('Aprovar a prova?', 8000);
	await dorme(1200);
	await app.getByTestId('lateral-novo-video').press('ctrl-r');
	confere(!!(await ate(async () => (await temId('sessao-de-papel')) || null, 4000)), 'Ctrl R, na fase prova, pede a revisão: a sessão do revisor aparece acima do composer');
	confere(!(await tem('/revisar')) && !(await temId('composer-parar')), 'o pedido de revisão não vira mensagem na conversa e a sessão do pi não fica ocupada (o composer continua com "enviar")');
	confere(!!(await ate(async () => (!(await temId('sessao-de-papel')) ? true : null), 12000)), 'a sessão do revisor termina sozinha e sai de cima do composer');

	// --- "/" no composer: o menu vem do registro de comandos e escolher /revisar abre a sessão do revisor, não manda texto ao pi
	const campo = app.getByTestId('composer-texto');
	await campo.click();
	await campo.fill('/');
	const menuAbriu = await ate(async () => (await temId('composer-menu-comandos')) || null, 3000);
	confere(!!menuAbriu, 'digitar "/" abre o menu de comandos');
	confere((await temId('composer-item-aprovar')) && (await temId('composer-item-revisar')) && (await temId('composer-item-estado')), 'o menu "/" lista /aprovar, /revisar e /estado (a parada da prova espera você)');
	if (menuAbriu) {
		await app.getByTestId('composer-item-revisar').click();
		await dorme(300);
		await campo.press('enter');
		const abriuPapel = await ate(async () => (await temId('sessao-de-papel')) || null, 4000);
		confere(!!abriuPapel, 'escolher /revisar no menu e enviar abre a sessão do revisor');
		confere(!(await tem('/revisar')), 'o "/revisar" do menu não entra na conversa como mensagem do pi');
		confere((await temId('composer-enviar')) && !(await temId('composer-parar')), 'com o revisor trabalhando a sessão do pi não está presa: o composer segue com "enviar", sem "parar"');
		confere(!!(await ate(async () => (!(await temId('sessao-de-papel')) ? true : null), 12000)) && !(await temId('composer-parar')), 'o revisor termina e a sessão do pi continua livre');
	}
	await app.getByTestId('parada-pedir-mudanca').click();
	await dorme(400);
	confere(await temId('parada-mudanca'), 'Pedir mudança abre o campo "O que mudar"');
	await app.getByTestId('parada-mudanca').fill('Troca a abertura do plano 4: abre no zip chegando');
	await app.getByText('Enviar pedido de mudança').click();
	const nova = await ate(async () => (await tem('Prova nova pronta')) || null, 20000);
	confere(!!nova, 'o pi refaz a prova depois do pedido de mudança e pede a aprovação de novo');
	await esperaTexto('Aprovar prova', 4000);
	await dorme(500);
	await app.getByTestId('parada-aprovar').click();
	const decidida = await ate(async () => (await tem('Prova aprovada por você')) || null, 5000);
	confere(!!decidida, 'aprovar encolhe a parada para "Prova aprovada por você"');
	const segue = await ate(async () => (await tem('Gerar a narração?')) || null, 12000);
	confere(!!segue, 'o pi segue sozinho para a narração e pede a aprovação do custo');

	// --- detalhe de um item do feed e voltar
	let item = 'feed-item-conferencia-31';
	for (let n = 32; n < 90; n++) if (await temId(`feed-item-conferencia-${n}`)) item = `feed-item-conferencia-${n}`;
	await app.getByTestId(item).click();
	const detalhe = await ate(async () => (await temId('detalhe-do-item')) || null, 3000);
	confere(!!detalhe, 'abrir um item do feed mostra o detalhe no painel');
	if (detalhe) {
		confere(await temId('player-do-video'), 'o player continua em cima do detalhe');
		await app.getByTestId('detalhe-voltar').click();
		await dorme(500);
		confere(!(await temId('detalhe-do-item')) && (await temId('feed-lista')), 'voltar mostra o feed de novo');
	}

	// --- aba Produto: o painel abre largo (560) e, sem servidor de produto, mostra o estado de "nunca aberto"
	const larguraVideo = (await limites('painel-do-video')).width;
	await app.getByTestId('aba-produto').click();
	await dorme(500);
	const larguraProduto = (await limites('painel-do-video')).width;
	confere(Math.round(larguraVideo) === 420 && Math.round(larguraProduto) === 560, `a aba Produto alarga o painel de ${Math.round(larguraVideo)} para ${Math.round(larguraProduto)} px`);
	confere((await tem('Abra o sistema do produto')) || (await tem('Abrir')), 'o painel do produto, sem navegador aberto, mostra o estado "nunca aberto" com o botão Abrir');
	await app.getByTestId('aba-video').click();
	await dorme(400);

	// --- arrastar a alça redimensiona o painel, dentro dos limites da janela (360 a min(720, janela - lateral - 560))
	const maximoDoPainel = Math.min(720, LARGURA - 248 - 560);
	const alcaPainel = await limites('painel-alca');
	const yAlca = alcaPainel.y + alcaPainel.height / 2;
	const antesDoArrasto = (await limites('painel-do-video')).width;
	await app.mouse.drag({x: alcaPainel.x + 2, y: yAlca}, {x: alcaPainel.x - 98, y: yAlca});
	await dorme(500);
	const depoisDoArrasto = (await limites('painel-do-video')).width;
	confere(Math.abs(depoisDoArrasto - Math.min(antesDoArrasto + 100, maximoDoPainel)) <= 4, `arrastar a alça 100 px para a esquerda alarga o painel (até o limite de ${maximoDoPainel} px) de ${Math.round(antesDoArrasto)} para ${Math.round(depoisDoArrasto)} px`);
	const alca2 = await limites('painel-alca');
	await app.mouse.drag({x: alca2.x + 2, y: yAlca}, {x: 20, y: yAlca});
	await dorme(500);
	const largoDemais = (await limites('painel-do-video')).width;
	confere(Math.round(largoDemais) === maximoDoPainel, `arrastar até a borda esquerda para no máximo (${Math.round(largoDemais)} px, o limite em ${LARGURA} px é ${maximoDoPainel})`);
	const alca3 = await limites('painel-alca');
	await app.mouse.drag({x: alca3.x + 2, y: yAlca}, {x: LARGURA - 10, y: yAlca});
	await dorme(500);
	const estreitoDemais = (await limites('painel-do-video')).width;
	confere(Math.round(estreitoDemais) === 360, `arrastar até a borda direita para no mínimo (${Math.round(estreitoDemais)} px)`);
	const chatEstreito = (await limites('chat')).width;
	confere(chatEstreito >= 560 || LARGURA < 1440, `o chat continua com a largura do desenho depois de arrastar (${Math.round(chatEstreito)} px)`);
	const alca4 = await limites('painel-alca');
	await app.mouse.drag({x: alca4.x + 2, y: yAlca}, {x: alca4.x - 60, y: yAlca});
	await dorme(400);
	const painelFinal = (await limites('painel-do-video')).width;

	// --- atalhos de teclado (Ctrl + tecla; o GPUIX não entrega Shift)
	const alvoDasTeclas = () => app.getByTestId('lateral-novo-video');
	await alvoDasTeclas().press('ctrl-b');
	confere(!!(await ate(async () => (await temId('lateral-abrir')) || null, 3000)), 'Ctrl B recolhe a lateral');
	await app.getByTestId('lateral-abrir').press('ctrl-b');
	confere(!!(await ate(async () => (await temId('lateral-recolher')) || null, 3000)), 'Ctrl B abre a lateral de novo');
	await app.getByTestId('lateral-novo-video').press('ctrl-2');
	await dorme(500);
	confere(Math.round((await limites('painel-do-video')).width) === 560, 'Ctrl 2 abre a aba Produto (painel largo, 560 px)');
	await app.getByTestId('aba-video').press('ctrl-1');
	await dorme(500);
	confere(Math.round((await limites('painel-do-video')).width) === Math.round(painelFinal), `Ctrl 1 volta à aba Vídeo, com a largura que você arrastou (${Math.round(painelFinal)} px)`);
	await app.getByTestId('lateral-novo-video').press('ctrl-\\');
	await dorme(400);
	confere(await temId('painel-recolhido'), 'Ctrl \\ recolhe o painel do vídeo');
	await app.getByTestId('lateral-novo-video').press('ctrl-\\');
	await dorme(400);
	confere(!(await temId('painel-recolhido')), 'Ctrl \\ abre o painel de novo');
	await app.getByTestId('lateral-novo-video').press('ctrl-,');
	confere(!!(await ate(async () => (await temId('configuracoes')) || null, 3000)), 'Ctrl , abre as Configurações');
	await app.getByTestId('config-fechar').click();
	await dorme(400);
	await app.getByTestId('lateral-video-validacao-atendimentos-2').click();
	await esperaTexto('Aprovar prova', 8000);
	await dorme(600);
	await app.getByTestId('lateral-novo-video').press('ctrl-m');
	confere(!!(await ate(async () => (await tem('Sonnet 5.5')) || null, 3000)), 'Ctrl M passa para o próximo modelo da sessão (Sonnet 5.5)');
	const revisarAntes = await app.getByText('/revisar').count();
	await app.getByTestId('lateral-novo-video').press('ctrl-r');
	await dorme(800);
	confere((await app.getByText('/revisar').count()) === revisarAntes, 'Ctrl R fora das fases prova e completo não faz nada (o vídeo já está na narração)');
	item = 'feed-item-conferencia-31';
	for (let n = 32; n < 90; n++) if (await temId(`feed-item-conferencia-${n}`)) item = `feed-item-conferencia-${n}`;
	await app.getByTestId(item).click();
	confere(!!(await ate(async () => (await temId('detalhe-do-item')) || null, 3000)), 'abrir um item mostra o detalhe');
	await app.getByTestId('detalhe-voltar').press('escape');
	await dorme(500);
	confere(!(await temId('detalhe-do-item')), 'Esc fecha o detalhe do item');

	// --- novo vídeo com marca: o select lista as marcas de src/brands e a escolhida chega ao vídeo criado
	await app.getByTestId('lateral-novo-video').press('ctrl-n');
	confere(!!(await ate(async () => (await temId('novo-titulo')) || null, 3000)), 'Ctrl N abre o diálogo de novo vídeo');
	await app.getByTestId('novo-titulo').fill('Cartão da marca pectrace');
	await app.getByTestId('novo-marca').click();
	await dorme(400);
	confere((await tem('pectrace')) && (await tem('agrotrace')), 'o select de marca lista as marcas de src/brands (agrotrace e pectrace)');
	await app.getByText('pectrace').click();
	await dorme(300);
	await app.getByTestId('novo-criar').click();
	await esperaTexto('Cartão da marca pectrace', 8000);
	await dorme(800);
	confere(await tem('Cartão da marca pectrace'), 'Criar abre o vídeo novo');
	confere(await tem('pectrace'), 'o cabeçalho do vídeo novo mostra a marca escolhida (pectrace)');
	confere(await tem('Novo vídeo: Cartão da marca pectrace'), 'o pedido aparece na conversa como a sua mensagem (eco da ponte)');

	// --- novo vídeo vertical, em luz e sem voz: as escolhas do diálogo chegam à ponte tipadas (o roteiro as grava no briefing, como o `bun run novo`)
	await app.getByTestId('lateral-novo-video').press('ctrl-n');
	await ate(async () => (await temId('novo-titulo')) || null, 3000);
	confere((await temId('novo-estilo')) && (await temId('novo-formato')) && (await temId('novo-narracao')), 'o diálogo de novo vídeo oferece estilo, formato e narração');
	await app.getByTestId('novo-titulo').fill('Reel vertical sem voz');
	await app.getByText('Vertical').click();
	await app.getByText('Luz').click();
	await app.getByTestId('novo-narracao').click();
	await dorme(300);
	confere(await tem('Luz: componentes soltos e a luz da marca.'), 'escolher Luz mostra a descrição do estilo');
	await app.getByTestId('novo-criar').click();
	await esperaTexto('Reel vertical sem voz', 8000);
	await dorme(800);
	confere(await tem('Novo vídeo: Reel vertical sem voz (marca agrotrace, estilo luz, vertical, sem narração)'), 'o diálogo reabriu no padrão (marca agrotrace, não a pectrace da vez anterior) e o pedido repete estilo luz, vertical e sem narração');
	confere(await tem('sem voz'), 'o briefing nasceu sem narração: a fase 6 do vídeo novo diz "sem voz"');

	// --- Indicador: o vídeo em que o pi trabalha tem o arco girando na lateral
	await app.getByTestId('lateral-video-exportacao-em-lote').click();
	// --- a meta do pi: o chip diz até quando o pi segue sozinho, e Cancelar meta o tira (a meta acaba no histórico)
	const chip = await ate(async () => (await temId('chip-de-meta')) || null, 4000);
	confere(!!chip && (await tem('Meta: até o próximo portão')), 'o vídeo em que o pi segue sozinho mostra o chip "Meta: até o próximo portão" acima do composer');
	if (chip) {
		await app.getByTestId('meta-cancelar').click();
		confere(!!(await ate(async () => (!(await temId('chip-de-meta')) ? true : null), 3000)), 'Cancelar meta tira o chip');
	}
	const indicador = await ate(async () => (await temId('indicador')) || null, 6000);
	confere(!!indicador, 'um vídeo em que o pi trabalha mostra o Indicador (arco) na lateral e no status');
	const posesTrabalho = await posesNaTela();
	confere(posesTrabalho.includes('trabalhando') || posesTrabalho.includes('pensando'), `o cabeçalho mostra o Broto trabalhando ou pensando (poses: ${posesTrabalho.join(', ')})`);

	// --- as Configurações valem de verdade, ao vivo (nada reinicia). O vídeo aberto é o da exportação, com o Broto no cabeçalho.
	const abrirConfig = async (secao: string) => {
		await app.getByTestId('lateral-novo-video').press('ctrl-,');
		await ate(async () => (await temId('configuracoes')) || null, 3000);
		await app.getByTestId(`config-secao-${secao}`).click();
		await dorme(300);
	};
	const fecharConfig = async () => {
		await app.getByTestId('config-fechar').click();
		await dorme(400);
	};

	// --- trocar a pasta com o pi trabalhando pede uma segunda confirmação antes de interromper o turno
	await abrirConfig('pasta');
	await app.getByTestId('config-pasta').fill(RAIZ_DO_TEMPLATE);
	await ate(async () => (await tem('É um template. Falta só usar esta pasta.')) || null, 4000);
	await app.getByTestId('config-pasta-usar').click();
	const aviso = await ate(async () => (await temId('config-pasta-aviso')) || null, 3000);
	confere(!!aviso && (await tem('Exportação em lote')) && (await tem('Interromper e trocar')), 'com o pi trabalhando, "Usar esta pasta" avisa que vai interromper o turno e pede outra confirmação');
	await app.getByTestId('config-pasta-voltar').click();
	await dorme(300);
	confere(!(await temId('config-pasta-aviso')) && (await tem('a do repositório do Estúdio')), 'Voltar desiste: a raiz em uso continua a mesma');
	await fecharConfig();

	// movimento: Reduzido para o Broto e o Indicador na hora, e Normal os devolve
	await dorme(500);
	const fpsAntes = await quadrosPorSegundo(MEDIDAS);
	await abrirConfig('aparencia');
	await app.getByTestId('config-movimento-reduzido').click();
	await fecharConfig();
	await dorme(2500);
	const fpsReduzido = await quadrosPorSegundo(MEDIDAS);
	confere(fpsAntes >= 20 && fpsReduzido < 5, `Movimento Reduzido para as animações sem reiniciar (${fpsAntes.toFixed(1)} → ${fpsReduzido.toFixed(1)} quadros/s)`);
	await abrirConfig('aparencia');
	await app.getByTestId('config-movimento-normal').click();
	await fecharConfig();
	await dorme(800);
	const fpsNormal = await quadrosPorSegundo(MEDIDAS);
	confere(fpsNormal >= 20, `Movimento Normal devolve as animações (${fpsNormal.toFixed(1)} quadros/s)`);

	// Broto: desligado, volta o π no círculo verde em todo lugar; ligado, o Broto volta
	confere((await posesNaTela()).length > 0 && !(await temId('pi-no-circulo')), 'com o Broto ligado há poses na tela e nenhum π no círculo');
	await abrirConfig('aparencia');
	await app.getByTestId('config-broto').click();
	await fecharConfig();
	await dorme(500);
	confere((await posesNaTela()).length === 0 && (await temId('pi-no-circulo')), 'Mostrar o Broto desligado: nenhuma pose na tela e o π no círculo verde no lugar');
	await abrirConfig('aparencia');
	await app.getByTestId('config-broto').click();
	await fecharConfig();
	await dorme(500);
	confere((await posesNaTela()).length > 0 && !(await temId('pi-no-circulo')), 'Mostrar o Broto ligado de novo devolve as poses');

	// modelo padrão: a sessão nova (um vídeo novo) nasce com o modelo escolhido nas Configurações
	await abrirConfig('modelos');
	await app.getByTestId('config-modelo').click();
	await dorme(300);
	await app.getByText('Claude Sonnet 5.5').click();
	confere(!!(await ate(async () => (await temId('config-salvo')) || null, 3000)), 'trocar o modelo padrão mostra "Salvo"');
	await fecharConfig();
	await app.getByTestId('lateral-novo-video').press('ctrl-n');
	await ate(async () => (await temId('novo-titulo')) || null, 3000);
	await app.getByTestId('novo-titulo').fill('Teste do modelo padrão');
	await app.getByTestId('novo-criar').click();
	await esperaTexto('Teste do modelo padrão', 8000);
	await dorme(800);
	confere(await tem('Sonnet 5.5'), 'o vídeo novo nasce com a sessão no modelo padrão das Configurações (Sonnet 5.5 no composer)');
	confere(await tem('Novo vídeo: Teste do modelo padrão (marca agrotrace, estilo papel, horizontal, com narração)'), 'e o diálogo não guardou o vertical, o luz nem o sem voz do vídeo anterior: o padrão voltou');

	// pasta do template: a que não é template mostra o erro no campo; a válida troca a raiz, fecha as sessões e reabre a lista
	await abrirConfig('pasta');
	confere(await temId('config-pasta-escolher'), 'a pasta do template tem o botão "Escolher pasta" (o seletor de pastas do sistema), além do campo');
	await app.getByTestId('config-pasta').fill('/tmp');
	const erroDaPasta = await esperaTexto('Esta pasta não parece o template', 4000);
	confere(!!erroDaPasta, 'uma pasta que não é o template mostra o erro no próprio campo');
	await app.getByTestId('config-pasta-usar').click();
	await dorme(500);
	confere(await tem('Esta pasta não parece o template') && !(await tem(`${RAIZ_DO_TEMPLATE}`)), 'e "Usar esta pasta" não troca nada enquanto ela é inválida');
	await app.getByTestId('config-pasta').fill(RAIZ_DO_TEMPLATE);
	await ate(async () => (await tem('É um template. Falta só usar esta pasta.')) || null, 4000);
	confere(await tem('É um template. Falta só usar esta pasta.'), 'uma pasta que é o template é aceita');
	await app.getByTestId('config-pasta-usar').click();
	const trocou = await ate(async () => (await tem('a que você escolheu')) || null, 4000);
	confere(!!trocou, 'Usar esta pasta troca a raiz em uso (a tela diz "a que você escolheu")');
	await fecharConfig();
	await dorme(800);
	confere(!(await tem('Teste do modelo padrão')) && (await tem('Reserva de horário')), 'a ponte reabriu na raiz nova: o vídeo criado na raiz antiga some e a lista volta do zero');
	await app.close();

	// --- primeiro uso: abre só sem estudio.json, valida a pasta e grava as mesmas configurações que as Configurações mostram
	const primeiro = await launch({command: 'bun', args: ['src/app/main.tsx'], cwd: RAIZ, env: {GPUIX_BACKGROUND: '1', ESTUDIO_AUDIO: '0', ESTUDIO_MOVIMENTO_REDUZIDO: '1', ESTUDIO_PRIMEIRO_USO: '1', ESTUDIO_JANELA: `${LARGURA}x${ALTURA}`}} as never);
	try {
		const temP = async (texto: string) => (await primeiro.getByText(texto).count()) > 0;
		const temIdP = async (id: string) => (await primeiro.getByTestId(id).count()) > 0;
		await primeiro.getByTestId('primeiro-uso').waitFor({timeoutMs: 20000});
		confere(true, 'sem estudio.json o primeiro uso abre no lugar da tela do vídeo');
		await primeiro.getByTestId('uso-usar').click();
		await dorme(400);
		await primeiro.getByTestId('uso-modelo').click();
		await dorme(300);
		await primeiro.getByText('Claude Sonnet 5.5').click();
		await primeiro.getByTestId('uso-raciocinio-alto').click();
		await primeiro.getByTestId('uso-continuar').click();
		await dorme(500);
		const invalida = await ate(async () => (await temP('não é uma pasta que existe')) || null, 4000);
		confere(!!invalida, 'no passo da pasta, a pasta que não existe mostra o erro no campo (a ponte confere o disco)');
		confere(await temIdP('uso-pasta-escolher'), 'no passo da pasta do primeiro uso também há "Escolher pasta"');
		await primeiro.getByTestId('uso-pasta').fill('/tmp');
		await ate(async () => (await temP('Esta pasta não parece o template')) || null, 4000);
		confere(await temP('Esta pasta não parece o template'), 'uma pasta que não é o template diz o que falta');
		await primeiro.getByTestId('uso-pasta').fill(RAIZ_DO_TEMPLATE);
		const valida = await ate(async () => (await temIdP('uso-confere-ok')) || null, 4000);
		confere(!!valida, 'uma pasta que é o template é aceita');
		await primeiro.getByTestId('uso-concluir').click();
		const abriu = await ate(async () => (await temIdP('tela-do-video')) || null, 8000);
		confere(!!abriu && !(await temIdP('primeiro-uso')), 'Concluir grava e abre a tela do vídeo');
		await primeiro.getByTestId('lateral-novo-video').press('ctrl-,');
		await ate(async () => (await temIdP('configuracoes')) || null, 3000);
		confere(await temP('Claude Sonnet 5.5'), 'as Configurações mostram o modelo que o primeiro uso escolheu (as mesmas preferências)');
		await primeiro.getByTestId('config-secao-pasta').click();
		await dorme(300);
		confere(await temP(RAIZ_DO_TEMPLATE), 'e a pasta do template que ele guardou, em uso');
	} finally {
		await primeiro.close();
	}

	// --- feedback visível: o menu "@" lista os arquivos do vídeo e insere o caminho; a recusa da ponte aparece na faixa do topo
	// (`ESTUDIO_RECUSAR=aprovar` faz o roteiro recusar a aprovação de propósito)
	const recusando = await launch({command: 'bun', args: ['src/app/main.tsx'], cwd: RAIZ, env: {GPUIX_BACKGROUND: '1', ESTUDIO_AUDIO: '0', ESTUDIO_MOVIMENTO_REDUZIDO: '1', ESTUDIO_RECUSAR: 'aprovar', ESTUDIO_JANELA: `${LARGURA}x${ALTURA}`}} as never);
	try {
		const temR = async (texto: string) => (await recusando.getByText(texto).count()) > 0;
		const temIdR = async (id: string) => (await recusando.getByTestId(id).count()) > 0;
		const esperaTextoR = (texto: string) => ate(async () => (await temR(texto)) || null, 6000);
		await recusando.getByText('Aprovar a prova?').waitFor({timeoutMs: 20000});
		await dorme(800);
		// o vídeo sem parada esperando deixa o Enter enviar: o caminho escolhido no menu chega ao chat como texto da mensagem
		const slugAberto = 'reserva-de-horario';
		const tratamentoMd = `src/videos/${slugAberto}/tratamento.md`;
		await recusando.getByTestId(`lateral-video-${slugAberto}`).click();
		await ate(async () => (await temR('Escreva para o pi')) || null, 6000);
		const campo = recusando.getByTestId('composer-texto');
		await campo.click();
		await campo.fill('Olha o @');
		const menuDeArquivos = await ate(async () => (await temIdR('composer-menu-arquivos')) || null, 4000);
		confere(!!menuDeArquivos, 'digitar "@" no composer abre o menu com os arquivos do vídeo (a lista vem da ponte)');
		confere(await temIdR(`composer-item-${tratamentoMd}`) && (await temR('timeline.json')), 'o menu lista tratamento.md e timeline.json do vídeo aberto, com a pasta de apoio');
		await recusando.getByTestId(`composer-item-${tratamentoMd}`).click();
		await dorme(400);
		confere(!(await temIdR('composer-menu-arquivos')), 'escolher o arquivo fecha o menu');
		await campo.press('enter');
		const enviado = await ate(async () => (await temR(`Olha o ${tratamentoMd}`)) || null, 5000);
		confere(!!enviado, `a mensagem enviada leva o caminho relativo em texto simples, sem o "@" ("Olha o ${tratamentoMd}")`);
		confere(!(await temR(`@${tratamentoMd}`)), 'e nenhum "@" ficou no texto');

		await recusando.getByTestId('lateral-video-validacao-atendimentos-2').click();
		await esperaTextoR('Aprovar a prova?');
		confere(!(await temIdR('faixa-perigo')), 'sem erro nenhum a faixa de perigo não aparece');
		await recusando.getByTestId('parada-aprovar').click();
		const faixa = await ate(async () => (await temIdR('faixa-perigo')) || null, 4000);
		confere(!!faixa, 'a ponte recusar a aprovação põe uma faixa de perigo no topo da janela');
		confere((await temR('Não deu para aprovar')) && (await temR('Recusada de propósito (ESTUDIO_RECUSAR=aprovar).')), 'a faixa diz o que não deu e traz a frase da ponte, como veio');
		confere(await temR('Aprovar a prova?') && (await temIdR('parada-aprovar')), 'o cartão da parada continua lá, esperando você (não fica preso girando)');
		await recusando.getByTestId('faixa-fechar').click();
		await dorme(300);
		confere(!(await temIdR('faixa-perigo')), 'o X dispensa a faixa');
	} finally {
		await recusando.close();
	}

	// --- movimento reduzido: o Broto e o Indicador param e a janela quase não pinta
	const parado = await launch({command: 'bun', args: ['src/app/main.tsx'], cwd: RAIZ, env: {GPUIX_BACKGROUND: '1', ESTUDIO_AUDIO: '0', ESTUDIO_MOVIMENTO_REDUZIDO: '1', ESTUDIO_MEDIDAS: `${MEDIDAS}.parado`}} as never);
	try {
		await parado.getByText('Aprovar a prova?').waitFor({timeoutMs: 20000});
		await dorme(2500);
		const fpsParado = await quadrosPorSegundo(`${MEDIDAS}.parado`);
		confere(fpsParado < 5, `com movimento reduzido a janela pinta ${fpsParado.toFixed(1)} quadros/s (< 5: o Broto e o Indicador ficam parados)`);
	} finally {
		await parado.close();
	}
} catch (e) {
	falhas.push(e instanceof Error ? e.message : String(e));
	console.log('ERRO', e instanceof Error ? (e.stack ?? e.message) : e);
} finally {
	await app.close().catch(() => {});
}
console.log(falhas.length === 0 ? 'janela fechada, tudo certo' : `${falhas.length} falha(s)`);
process.exit(falhas.length === 0 ? 0 : 1);
