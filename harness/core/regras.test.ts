import {describe, expect, it} from 'vitest';
import type {Fase} from './esquemas';
import {ehLegado, reduzir, type Legado, type VideoEstado} from './estado';
import {NOMES_FERRAMENTA, ORDEM_DAS_FASES} from './fases';
import {agente, ATE_A_PROVA, ATE_O_COMPLETO, ATE_O_TRATAMENTO, humano, montar, revisor, TRATAMENTO_APROVADO, type Passo} from './fixtures';
import {homedir} from 'node:os';
import {arquivoDaChave, diretorioDaChave, podeAnexar, podeEditar, podeLer, podeRodar, podeUsar} from './regras';

const estadoDe = (passos: Passo[]): VideoEstado => reduzir(montar(passos), 'x');
const legado: Legado = {legado: true, slug: 'x'};
const noPedido = estadoDe(ATE_O_TRATAMENTO.slice(0, 1));
const noTratamento = estadoDe(ATE_O_TRATAMENTO);
const aposTratamento = estadoDe(TRATAMENTO_APROVADO);
const naProva = estadoDe(ATE_A_PROVA);
const comTratamentoVencido: VideoEstado = (() => {
	const e = aposTratamento;
	if (ehLegado(e)) throw new Error('inesperado');
	return {...e, portoes: {...e.portoes, tratamento: {situacao: 'vencido', pedido: 5, aprovado: {caminho: 'a', hash: '1'}, atual: '2'}}};
})();

const recusado = (v: {ok: boolean}) => expect(v.ok).toBe(false);

describe('podeUsar', () => {
	it('vídeo legado: nenhuma ferramenta, com o caminho para um vídeo novo', () => {
		for (const f of NOMES_FERRAMENTA) {
			const v = podeUsar(legado, f);
			expect(v).toMatchObject({ok: false});
			expect(v.ok === false && v.motivo).toMatch(/legado.*bun run novo/);
		}
	});

	it('só libera a ferramenta nas fases dela, e diz como avançar', () => {
		expect(podeUsar(naProva, 'render')).toEqual({ok: true});
		const antes = podeUsar(noPedido, 'render');
		expect(antes).toMatchObject({ok: false});
		expect(antes.ok === false && antes.motivo).toMatch(/fases prova, completo.*fase_concluir\('pedido'\)/);
		expect(podeUsar(noTratamento, 'render').ok === false && (podeUsar(noTratamento, 'render') as {motivo: string}).motivo).toMatch(/portao_pedir\('tratamento'\)/);
	});

	it.each(NOMES_FERRAMENTA.filter((f) => ['video_estado', 'item_publicar', 'meta_definir', 'decisao_registrar', 'comentario_resolver'].includes(f)))(
		'%s vale em todas as fases',
		(f) => {
			for (const e of [noPedido, noTratamento, aposTratamento, naProva]) expect(podeUsar(e, f)).toEqual({ok: true});
		},
	);

	it('capturar telas e gerar a narração exigem o portão da fase aprovado', () => {
		const semConfirmar = estadoDe([...TRATAMENTO_APROVADO, {tipo: 'portao_pedido', fase: 'telas', resumo: 'no ar?', por: agente}]);
		const v = podeUsar(semConfirmar, 'tela_capturar');
		expect(v.ok === false && v.motivo).toMatch(/portao_pedir\('telas'\)/);

		const confirmado = estadoDe([...TRATAMENTO_APROVADO, {tipo: 'portao_pedido', fase: 'telas', resumo: 'no ar?', por: agente}, {tipo: 'portao_aprovado', pedido: 7}]);
		expect(podeUsar(confirmado, 'tela_capturar')).toEqual({ok: true});

		const emNarracao = estadoDe([...ATE_A_PROVA, {tipo: 'fase_concluida', fase: 'prova'}]);
		expect(podeUsar(emNarracao, 'narracao_estimar')).toEqual({ok: true});
		recusado(podeUsar(emNarracao, 'narracao_gerar'));
	});

	it('portao_pedir: só em fase com portão, que já chegou, e sem pedido pendente', () => {
		expect(podeUsar(noTratamento, 'portao_pedir', {fase: 'tratamento'})).toEqual({ok: true});
		expect(podeUsar(noPedido, 'portao_pedir', {fase: 'pedido'})).toMatchObject({ok: false}); // a ferramenta nem existe nessa fase
		expect(podeUsar(noTratamento, 'portao_pedir', {fase: 'prova'})).toMatchObject({ok: false, motivo: expect.stringMatching(/ainda não chegou/)});

		const pendente = estadoDe([...ATE_O_TRATAMENTO, {tipo: 'portao_pedido', fase: 'tratamento', resumo: 'x', por: agente}]);
		expect(podeUsar(pendente, 'portao_pedir', {fase: 'tratamento'})).toMatchObject({ok: false, motivo: expect.stringMatching(/pendente \(seq 5\)/)});
	});

	it('fase_concluir: só a fase atual e nunca a que fecha por aprovação', () => {
		const emMaterial = estadoDe(ATE_O_TRATAMENTO.slice(0, 3));
		expect(podeUsar(emMaterial, 'fase_concluir', {fase: 'material'})).toEqual({ok: true});
		expect(podeUsar(emMaterial, 'fase_concluir', {fase: 'pasta'})).toMatchObject({ok: false, motivo: expect.stringMatching(/Só a fase atual/)});
		expect(podeUsar(noTratamento, 'fase_concluir', {fase: 'tratamento'})).toMatchObject({ok: false});
	});

	it('aprovação vencida só avisa: nada é recusado por causa dela', () => {
		const e = comTratamentoVencido;
		for (const f of NOMES_FERRAMENTA) {
			const naFase = podeUsar(aposTratamento, f);
			expect(podeUsar(e, f)).toEqual(naFase); // vencido ou aprovado, a mesma resposta
		}
	});

	it('cada fase tem pelo menos uma ferramenta que a conduz', () => {
		for (const fase of ORDEM_DAS_FASES) {
			const e = {...(aposTratamento as Exclude<VideoEstado, Legado>), fase: fase as Fase};
			expect(NOMES_FERRAMENTA.some((f) => podeUsar(e, f).ok)).toBe(true);
		}
	});
});

describe('podeEditar', () => {
	const cenas = 'src/videos/x/Video.tsx';

	it.each([
		['o molde, qualquer arquivo', 'src/videos/_modelo/Video.tsx'],
		['o molde, a pasta', 'src/videos/_modelo'],
		['o molde com ./ e ..', './src/videos/x/../_modelo/timeline.json'],
		['o histórico', 'src/videos/x/historico.jsonl'],
		['o andamento', 'src/videos/x/ANDAMENTO.md'],
		['a trava', 'src/videos/x/.trava'],
		['a cópia do que foi aprovado', 'src/videos/x/.aprovados/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'],
		['caminho absoluto', '/etc/passwd'],
		['caminho fora do repositório', '../fora/x.ts'],
	])('nunca: %s', (_nome, caminho) => {
		for (const e of [naProva, aposTratamento]) recusado(podeEditar(e, caminho));
	});

	it('cenas .tsx só depois do tratamento aprovado', () => {
		const antes = podeEditar(noTratamento, cenas);
		expect(antes.ok === false && antes.motivo).toMatch(/aprovar|aprovação/);
		expect(podeEditar(aposTratamento, cenas)).toEqual({ok: true});
		expect(podeEditar(aposTratamento, 'src/videos/x/sub/Cena.tsx')).toEqual({ok: true});
	});

	it('tratamento vencido não bloqueia a cena: avisa', () => {
		expect(podeEditar(comTratamentoVencido, cenas)).toMatchObject({ok: true, aviso: expect.stringMatching(/mudou desde que foi aprovado/)});
	});

	it('cena de outro vídeo não é desta sessão', () => {
		expect(podeEditar(aposTratamento, 'src/videos/outro/Video.tsx')).toMatchObject({ok: false, motivo: expect.stringMatching(/outro vídeo/)});
	});

	it('kit, marcas e núcleo: permitido, com o aviso de rodar tipos e a folha do exemplo', () => {
		for (const c of ['src/kit/skia.tsx', 'src/brands/index.ts', 'src/core/Cena.tsx']) {
			const v = podeEditar(noTratamento, c);
			expect(v).toMatchObject({ok: true, aviso: expect.stringMatching(/bun run tipos.*exemplo-validacao/)});
		}
	});

	it('o resto é livre: tratamento, timeline, narração, roteiro', () => {
		for (const c of ['src/videos/x/tratamento.md', 'src/videos/x/timeline.json', 'src/videos/x/narracao.json', 'public/x/tela.png']) {
			expect(podeEditar(noPedido, c)).toEqual({ok: true});
		}
	});

	it('vídeo legado: nada, nem o kit', () => {
		for (const c of ['src/videos/x/tratamento.md', cenas, 'src/kit/skia.tsx']) recusado(podeEditar(legado, c));
	});
});

describe('podeRodar', () => {
	it.each([
		'bun run render x',
		'bun render x',
		'npm run render -- x',
		'scripts/render.sh x',
		'./scripts/render.sh x',
		'bash scripts/render.sh x',
		'bunx remotion render Video out/x.mp4',
		'bun run narrar x',
		'PLAN_ONLY=1 bun run narrar x',
		'node scripts/narrar.mjs x',
		'bun run conferir x',
		'node scripts/conferir.mjs x',
		'bun run audio x',
		'uv run --quiet scripts/audio.py x',
		'curl -X POST https://generativelanguage.googleapis.com/v1beta/interactions -d @x.json',
		'cd /repo && bun run render x',
		'echo pronto; bun run narrar x',
		'bun run tipos | bun run conferir x',
	])('recusa: %s', (comando) => {
		const v = podeRodar(naProva, comando);
		expect(v.ok).toBe(false);
		expect(v.ok === false && v.motivo).toMatch(/Use a ferramenta/);
	});

	it('o motivo aponta a ferramenta certa', () => {
		const motivo = (c: string) => {
			const v = podeRodar(naProva, c);
			return v.ok ? '' : v.motivo;
		};
		expect(motivo('bun run render x')).toMatch(/ferramenta render:/);
		expect(motivo('bun run narrar x')).toMatch(/narracao_gerar/);
		expect(motivo('bun run audio x')).toMatch(/ferramenta conferir:/);
		expect(motivo('curl https://generativelanguage.googleapis.com/v1beta/interactions')).toMatch(/narracao_estimar/);
	});

	it.each([
		'bun run voz x',
		'bun voz x --so-custo',
		'npm run voz -- x',
		'pnpm voz x',
		'node scripts/voz.mjs x',
		'bun scripts/voz.mjs x',
		'bunx node scripts/voz.mjs x',
		'npx node ./scripts/voz.mjs x',
		'scripts/voz.mjs x',
		'./scripts/voz.mjs --listar-vozes',
		'cd /repo && GEMINI_API_KEY_FILE=/tmp/k node /repo/scripts/voz.mjs x',
		// Os desvios que a tokenização deixava passar (segunda revisão, 04/12/2026).
		"sh -c 'node scripts/voz.mjs x'",
		'env X=1 node scripts/voz.mjs x',
		'cd scripts && ./voz.mjs x',
		'node "scripts/voz.mjs" x',
		'/usr/bin/node scripts/voz.mjs x',
		"bash -lc 'bun run voz x'",
	])('recusa gerar voz pelo bash: %s', (comando) => {
		const v = podeRodar(naProva, comando);
		expect(v.ok === false && v.motivo).toMatch(/narracao_estimar.*narracao_gerar|narracao_gerar.*narracao_estimar/);
	});

	it.each(['bun run harness liberar x abc123', 'bun harness/cli/index.ts liberar x abc --sim', "sh -c 'bun harness/cli/index.ts liberar x abc'", 'env A=1 bun run harness liberar x abc'])('recusa liberar geração pelo bash: %s', (comando) => {
		const v = podeRodar(naProva, comando);
		expect(v.ok === false && v.motivo).toMatch(/decisão do humano/);
	});

	it.each([
		'bun run harness aprovar x 6',
		'echo s | bun harness/cli/index.ts aprovar x 6',
		'cd /repo && bun run harness aprovar x 6',
		"sh -c 'bun run harness aprovar x 6'",
	])('recusa aprovar pelo bash: %s', (comando) => {
		const v = podeRodar(naProva, comando);
		expect(v.ok === false && v.motivo).toMatch(/Quem aprova é você/);
	});

	it.each(['rg -n liberar harness/core', 'git log --oneline', 'bun run tipos', 'cat harness/cli/index.ts | grep aprovar'])('deixa passar o que só cita as palavras: %s', (comando) => {
		expect(podeRodar(naProva, comando).ok).toBe(true);
	});

	it.each([
		`echo '{"tipo":"portao_aprovado"}' >> src/videos/x/historico.jsonl`,
		'sed -i s/a/b/ src/videos/x/historico.jsonl',
		'cp /tmp/h src/videos/x/historico.jsonl',
		'rm src/videos/x/.trava',
		'echo velho > src/videos/x/.aprovados/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
		'rm -r src/videos/x/.aprovados',
		'echo oi > src/videos/x/ANDAMENTO.md',
	])('recusa mexer nos arquivos do core pelo bash: %s', (comando) => {
		const v = podeRodar(naProva, comando);
		expect(v.ok === false && v.motivo).toMatch(/são do core/);
	});

	it.each([
		'bun run tipos',
		'bun run harness estado x',
		'bun run folha exemplo-validacao 5 90 160',
		'bun run render-x', // outro script: o casamento é por palavra, não por pedaço
		'ls out/',
		'cat scripts/render.sh',
		'grep -r conferir src/',
		'git status && bun run tipos',
		'curl https://example.com/api',
		'bun run dev',
		'cat scripts/voz.mjs',
		'bun run vozes', // outro script
	])('deixa passar: %s', (comando) => {
		expect(podeRodar(naProva, comando)).toEqual({ok: true});
	});
});

describe('fase_concluir nas fases que abrem com confirmação ou custo', () => {
	const pedidoDeTelas: Passo = {tipo: 'portao_pedido', fase: 'telas', resumo: 'no ar?', por: agente};

	it('telas só conclui depois da confirmação', () => {
		const semConfirmar = estadoDe([...TRATAMENTO_APROVADO, pedidoDeTelas]);
		const v = podeUsar(semConfirmar, 'fase_concluir', {fase: 'telas'});
		expect(v.ok === false && v.motivo).toMatch(/só conclui depois.*confirmado.*portao_pedir\('telas'\)/);
		const confirmada = estadoDe([...TRATAMENTO_APROVADO, pedidoDeTelas, {tipo: 'portao_aprovado', pedido: 7}]);
		expect(podeUsar(confirmada, 'fase_concluir', {fase: 'telas'})).toEqual({ok: true});
	});

	it('narração só conclui depois do custo aprovado', () => {
		const prova: Passo[] = [...ATE_A_PROVA, {tipo: 'portao_pedido', fase: 'prova', resumo: 'p', artefato: {caminho: 'out/x.mp4', hash: 'b'}, por: agente}, {tipo: 'portao_aprovado', pedido: 10}];
		const custo: Passo = {tipo: 'portao_pedido', fase: 'narracao', resumo: 'custo', custo: {servico: 'gemini', dolares: 1}, por: agente};
		const v = podeUsar(estadoDe([...prova, custo]), 'fase_concluir', {fase: 'narracao'});
		expect(v.ok === false && v.motivo).toMatch(/aprovado \(o custo\)/);
		expect(podeUsar(estadoDe([...prova, custo, {tipo: 'portao_aprovado', pedido: 12}]), 'fase_concluir', {fase: 'narracao'})).toEqual({ok: true});
	});

	it('vídeo sem narração conclui a fase narração sem custo a aprovar', () => {
		const semVoz: Passo = {tipo: 'briefing_atualizado', campos: {narracao: false}, por: agente};
		const prova: Passo[] = [...ATE_A_PROVA, semVoz, {tipo: 'portao_pedido', fase: 'prova', resumo: 'p', artefato: {caminho: 'out/x.mp4', hash: 'b'}, por: agente}, {tipo: 'portao_aprovado', pedido: 11}];
		expect(podeUsar(estadoDe(prova), 'fase_concluir', {fase: 'narracao'})).toEqual({ok: true});
	});
});

describe('a chave da Gemini API', () => {
	it('mora fora do repositório, em ~/.config/video-harness', () => {
		expect(arquivoDaChave()).toBe(`${homedir()}/.config/video-harness/gemini.key`);
		expect(diretorioDaChave()).toBe(`${homedir()}/.config/video-harness`);
	});

	it.each([
		['o caminho absoluto', () => arquivoDaChave()],
		['com ~', () => '~/.config/video-harness/gemini.key'],
		['com $HOME', () => '$HOME/.config/video-harness/gemini.key'],
		['com ${HOME}', () => '${HOME}/.config/video-harness/gemini.key'],
		['com @ na frente', () => `@${arquivoDaChave()}`],
		['com ..', () => `${homedir()}/.config/outra/../video-harness/gemini.key`],
		['relativo ao cwd', () => '../../../.config/video-harness/gemini.key'],
		['a pasta', () => diretorioDaChave()],
		['outro arquivo da pasta', () => `${diretorioDaChave()}/outro.txt`],
	])('podeLer recusa %s', (_nome, caminho) => {
		for (const e of [naProva, legado]) {
			const v = podeLer(e, caminho(), `${homedir()}/projeto/sub/dir`);
			expect(v.ok === false && v.motivo).toMatch(/chave da Gemini API.*narracao_gerar/);
		}
	});

	it.each(['src/videos/x/narracao.json', '~/.config/outra-coisa/x', '/etc/hosts', `${homedir()}/.config/video-harnessx/y`])('podeLer deixa ler %s', (caminho) => {
		expect(podeLer(naProva, caminho, process.cwd())).toEqual({ok: true});
	});

	it.each([
		'cat ~/.config/video-harness/gemini.key',
		'cd ~/.config && cat video-harness/*',
		'echo $(cat /home/x/.config/video-harness/gemini.key)',
		'cp gemini.key /tmp/x',
		'grep -r . ~/.config/Video-Harness',
	])('podeRodar recusa: %s', (comando) => {
		for (const e of [naProva, legado]) {
			const v = podeRodar(e, comando);
			expect(v.ok === false && v.motivo).toMatch(/chave da Gemini API/);
		}
	});
});

describe('o login do produto (produto.json)', () => {
	it.each([
		['o caminho absoluto', () => `${diretorioDaChave()}/produto.json`],
		['com ~', () => '~/.config/video-harness/produto.json'],
		['com $HOME', () => '$HOME/.config/video-harness/produto.json'],
		['com @ na frente', () => `@${diretorioDaChave()}/produto.json`],
		['com ..', () => `${homedir()}/.config/outra/../video-harness/produto.json`],
		['relativo ao cwd', () => '../../../.config/video-harness/produto.json'],
	])('podeLer recusa %s, para qualquer sessão', (_nome, caminho) => {
		for (const e of [naProva, legado]) {
			for (const autor of [agente, revisor, humano, undefined]) {
				const v = podeLer(e, caminho(), `${homedir()}/projeto/sub/dir`, autor);
				expect(v.ok === false && v.motivo).toMatch(/produto\.json/);
			}
		}
	});

	it.each([
		'cat ~/.config/video-harness/produto.json',
		'cat $HOME/.config/video-harness/produto.json | jq .produtos',
		'jq -r .produtos.agrotrace.senha produto.json',
		'cp produto.json /tmp/x',
		'node -e "console.log(require(\'fs\').readFileSync(\'/home/x/.config/video-harness/produto.json\'))"',
		'cd ~/.config && cat video-harness/*',
	])('podeRodar recusa: %s', (comando) => {
		for (const e of [naProva, legado]) {
			const v = podeRodar(e, comando);
			expect(v.ok === false && v.motivo).toMatch(/produto\.json/);
		}
	});

	it('write e edit não alcançam um arquivo fora do repositório', () => {
		for (const caminho of ['../../../.config/video-harness/produto.json', `${diretorioDaChave()}/produto.json`]) {
			expect(podeEditar(naProva, caminho).ok).toBe(false);
		}
	});
});

describe('podeAnexar', () => {
	it('recusa portao_aprovado de agente e aceita o do humano e qualquer outro evento do agente', () => {
		expect(podeAnexar({tipo: 'portao_aprovado', por: agente}).ok).toBe(false);
		expect(podeAnexar({tipo: 'portao_aprovado', por: humano})).toEqual({ok: true});
		expect(podeAnexar({tipo: 'portao_pedido', por: agente})).toEqual({ok: true});
		expect(podeAnexar({tipo: 'mudanca_pedida', por: agente})).toEqual({ok: true});
	});
});

describe('papéis nas regras', () => {
	const noCompleto = estadoDe(ATE_O_COMPLETO);

	it('revisao_registrar é só do revisor, e revisao_pedir só de quem não tem papel', () => {
		expect(podeUsar(naProva, 'revisao_registrar', {}, revisor)).toEqual({ok: true});
		for (const autor of [agente, humano, undefined]) expect(podeUsar(naProva, 'revisao_registrar', {}, autor)).toMatchObject({ok: false});
		expect(podeUsar(naProva, 'revisao_pedir', {}, agente)).toEqual({ok: true});
		expect(podeUsar(naProva, 'revisao_pedir', {}, humano)).toEqual({ok: true});
		expect(podeUsar(naProva, 'revisao_pedir', {}, revisor)).toMatchObject({ok: false});
	});

	it('as duas só existem nas fases prova e completo', () => {
		for (const f of ['revisao_pedir', 'revisao_registrar'] as const) {
			expect(podeUsar(noTratamento, f, {}, f === 'revisao_pedir' ? agente : revisor)).toMatchObject({ok: false, motivo: expect.stringMatching(/fases prova, completo/)});
		}
	});

	it('portao_pedir("completo") exige a revisão do render completo vigente', () => {
		const render: Passo = {tipo: 'render_feito', alcance: 'completo', artefato: {caminho: 'out/x-narrado.mp4', hash: 'a'}, por: agente}; // 15
		const item: Passo = {tipo: 'item_publicado', item: 'render-15', tipoItem: 'render', titulo: 'r', artefatos: [], sessao: 's1', por: agente}; // 16
		const revisao: Passo = {tipo: 'item_publicado', item: 'revisao-15', tipoItem: 'revisao', titulo: 'rev', artefatos: [], sessao: 'rev-1', revisao: {render: 15, veredito: 'entregar'}, por: revisor}; // 17
		const pedir = (passos: Passo[]) => podeUsar(estadoDe([...ATE_O_COMPLETO, ...passos]), 'portao_pedir', {fase: 'completo'}, agente);
		expect(podeUsar(noCompleto, 'portao_pedir', {fase: 'completo'}, agente)).toMatchObject({ok: false, motivo: expect.stringMatching(/Ainda não há render completo/)});
		expect(pedir([render, item])).toMatchObject({ok: false, motivo: expect.stringMatching(/revisao_pedir/)});
		expect(pedir([render, item, revisao])).toEqual({ok: true});
		expect(pedir([render, item, revisao, render])).toMatchObject({ok: false});
	});

	it('uma sessão com papel não lê o histórico nem o andamento do vídeo; quem constrói lê (a rede de leitura é só do contexto limpo)', () => {
		for (const arquivo of ['src/videos/x/historico.jsonl', '/repo/src/videos/x/ANDAMENTO.md', 'src/videos/x/README.md', 'src/videos/x/.trava']) {
			expect(podeLer(naProva, arquivo, '/repo', revisor), arquivo).toMatchObject({ok: false, motivo: expect.stringMatching(/contexto limpo/)});
			expect(podeLer(naProva, arquivo, '/repo', agente), arquivo).toEqual({ok: true});
		}
		expect(podeLer(naProva, 'src/videos/x/tratamento.md', '/repo', revisor)).toEqual({ok: true});
		expect(podeLer(naProva, 'out/folha-x.jpg', '/repo', revisor)).toEqual({ok: true});
	});
});
