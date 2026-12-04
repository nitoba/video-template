// `bun harness/navegador/bun/verificar-captura.ts`: prova a ferramenta tela_capturar de ponta a ponta, com um site local
// (nunca um servidor de verdade) e sem modelo pago, pelos DOIS caminhos:
//   1. terminal: sem HARNESS_NAVEGADOR, a ferramenta sobe o navegador próprio (processo Bun, headless);
//   2. Estúdio: o navegador é o do painel (ControladorDoPainel), exposto pelo servidor da ponte, com o véu "pi capturando n de N".
// Em cada um: abrevia um nome, mede um alvo, captura em 2x, publica o item, e a página que tenta gravar (fetch, beacon) é barrada;
// um clique em "Salvar" é recusado; uma página de login para a captura. No fim, nenhum Chrome nem pasta temporária fica.
// Sai com 1 se alguma checagem falhar.
import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ControladorDoPainel} from '../../estudio/src/componentes/midia/controlador-do-painel';
import {exporNavegadorDoEstudio} from '../../estudio/src/ponte/servidor-do-navegador';
import {executorReal} from '../../core/acoes';
import {usarFerramenta, type Resultado} from '../../core/ferramentas';
import {agente, ATE_O_TRATAMENTO, gravarHistorico, limparRaizes, raizDeTeste} from '../../core/fixtures';
import {carregar, ler} from '../../core/historico';
import type {Estado} from '../../core/estado';
import {VARIAVEL_DO_NAVEGADOR, VARIAVEL_DO_TOKEN_DO_NAVEGADOR} from '../protocolo';

const falhas: string[] = [];
const confere = (ok: boolean, o_que: string) => {
	console.log(`${ok ? 'ok    ' : 'FALHOU'} ${o_que}`);
	if (!ok) falhas.push(o_que);
};
const dorme = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// O site de teste: um nome a abreviar (no texto e num campo), um alvo em lugar conhecido, uma página que tenta gravar sozinha e
// um botão que grava. O servidor conta o que chega e guarda o último texto que a página mostrou (GET, que passa pelo bloqueio).
const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Produto de teste</title>
<style>body{margin:0;font:16px system-ui}#alvo{position:absolute;left:200px;top:300px;width:100px;height:40px;background:#e05a28;color:#fff}
#lista{position:absolute;left:20px;top:80px}#salvar{position:absolute;left:20px;top:200px}#campo{position:absolute;left:20px;top:140px;width:260px}</style></head>
<body><h1>Atendimentos</h1><div id="lista"><div class="linha">Técnico: Wesley Santos</div><div class="linha">Propriedade: SITIO TAISMARA - FULANO DE TAL</div></div>
<input id="campo" value="Wesley Santos"><button id="salvar" onclick="fetch('/api/salvar',{method:'POST',body:'x'})">Salvar</button>
<a id="aba" href="#/validacao" class="alvo"><span id="alvo">Validação</span></a>
<script>
 addEventListener('hashchange',()=>{ if (location.hash==='#/validacao') document.body.insertAdjacentHTML('beforeend','<p id="validacao-aberta" style="position:absolute;left:20px;top:400px">Validação aberta</p>'); });
 fetch('/api/telemetria',{method:'POST',body:'abriu'}).catch(()=>{});
 navigator.sendBeacon('/api/beacon','abriu');
 setInterval(()=>fetch('/api/visto?t='+encodeURIComponent(document.body.innerText+'|'+document.getElementById('campo').value)).catch(()=>{}),80);
</script></body></html>`;
// Uma página que repinta o original sempre que alguém o troca (um framework que renderiza de novo): a abreviação nunca pega.
const TEIMOSA = `<!doctype html><title>Teimosa</title><div id="t">Wesley Santos</div>
<script>const el=document.getElementById('t');new MutationObserver(()=>{if(el.textContent!=='Wesley Santos')el.textContent='Wesley Santos'}).observe(el,{childList:true,characterData:true,subtree:true});</script>`;
const LOGIN = `<!doctype html><title>Entrar</title><form><b>Entrar</b><input name="senha" type="password"><input name="otp" autocomplete="one-time-code"></form>`;

type Visto = {GET: number; POST: number; outras: number; pedidos: string[]; ultimoTexto: string};
function servir() {
	const visto: Visto = {GET: 0, POST: 0, outras: 0, pedidos: [], ultimoTexto: ''};
	const servidor = Bun.serve({
		port: 0,
		fetch(req) {
			const u = new URL(req.url);
			if (u.pathname === '/favicon.ico') return new Response(null, {status: 204});
			if (u.pathname === '/api/visto') {
				visto.ultimoTexto = u.searchParams.get('t') ?? '';
				return Response.json({ok: true});
			}
			visto.pedidos.push(`${req.method} ${u.pathname}`);
			if (req.method === 'GET') visto.GET++;
			else if (req.method === 'POST') visto.POST++;
			else visto.outras++;
			if (u.pathname === '/teimosa') return new Response(TEIMOSA, {headers: {'content-type': 'text/html; charset=utf-8'}});
			if (u.pathname === '/login') return new Response(LOGIN, {headers: {'content-type': 'text/html; charset=utf-8'}});
			if (u.pathname.startsWith('/api/')) return Response.json({ok: true});
			return new Response(PAGINA, {headers: {'content-type': 'text/html; charset=utf-8'}});
		},
	});
	return {visto, url: `http://localhost:${servidor.port}/`, parar: () => void servidor.stop(true)};
}

const chromesVivos = (): number[] => {
	const r = spawnSync('pgrep', ['-f', 'chrome-headless-shell'], {encoding: 'utf8'});
	return r.stdout.split('\n').filter(Boolean).map(Number);
};
const dimensoes = (arquivo: string) => {
	const [l, a] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', arquivo], {encoding: 'utf8'}).trim().split('x').map(Number);
	return {largura: l!, altura: a!};
};

const perfil = mkdtempSync(join(tmpdir(), 'captura-perfil-'));
process.env.ESTUDIO_PERFIL = perfil;
delete process.env[VARIAVEL_DO_NAVEGADOR];
delete process.env[VARIAVEL_DO_TOKEN_DO_NAVEGADOR];
const chromesAntes = new Set(chromesVivos());
const site = servir();

/** O vídeo `x` na fase telas, com os servidores confirmados. Cada caminho tem a sua raiz. */
function mundo() {
	const raiz = raizDeTeste('x', {'src/videos/x/tratamento.md': '# o tratamento'});
	gravarHistorico(raiz, 'x', [
		...ATE_O_TRATAMENTO,
		{tipo: 'portao_pedido', fase: 'tratamento', resumo: 't', artefato: {caminho: 'src/videos/x/tratamento.md', hash: 'aaa'}, por: agente},
		{tipo: 'portao_aprovado', pedido: 5},
		{tipo: 'portao_pedido', fase: 'telas', resumo: 'servidores no ar?', por: agente},
		{tipo: 'portao_aprovado', pedido: 7},
	]);
	const deps = {raiz, executar: executorReal, fetch: globalThis.fetch, arquivoDaChave: join(raiz, 'k')};
	const usar = (entrada: unknown): Promise<Resultado> => usarFerramenta('tela_capturar', entrada, {slug: 'x', autor: agente, deps});
	return {raiz, usar, estado: () => carregar('x', raiz) as Estado, eventos: () => ler('x', raiz)};
}

const PEDIDO = {
	abreviar: [
		{de: 'Wesley Santos', para: 'Wesley S.'},
		{de: 'SITIO TAISMARA - FULANO DE TAL', para: 'SITIO TAISMARA'},
	],
	alvos: [{nome: 'abaValidacao', seletor: '#alvo'}],
};

async function conferirCaptura(rotulo: string, m: ReturnType<typeof mundo>, r: Resultado, nome: string) {
	if (!r.ok) return confere(false, `${rotulo}: a captura devia passar, mas: ${r.motivo}`);
	const jpg = join(m.raiz, `public/x/telas/${nome}.jpg`);
	confere(existsSync(jpg) && !existsSync(join(m.raiz, `public/x/telas/${nome}.png`)), `${rotulo}: o JPEG está em public/x/telas/${nome}.jpg e o PNG foi apagado`);
	const d = dimensoes(jpg);
	confere(d.largura === 2880 && d.altura === 1800, `${rotulo}: a imagem tem 2880x1800 (${d.largura}x${d.altura})`);
	const pontos = JSON.parse(readFileSync(join(m.raiz, `public/x/telas/${nome}.json`), 'utf8'));
	const p = pontos.pontos.abaValidacao;
	confere(p?.x === 250 && p?.y === 320, `${rotulo}: o ponto medido do alvo é o centro (250, 320): ${JSON.stringify(p)}`);
	confere(m.estado().itens[`tela-${nome}`]?.tipoItem === 'tela', `${rotulo}: o item tela-${nome} foi publicado`);
	confere(!readFileSync(join(m.raiz, 'src/videos/x/historico.jsonl'), 'utf8').includes('Wesley Santos'), `${rotulo}: o nome original não está no histórico`);
	const gravado = r.dados as {escritasBarradas: number};
	confere(gravado.escritasBarradas >= 2, `${rotulo}: o bloqueio barrou ${gravado.escritasBarradas} escritas que a página tentou (fetch e beacon)`);
}

try {
	// ---------------------------------------------------------------- 1. terminal
	{
		console.log('\n# terminal (navegador próprio)');
		const m = mundo();
		site.visto.POST = site.visto.outras = 0;
		const t0 = performance.now();
		const r = await m.usar({nome: 'lista', url: site.url, ...PEDIDO, passos: [{acao: 'clicar', texto: 'Validação'}, {acao: 'esperar', seletor: '#validacao-aberta'}]});
		console.log(`      tela_capturar levou ${Math.round(performance.now() - t0)} ms (sobe o Bun, o Chrome, abre, abrevia, mede, captura, converte, fecha)`);
		await conferirCaptura('terminal', m, r, 'lista');
		confere(site.visto.ultimoTexto.includes('Wesley S.') && !site.visto.ultimoTexto.includes('Wesley Santos'), 'terminal: o DOM que o Chrome mostrava no fim tinha o nome abreviado e nenhum original');
		confere(site.visto.POST === 0 && site.visto.outras === 0, `terminal: o servidor recebeu ${site.visto.POST} POST e ${site.visto.outras} outras escritas (esperado 0)`);
		confere(chromesVivos().filter((p) => !chromesAntes.has(p)).length === 0, 'terminal: nenhum Chrome sobrou depois da ferramenta');

		// o clique em "Salvar" é recusado (e o servidor nunca vê o POST)
		const salvar = await m.usar({nome: 'salvar', url: site.url, passos: [{acao: 'clicar', texto: 'Salvar'}]});
		confere(!salvar.ok && salvar.recusada && /grava dados/.test(salvar.motivo), `terminal: clicar em "Salvar" é recusado com veto${salvar.ok ? '' : ` ("${salvar.motivo.slice(0, 70)}...")`}`);
		confere(!existsSync(join(m.raiz, 'public/x/telas/salvar.jpg')) && m.eventos().some((e) => e.tipo === 'veto'), 'terminal: nada foi capturado e o veto está no histórico');
		confere(site.visto.POST === 0, 'terminal: nenhum POST chegou ao servidor depois do clique recusado');

		// uma página que repinta o original: a captura é recusada e nada é gravado
		const teimosa = await m.usar({nome: 'teimosa', url: `${site.url}teimosa`, abreviar: [{de: 'Wesley Santos', para: 'Wesley S.'}]});
		confere(!teimosa.ok && /ainda aparece o original/.test(teimosa.motivo) && !existsSync(join(m.raiz, 'public/x/telas/teimosa.jpg')) && !m.estado().itens['tela-teimosa'], `terminal: o original que a página repinta recusa a captura e não deixa arquivo${teimosa.ok ? '' : ` ("${teimosa.motivo.slice(0, 80)}...")`}`);

		// um par que não casa com nada: não há original a sobrar, e a captura sai
		const nada = await m.usar({nome: 'nada', url: site.url, abreviar: [{de: 'Fulano Inexistente', para: 'F.'}]});
		confere(nada.ok && /Nada abreviado/.test(nada.texto), 'terminal: um par que não casa com nada não derruba a captura');

		// a janela maior (a navbar do web quebra a 1440): 1680x1050 em 2x
		const larga = await m.usar({nome: 'larga', url: site.url, tamanho: '1680x1050'});
		const dl = larga.ok ? dimensoes(join(m.raiz, 'public/x/telas/larga.jpg')) : undefined;
		confere(larga.ok && dl?.largura === 3360 && dl?.altura === 2100, `terminal: tamanho 1680x1050 sai com 3360x2100 (${dl?.largura}x${dl?.altura})`);

		if (process.env.VERIFICAR_GUARDAR) execFileSync('cp', [join(m.raiz, 'public/x/telas/lista.jpg'), join(process.env.VERIFICAR_GUARDAR, 'lista.jpg')]);

		// o login para a captura
		const login = await m.usar({nome: 'entrar', url: `${site.url}login`});
		confere(!login.ok && !login.recusada && /pede login/.test(login.motivo) && !existsSync(join(m.raiz, 'public/x/telas/entrar.jpg')), 'terminal: a página de login para a captura e pede à pessoa para entrar');

		const semServidor = await m.usar({nome: 'fora', url: 'http://localhost:1/'});
		confere(!semServidor.ok && /não respondeu/.test(semServidor.motivo), `terminal: servidor fora é dito com clareza${semServidor.ok ? '' : ` ("${semServidor.motivo.slice(0, 60)}...")`}`);
		confere(chromesVivos().filter((p) => !chromesAntes.has(p)).length === 0, 'terminal: nenhum Chrome sobrou depois das recusas');
		limparRaizes();
	}

	// ---------------------------------------------------------------- 2. Estúdio
	{
		console.log('\n# Estúdio (navegador da aba Produto)');
		const painel = new ControladorDoPainel({url: site.url, perfil, pintar: () => {}});
		await painel.definirModoCaptura(false); // o humano tinha desligado o bloqueio
		const veus: string[] = [];
		painel.assinar(() => {
			const c = painel.ler().capturando;
			const t = c ? `${c.atual}/${c.total}` : '-';
			if (veus.at(-1) !== t) veus.push(t);
		});
		const exposto = await exporNavegadorDoEstudio(() => painel);
		Object.assign(process.env, exposto.env);
		try {
			const m = mundo();
			site.visto.POST = site.visto.outras = 0;
			// o painel ainda não abriu: a ferramenta o abre, com o bloqueio ligado antes da primeira requisição
			const r = await m.usar({nome: 'lista', url: site.url, ...PEDIDO, posicao: {n: 3, de: 6}});
			await conferirCaptura('estúdio', m, r, 'lista');
			confere(painel.ler().modoCaptura === true && painel.navegador?.modoCaptura === true, 'estúdio: o modo captura que o humano tinha desligado foi religado');
			confere(veus.includes('3/6') && veus.at(-1) === '-', `estúdio: o véu "pi capturando 3 de 6" apareceu e saiu (${veus.join(' → ')})`);
			confere(painel.ler().fase === 'ao-vivo', 'estúdio: o painel segue ao vivo depois da captura (o navegador do humano não foi fechado)');
			const texto = await painel.navegador!.avaliar<string>('document.body.innerText');
			confere(texto.includes('Wesley S.') && !texto.includes('Wesley Santos'), 'estúdio: o DOM do painel ficou abreviado');
			confere(site.visto.POST === 0 && site.visto.outras === 0, `estúdio: o servidor recebeu ${site.visto.POST} POST e ${site.visto.outras} outras escritas (esperado 0)`);

			const salvar = await m.usar({nome: 'salvar', passos: [{acao: 'clicar', seletor: '#salvar'}]});
			confere(!salvar.ok && salvar.recusada, 'estúdio: clicar em #salvar é recusado');
			confere(site.visto.POST === 0, 'estúdio: nenhum POST chegou ao servidor depois do clique recusado');

			const login = await m.usar({nome: 'entrar', url: `${site.url}login`});
			confere(!login.ok && /aba Produto do Estúdio/.test(login.motivo) && !existsSync(join(m.raiz, 'public/x/telas/entrar.jpg')), 'estúdio: a página de login pede que a pessoa entre pela aba Produto');
			limparRaizes();
		} finally {
			await exposto.parar();
			for (const k of [VARIAVEL_DO_NAVEGADOR, VARIAVEL_DO_TOKEN_DO_NAVEGADOR]) delete process.env[k];
			await painel.fechar();
		}
		confere(chromesVivos().filter((p) => !chromesAntes.has(p)).length === 0, 'estúdio: nenhum Chrome sobrou depois de fechar o painel');
	}
} finally {
	site.parar();
	rmSync(perfil, {recursive: true, force: true});
	limparRaizes();
	await dorme(100);
}

console.log(falhas.length ? `\n${falhas.length} checagem(ns) falharam.` : '\ntudo certo.');
process.exit(falhas.length ? 1 : 0);
