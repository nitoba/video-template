import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {ErroDoNavegadorDeCaptura, type EstadoDoNavegador, type NavegadorDeCaptura} from '../navegador/protocolo';
import type {Autor, Evento} from './esquemas';
import type {Estado} from './estado';
import {usarFerramenta, type Resultado} from './ferramentas';
import {agente, ATE_A_PROVA, TRATAMENTO_APROVADO, executorFalso, gravarHistorico, limparRaizes, raizDeTeste, type Passo} from './fixtures';
import {carregar, ler} from './historico';
import {abrirNavegadorPadrao, DESCRICAO_DA_CAPTURA, dimensoesDoPng, ParametrosDaTela, type SessaoDeNavegador} from './telas';

afterEach(limparRaizes);

/** Um PNG que só tem o cabeçalho: o suficiente para a ferramenta ler as dimensões. */
function png(largura: number, altura: number): Buffer {
	const b = Buffer.alloc(33);
	Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(b);
	b.writeUInt32BE(13, 8);
	b.write('IHDR', 12);
	b.writeUInt32BE(largura, 16);
	b.writeUInt32BE(altura, 20);
	return b;
}

const ESTADO: EstadoDoNavegador = {aberto: true, url: 'http://localhost:4200/#/validacao', titulo: 'Produto', loginPendente: false, modoCaptura: true, origem: 'estudio', tamanho: {largura: 1440, altura: 900}, escala: 2, bloqueios: 0};

type Falso = {
	/** O que o navegador recebeu, na ordem. */
	log: string[];
	fechou: boolean;
	sessao: SessaoDeNavegador;
};

/** Um navegador de captura falso; `ajustar` troca o comportamento de uma operação. */
function navegadorFalso(ajustar: (n: NavegadorDeCaptura, estado: {atual: EstadoDoNavegador}) => void = () => {}, origem: 'estudio' | 'proprio' = 'estudio'): Falso {
	const log: string[] = [];
	const estado = {atual: {...ESTADO, origem}};
	const nav: NavegadorDeCaptura = {
		estado: async () => estado.atual,
		abrir: async (url) => (log.push(`abrir ${url}`), estado.atual),
		entrar: async (url, certificadora) => (log.push(`entrar ${url ?? ''}${certificadora ? ` [${certificadora}]` : ''}`.trim()), {entrou: false, url: estado.atual.url, motivo: 'não há login do produto cadastrado', semCredencial: true}),
		modoCaptura: async (ligado) => {
			log.push(`captura ${ligado}`);
			estado.atual = {...estado.atual, modoCaptura: ligado};
			return estado.atual;
		},
		esperar: async (alvo, ms) => (log.push(`esperar ${alvo.seletor ?? alvo.texto} ${ms ?? ''}`.trim()), true),
		clicar: async (alvo) => (log.push(`clicar ${alvo.seletor ?? alvo.texto}`), {x: 1, y: 2, rotulo: 'Aba'}),
		abreviar: async (pares) => (log.push(`abreviar ${pares.length}`), {trocas: pares.length, sobrou: []}),
		medir: async (alvos) => (
			log.push(`medir ${alvos.map((a) => a.nome).join(',')}`),
			alvos.map((a, i) => ({nome: a.nome, caixa: {x: 1100.44 + i, y: 170.2, largura: 160.5, altura: 40}, ponto: {x: 1181 + i, y: 190}, dentro: true}))
		),
		capturar: async (pedido) => (log.push(`capturar ${pedido.pares.length} ${pedido.tamanho ? `${pedido.tamanho.largura}x${pedido.tamanho.altura}` : ''}`.trim()), {png: png(2880, 1800), tamanho: {largura: 1440, altura: 900}, escala: 2, url: estado.atual.url, trocas: pedido.pares.length}),
		veu: async (v) => void log.push(`veu ${v ? `${v.atual}/${v.total} ${v.nome}` : 'fora'}`),
		encerrar: async () => {},
	};
	ajustar(nav, estado);
	const falso: Falso = {log, fechou: false, sessao: {navegador: nav, origem, fechar: async () => void (falso.fechou = true)}};
	return falso;
}

const NA_TELAS: Passo[] = [...TRATAMENTO_APROVADO, {tipo: 'portao_pedido', fase: 'telas', resumo: 'servidores no ar?', por: agente}, {tipo: 'portao_aprovado', pedido: 7}];

/** O vídeo `x` na fase telas, com a confirmação aprovada. O ffmpeg falso grava o JPEG. */
function mundo(falso: Falso, passos: Passo[] = NA_TELAS, ffmpeg: 'ok' | 'falha' = 'ok') {
	const raiz = raizDeTeste('x', {'src/videos/x/tratamento.md': '# o tratamento'});
	gravarHistorico(raiz, 'x', passos);
	const executar = executorFalso((chamada, cwd) => {
		if (chamada.comando !== 'ffmpeg') return {};
		if (ffmpeg === 'falha') return {codigo: 1, stderr: 'ffmpeg: command not found'};
		writeFileSync(join(cwd, chamada.args.at(-1)!), 'jpeg');
		return {};
	});
	const deps = {raiz, executar, fetch: globalThis.fetch, arquivoDaChave: join(raiz, 'chave.key'), navegador: async () => falso.sessao};
	const usar = (entrada: unknown, autor: Autor = agente): Promise<Resultado> => usarFerramenta('tela_capturar', entrada, {slug: 'x', autor, deps});
	const eventos = (): Evento[] => ler('x', raiz);
	const estado = () => carregar('x', raiz) as Estado;
	return {raiz, executar, usar, eventos, estado};
}

const ok = (r: Resultado) => {
	if (!r.ok) throw new Error(`esperava ok, veio: ${r.motivo}`);
	return r;
};
const recusa = (r: Resultado) => {
	if (r.ok) throw new Error(`esperava recusa, veio: ${r.texto}`);
	return r;
};

describe('tela_capturar: o caminho feliz', () => {
	it('abre, liga o bloqueio, abrevia, mede, captura, converte, e publica o item tela com a imagem e os pontos', async () => {
		const f = navegadorFalso();
		const m = mundo(f);
		const r = ok(
			await m.usar({
				nome: 'lista',
				url: 'http://localhost:4200/#/validacao',
				passos: [{acao: 'esperar', seletor: '#tabela'}, {acao: 'clicar', texto: 'Validação'}],
				abreviar: [{de: 'Wesley Santos', para: 'Wesley S.'}],
				alvos: [{nome: 'abaValidacao', texto: 'Validação'}, {nome: 'menuEmail', seletor: '#email'}],
				posicao: {n: 3, de: 6},
			}),
		);
		expect(f.log).toEqual([
			'veu 3/6 lista',
			'abrir http://localhost:4200/#/validacao',
			'captura true',
			'entrar http://localhost:4200/#/validacao',
			'esperar #tabela',
			'clicar Validação',
			'abreviar 1',
			'medir abaValidacao,menuEmail',
			'capturar 1 1440x900',
			'veu fora',
		]);
		expect(f.fechou).toBe(true);

		// os mesmos caminhos e o mesmo formato dos pontos que a skill capturar-telas deixa
		expect(existsSync(join(m.raiz, 'public/x/telas/lista.jpg'))).toBe(true);
		expect(existsSync(join(m.raiz, 'public/x/telas/lista.png'))).toBe(false);
		const pontos = JSON.parse(readFileSync(join(m.raiz, 'public/x/telas/lista.json'), 'utf8'));
		expect(pontos).toMatchObject({nome: 'lista', largura: 1440, altura: 900, escala: 2, imagem: 'lista.jpg', pontos: {abaValidacao: {x: 1181, y: 190}, menuEmail: {x: 1182, y: 190}}, textosAbreviados: 1});
		expect(pontos.caixas.abaValidacao).toEqual({x: 1100.4, y: 170.2, largura: 160.5, altura: 40});

		const publicado = m.eventos().filter((e) => e.tipo === 'item_publicado').at(-1);
		expect(publicado).toMatchObject({tipo: 'item_publicado', item: 'tela-lista', tipoItem: 'tela', sessao: 's1'});
		expect(publicado?.tipo === 'item_publicado' && publicado.artefatos.map((a) => a.caminho)).toEqual(['public/x/telas/lista.jpg', 'public/x/telas/lista.json']);
		expect(m.estado().itens['tela-lista']).toBeDefined();

		expect(r.texto).toContain('public/x/telas/lista.jpg (2880×1800; janela 1440×900 a 2x)');
		expect(r.texto).toContain('abaValidacao: {x: 1181, y: 190}');
		expect(r.texto).toContain('1 textos abreviados, e nenhum original sobrou');
		expect(r.dados).toMatchObject({item: 'tela-lista', imagem: 'public/x/telas/lista.jpg', medidas: {abaValidacao: {x: 1181, y: 190}}, largura: 1440, altura: 900, escala: 2});
		expect(r.aviso).toBeUndefined();
	});

	it('os nomes originais não ficam em lugar nenhum: nem no histórico, nem no arquivo dos pontos, nem na resposta', async () => {
		const f = navegadorFalso();
		const m = mundo(f);
		const r = ok(await m.usar({nome: 'lista', url: 'localhost:4200', abreviar: [{de: 'Wesley Santos', para: 'Wesley S.'}], alvos: [{nome: 'a', seletor: '#a'}]}));
		const tudo = [JSON.stringify(m.eventos()), readFileSync(join(m.raiz, 'public/x/telas/lista.json'), 'utf8'), r.texto, JSON.stringify(r.dados), JSON.stringify(f.log)].join('\n');
		expect(tudo).not.toContain('Wesley Santos');
	});

	it('capturar de novo com o mesmo nome republica o mesmo item', async () => {
		const m = mundo(navegadorFalso());
		ok(await m.usar({nome: 'lista', url: 'localhost:4200'}));
		const seq1 = m.estado().itens['tela-lista']!.seq;
		ok(await m.usar({nome: 'lista', url: 'localhost:4200'}));
		expect(m.estado().itens['tela-lista']!.seq).toBeGreaterThan(seq1);
		expect(Object.keys(m.estado().itens).filter((i) => i.startsWith('tela-'))).toEqual(['tela-lista']);
	});

	it('sem `url`, segue na página que já está aberta; sem alvos nem abreviações, só captura', async () => {
		const f = navegadorFalso();
		const m = mundo(f);
		ok(await m.usar({nome: 'topo'}));
		expect(f.log).toEqual(['captura true', 'entrar', 'capturar 0 1440x900']);
		expect(JSON.parse(readFileSync(join(m.raiz, 'public/x/telas/topo.json'), 'utf8')).pontos).toEqual({});
	});

	it('o tamanho 1680x1050 vai ao navegador', async () => {
		const f = navegadorFalso();
		ok(await mundo(f).usar({nome: 'larga', tamanho: '1680x1050'}));
		expect(f.log).toContain('capturar 0 1680x1050');
	});

	it('conta as escritas que o modo captura barrou durante a captura', async () => {
		let bloqueios = 0;
		const f = navegadorFalso((n, e) => {
			const capturar = n.capturar;
			n.capturar = async (p) => {
				e.atual = {...e.atual, bloqueios: (bloqueios += 2)};
				return capturar(p);
			};
		});
		const r = ok(await mundo(f).usar({nome: 'lista'}));
		expect(r.texto).toContain('barrou 2 escritas');
		expect(r.dados).toMatchObject({escritasBarradas: 2});
	});

	it('um alvo fora da janela e uma imagem de tamanho inesperado viram aviso, sem derrubar a captura', async () => {
		const f = navegadorFalso((n) => {
			n.medir = async () => [{nome: 'rodape', caixa: {x: 10, y: 1000, largura: 100, altura: 30}, ponto: {x: 60, y: 1015}, dentro: false}];
			n.capturar = async () => ({png: png(1440, 900), tamanho: {largura: 1440, altura: 900}, escala: 2, url: ESTADO.url, trocas: 0});
		});
		const r = ok(await mundo(f).usar({nome: 'baixa', alvos: [{nome: 'rodape', seletor: 'footer'}]}));
		expect(r.aviso).toMatch(/"rodape" está fora da janela/);
		expect(r.aviso).toMatch(/O PNG tem 1440×900, não 2880×1800/);
	});

	it('sem ffmpeg, a captura fica em PNG e a ferramenta avisa', async () => {
		const m = mundo(navegadorFalso(), NA_TELAS, 'falha');
		const r = ok(await m.usar({nome: 'lista'}));
		expect(existsSync(join(m.raiz, 'public/x/telas/lista.png'))).toBe(true);
		expect(r.aviso).toMatch(/não converteu para JPEG.*command not found.*PNG/);
		const publicado = m.eventos().filter((e) => e.tipo === 'item_publicado').at(-1);
		expect(publicado?.tipo === 'item_publicado' && publicado.artefatos[0]!.caminho).toBe('public/x/telas/lista.png');
	});

	it('o véu só aparece quando há `posicao`, e sai mesmo se a captura falha', async () => {
		const f = navegadorFalso((n) => {
			n.capturar = async () => {
				throw new ErroDoNavegadorDeCaptura('erro', 'o Chrome caiu');
			};
		});
		const m = mundo(f);
		recusa(await m.usar({nome: 'lista', posicao: {n: 1, de: 2}}));
		expect(f.log[0]).toBe('veu 1/2 lista');
		expect(f.log.at(-1)).toBe('veu fora');
		expect(f.fechou).toBe(true);
	});

	it('o progresso conta o que está fazendo, sem os nomes a abreviar', async () => {
		const m = mundo(navegadorFalso());
		const linhas: string[] = [];
		const r = await usarFerramenta('tela_capturar', {nome: 'lista', url: 'localhost:4200', abreviar: [{de: 'Wesley Santos', para: 'W.'}], alvos: [{nome: 'a', seletor: '#a'}]}, {
			slug: 'x',
			autor: agente,
			deps: {raiz: m.raiz, executar: m.executar, fetch: globalThis.fetch, arquivoDaChave: 'k', navegador: async () => navegadorFalso().sessao},
			progresso: (t) => linhas.push(t),
		});
		ok(r);
		expect(linhas.join('\n')).toMatch(/Abrindo o navegador[\s\S]*Abrindo localhost:4200[\s\S]*Abreviando 1 nome[\s\S]*Medindo 1 alvo[\s\S]*Capturando em escala 2[\s\S]*Convertendo para JPEG/);
		expect(linhas.join('\n')).not.toContain('Wesley');
	});
});

describe('tela_capturar: o que ela recusa', () => {
	it('só existe na fase telas, e só depois da confirmação dos servidores', async () => {
		const f = navegadorFalso();
		const naProva = mundo(f, ATE_A_PROVA);
		expect(recusa(await naProva.usar({nome: 'lista'})).motivo).toMatch(/só existe nas fases telas.*"prova"/);
		const semConfirmar = mundo(f, [...TRATAMENTO_APROVADO]);
		expect(recusa(await semConfirmar.usar({nome: 'lista'})).motivo).toMatch(/só roda depois que o portão "telas" for aprovado/);
		expect(f.log).toEqual([]);
		expect(semConfirmar.eventos().filter((e) => e.tipo === 'veto')).toHaveLength(1);
	});

	it('parâmetros inválidos são falhas (não vetos) e nada chega ao navegador', async () => {
		const f = navegadorFalso();
		const m = mundo(f);
		const falhas = [
			{nome: 'Lista Grande'},
			{nome: ''},
			{},
			{nome: 'a', extra: 1},
			{nome: 'a', tamanho: '800x600'},
			{nome: 'a', abreviar: [{de: '', para: 'x'}]},
			{nome: 'a', abreviar: [{de: 'x', para: 'x'}]},
			{nome: 'a', alvos: [{nome: 'um', seletor: '#a'}, {nome: 'um', seletor: '#b'}]},
			{nome: 'a', alvos: [{nome: 'um'}]},
			{nome: 'a', alvos: [{nome: 'um', seletor: '#a', texto: 'b'}]},
			{nome: 'a', alvos: [{nome: 'com-hifen', seletor: '#a'}]},
			{nome: 'a', passos: [{acao: 'digitar', texto: 'senha'}]},
			{nome: 'a', passos: [{acao: 'clicar'}]},
			{nome: 'a', posicao: {n: 0, de: 3}},
		];
		for (const entrada of falhas) expect(recusa(await m.usar(entrada)), JSON.stringify(entrada)).toMatchObject({recusada: false});
		expect(f.log).toEqual([]);
		expect(m.eventos().filter((e) => e.tipo === 'veto')).toEqual([]);
	});

	it('se o modo captura não liga, recusa (veto) e não faz mais nada', async () => {
		const f = navegadorFalso((n, e) => {
			n.modoCaptura = async () => {
				f.log.push('captura (recusou)');
				return e.atual; // continua desligado
			};
			e.atual = {...e.atual, modoCaptura: false};
		});
		const m = mundo(f);
		const r = recusa(await m.usar({nome: 'lista', passos: [{acao: 'clicar', texto: 'Validação'}], abreviar: [{de: 'a', para: 'b'}]}));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(/Não consegui ligar o modo captura/)});
		expect(f.log).toEqual(['captura (recusou)']);
		expect(f.fechou).toBe(true);
		expect(m.eventos().filter((e) => e.tipo === 'veto').at(-1)).toMatchObject({ferramenta: 'tela_capturar', camada: 'ferramenta'});
	});

	it('um clique que grava dados é recusado com veto; nada é capturado nem publicado', async () => {
		const f = navegadorFalso((n) => {
			n.clicar = async () => {
				throw new ErroDoNavegadorDeCaptura('acao-que-grava', 'Não cliquei em "Salvar" ("Salvar"): parece uma ação que grava dados.');
			};
		});
		const m = mundo(f);
		const r = recusa(await m.usar({nome: 'lista', passos: [{acao: 'clicar', texto: 'Salvar'}]}));
		expect(r).toMatchObject({recusada: true, motivo: expect.stringMatching(/grava dados/)});
		expect(f.log.some((l) => l.startsWith('capturar'))).toBe(false);
		expect(m.estado().itens['tela-lista']).toBeUndefined();
		expect(existsSync(join(m.raiz, 'public/x/telas'))).toBe(false);
		expect(m.eventos().filter((e) => e.tipo === 'veto').at(-1)).toMatchObject({tipo: 'veto', ferramenta: 'tela_capturar'});
	});

	it('uma página que pede login: não digita nada, não captura, e manda pedir à pessoa a aba Produto do Estúdio', async () => {
		const f = navegadorFalso((_n, e) => void (e.atual = {...e.atual, loginPendente: true}));
		const m = mundo(f);
		const r = recusa(await m.usar({nome: 'lista', url: 'localhost:4200'}));
		expect(r.recusada).toBe(false);
		expect(r.motivo).toMatch(/pede login/);
		expect(r.motivo).toMatch(/aba Produto do Estúdio/);
		expect(f.log.some((l) => l.startsWith('capturar') || l.startsWith('clicar'))).toBe(false);
		expect(f.fechou).toBe(true);
	});

	it('o login que aparece depois de um clique também para a captura', async () => {
		const f = navegadorFalso((n, e) => {
			n.clicar = async () => {
				e.atual = {...e.atual, loginPendente: true};
				return {x: 1, y: 1, rotulo: 'Aba'};
			};
		});
		const r = recusa(await mundo(f).usar({nome: 'lista', passos: [{acao: 'clicar', texto: 'Aba'}]}));
		expect(r.motivo).toMatch(/pede login/);
	});

	it('o login pedido: tenta entrar uma vez só, e sem login cadastrado a mensagem explica o motivo e o produto.json', async () => {
		const f = navegadorFalso((_n, e) => void (e.atual = {...e.atual, loginPendente: true}));
		const r = recusa(await mundo(f).usar({nome: 'lista', url: 'localhost:4200'}));
		expect(f.log.filter((l) => l.startsWith('entrar'))).toEqual(['entrar localhost:4200']);
		expect(r.motivo).toMatch(/O login automático não entrou: não há login do produto cadastrado/);
		expect(r.motivo).toMatch(/~\/\.config\/video-harness\/produto\.json/);
	});

	it('com login cadastrado: entra, volta para a url pedida e segue até capturar', async () => {
		const f = navegadorFalso((n, e) => {
			e.atual = {...e.atual, loginPendente: true};
			n.entrar = async (url) => {
				f.log.push(`entrar ${url}`);
				e.atual = {...e.atual, loginPendente: false, url: 'http://localhost:4200/#/dashboard'};
				return {entrou: true, url: e.atual.url};
			};
		});
		const m = mundo(f);
		ok(await m.usar({nome: 'lista', url: 'http://localhost:4200/#/validacao'}));
		expect(f.log.filter((l) => /^(abrir|entrar|capturar)/.test(l))).toEqual([
			'abrir http://localhost:4200/#/validacao',
			'entrar http://localhost:4200/#/validacao',
			'abrir http://localhost:4200/#/validacao',
			'capturar 0 1440x900',
		]);
		expect(m.estado().itens['tela-lista']).toBeDefined();
	});

	it('entrou, mas a página volta a pedir login: para sem tentar de novo', async () => {
		const f = navegadorFalso((n, e) => {
			e.atual = {...e.atual, loginPendente: true};
			n.entrar = async (url) => (f.log.push(`entrar ${url}`), {entrou: true, url: e.atual.url});
		});
		const r = recusa(await mundo(f).usar({nome: 'lista', url: 'localhost:4200'}));
		expect(f.log.filter((l) => l.startsWith('entrar'))).toHaveLength(1);
		expect(r.motivo).toMatch(/voltou a pedir login/);
		expect(f.log.some((l) => l.startsWith('capturar'))).toBe(false);
	});

	it('a certificadora pedida vai ao `entrar`, mesmo com a sessão aberta, e a página é aberta de novo na url pedida', async () => {
		const f = navegadorFalso((n) => {
			n.entrar = async (url, certificadora) => (f.log.push(`entrar ${url} [${certificadora}]`), {entrou: true, url: 'http://localhost:4200/#/dashboard', certificadora: 'ATER - JBS'});
		});
		const m = mundo(f);
		ok(await m.usar({nome: 'lista', url: 'http://localhost:4200/#/dashboard/atendimento/validacao', certificadora: 'ATER - JBS'}));
		expect(f.log.filter((l) => /^(abrir|entrar|capturar)/.test(l))).toEqual([
			'abrir http://localhost:4200/#/dashboard/atendimento/validacao',
			'entrar http://localhost:4200/#/dashboard/atendimento/validacao [ATER - JBS]',
			'abrir http://localhost:4200/#/dashboard/atendimento/validacao',
			'capturar 0 1440x900',
		]);
	});

	it('sem certificadora pedida, o `entrar` também roda (vale a padrão do login cadastrado) e uma sessão à mão sem login cadastrado segue', async () => {
		const f = navegadorFalso();
		ok(await mundo(f).usar({nome: 'lista', url: 'localhost:4200'}));
		expect(f.log.filter((l) => l.startsWith('entrar'))).toEqual(['entrar localhost:4200']);
		expect(f.log.some((l) => l.startsWith('capturar'))).toBe(true);
	});

	it('certificadora pedida sem login cadastrado: para com o motivo, sem capturar na certificadora errada', async () => {
		const f = navegadorFalso();
		const r = recusa(await mundo(f).usar({nome: 'lista', url: 'localhost:4200', certificadora: 'ATER - JBS'}));
		expect(r.motivo).toMatch(/pede a certificadora "ATER - JBS"/);
		expect(r.motivo).toMatch(/produto\.json/);
		expect(f.log.some((l) => l.startsWith('capturar'))).toBe(false);
	});

	it('a certificadora que não existe, ou o código que o harness não resolve, para sem capturar', async () => {
		const f = navegadorFalso((n) => {
			n.entrar = async () => ({entrou: false, url: ESTADO.url, motivo: 'não achei a certificadora "X" na lista do produto (nome exato ou slug). Disponíveis: A, B'});
		});
		const r = recusa(await mundo(f).usar({nome: 'lista', url: 'localhost:4200', certificadora: 'X'}));
		expect(r.motivo).toMatch(/Disponíveis: A, B/);
		expect(f.log.some((l) => l.startsWith('capturar'))).toBe(false);
	});

	it('o esquema da ferramenta tem `certificadora` e a descrição manda informá-la em cada captura', () => {
		expect(ParametrosDaTela.properties.certificadora).toBeDefined();
		expect(DESCRICAO_DA_CAPTURA).toMatch(/Informe `certificadora` em cada captura/);
		expect(DESCRICAO_DA_CAPTURA).toMatch(/Mailpit/);
	});

	it('o produto pede código (2FA): para com o motivo, sem capturar', async () => {
		const f = navegadorFalso((n, e) => {
			e.atual = {...e.atual, loginPendente: true};
			n.entrar = async () => ({entrou: false, url: e.atual.url, motivo: 'o produto pede um código de verificação (duas etapas)'});
		});
		const r = recusa(await mundo(f).usar({nome: 'lista', url: 'localhost:4200'}));
		expect(r.motivo).toMatch(/código de verificação \(duas etapas\)/);
		expect(f.log.some((l) => l.startsWith('capturar'))).toBe(false);
	});

	it('no terminal a mensagem de login explica que o navegador próprio não tem sessão', async () => {
		const f = navegadorFalso((_n, e) => void (e.atual = {...e.atual, loginPendente: true}), 'proprio');
		const r = recusa(await mundo(f).usar({nome: 'lista'}));
		expect(r.motivo).toMatch(/navegador de captura do terminal não tem sessão/);
	});

	it('sobrou o original depois de abreviar: recusa a captura, e nenhum arquivo nasce', async () => {
		const f = navegadorFalso((n) => {
			n.abreviar = async () => ({trocas: 0, sobrou: [{de: 'Wesley Santos', onde: '<td> texto'}]});
		});
		const m = mundo(f);
		const r = recusa(await m.usar({nome: 'lista', abreviar: [{de: 'Wesley Santos', para: 'Wesley S.'}]}));
		expect(r.motivo).toMatch(/ainda aparece o original: "Wesley Santos" em <td> texto.*Nada foi capturado/);
		expect(f.log.some((l) => l.startsWith('capturar'))).toBe(false);
		expect(existsSync(join(m.raiz, 'public/x/telas'))).toBe(false);
		expect(m.estado().itens['tela-lista']).toBeUndefined();
	});

	it('o original que sobra só na hora da imagem (o navegador recusa) também não deixa arquivo', async () => {
		const f = navegadorFalso((n) => {
			n.capturar = async () => {
				throw new ErroDoNavegadorDeCaptura('sobrou-original', 'Logo depois da captura, ainda aparece o original: "Wesley Santos" em <li> texto. Nada foi capturado.');
			};
		});
		const m = mundo(f);
		const r = recusa(await m.usar({nome: 'lista', abreviar: [{de: 'Wesley Santos', para: 'Wesley S.'}]}));
		expect(r.motivo).toMatch(/Logo depois da captura/);
		expect(existsSync(join(m.raiz, 'public/x/telas'))).toBe(false);
	});

	it('um passo "esperar" que não acha o elemento falha dizendo qual', async () => {
		const f = navegadorFalso((n) => void (n.esperar = async () => false));
		const r = recusa(await mundo(f).usar({nome: 'lista', passos: [{acao: 'esperar', seletor: '#tabela', ms: 500}]}));
		expect(r.motivo).toMatch(/Passo 1: #tabela não apareceu/);
	});

	it('servidor do produto fora: pede para subir a API e o frontend', async () => {
		const f = navegadorFalso((n) => {
			n.abrir = async () => {
				throw new ErroDoNavegadorDeCaptura('servidor-fora', 'O servidor em http://localhost:4200/ não respondeu.');
			};
		});
		const r = recusa(await mundo(f).usar({nome: 'lista', url: 'localhost:4200'}));
		expect(r.motivo).toMatch(/não respondeu.*subir só a API e o frontend/);
	});

	it('sem navegador aberto no Estúdio: a mensagem do navegador chega ao agente', async () => {
		const f = navegadorFalso((n) => {
			n.modoCaptura = async () => {
				throw new ErroDoNavegadorDeCaptura('sem-navegador', 'O navegador do Estúdio não está aberto: abra a aba Produto.');
			};
		});
		const r = recusa(await mundo(f).usar({nome: 'lista'}));
		expect(r.motivo).toMatch(/abra a aba Produto/);
	});

	it('uma interrupção do turno para antes de capturar', async () => {
		const f = navegadorFalso();
		const m = mundo(f);
		const controle = new AbortController();
		controle.abort();
		const deps = {raiz: m.raiz, executar: m.executar, fetch: globalThis.fetch, arquivoDaChave: 'k', navegador: async () => f.sessao};
		const r = recusa(await usarFerramenta('tela_capturar', {nome: 'lista', url: 'localhost:4200'}, {slug: 'x', autor: agente, deps, sinal: controle.signal}));
		expect(r.motivo).toMatch(/interrompida/);
		expect(f.log.some((l) => l.startsWith('capturar'))).toBe(false);
		expect(f.fechou).toBe(true);
	});

	it('o navegador que não abre é uma falha com a mensagem, sem sessão para fechar', async () => {
		const m = mundo(navegadorFalso());
		const deps = {raiz: m.raiz, executar: m.executar, fetch: globalThis.fetch, arquivoDaChave: 'k', navegador: async () => Promise.reject(new ErroDoNavegadorDeCaptura('navegador-ausente', 'sem chrome'))};
		const r = recusa(await usarFerramenta('tela_capturar', {nome: 'lista'}, {slug: 'x', autor: agente, deps}));
		expect(r.motivo).toMatch(/bunx remotion browser ensure/);
	});
});

describe('o navegador padrão', () => {
	it('com HARNESS_NAVEGADOR, usa o do Estúdio e não o fecha', async () => {
		const sessao = await abrirNavegadorPadrao({raiz: '/tmp/x', env: {HARNESS_NAVEGADOR: 'http://127.0.0.1:9', HARNESS_NAVEGADOR_TOKEN: 't'}});
		expect(sessao.origem).toBe('estudio');
		await expect(sessao.fechar()).resolves.toBeUndefined();
	});
});

describe('dimensoesDoPng', () => {
	it('lê largura e altura do cabeçalho', () => {
		expect(dimensoesDoPng(png(2880, 1800))).toEqual({largura: 2880, altura: 1800});
	});
});
