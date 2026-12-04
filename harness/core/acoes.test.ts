import {afterEach, describe, expect, it} from 'vitest';
import {conferir, ErroDeAcao, executorReal, folha, novo, render} from './acoes';
import {escrever, executorFalso, limparRaizes, raizDeTeste} from './fixtures';

afterEach(limparRaizes);

const amb = (raiz: string, executar: ReturnType<typeof executorFalso>) => ({raiz, executar});

describe('novo', () => {
	it('chama bun run novo com as opções, e só com as que vieram', async () => {
		const raiz = raizDeTeste('x');
		const fake = executorFalso(() => ({stdout: 'Vídeo criado'}));
		await novo(amb(raiz, fake), {slug: 'meu-video', marca: 'pectrace', titulo: 'Um título', vertical: true});
		await novo(amb(raiz, fake), {slug: 'outro'});
		expect(fake.chamadas).toEqual([
			{comando: 'bun', args: ['run', 'novo', 'meu-video', '--marca', 'pectrace', '--titulo', 'Um título', '--vertical']},
			{comando: 'bun', args: ['run', 'novo', 'outro']},
		]);
	});

	it('estilo e narração: só vão quando a pessoa mudou o padrão (--estilo luz, --sem-narracao)', async () => {
		const raiz = raizDeTeste('x');
		const fake = executorFalso(() => ({stdout: 'Vídeo criado'}));
		await novo(amb(raiz, fake), {slug: 'reel', marca: 'agrotrace', estilo: 'luz', vertical: true, narracao: false});
		await novo(amb(raiz, fake), {slug: 'padrao', estilo: 'papel', vertical: false, narracao: true});
		expect(fake.chamadas).toEqual([
			{comando: 'bun', args: ['run', 'novo', 'reel', '--marca', 'agrotrace', '--estilo', 'luz', '--vertical', '--sem-narracao']},
			{comando: 'bun', args: ['run', 'novo', 'padrao', '--estilo', 'papel']},
		]);
	});

	it('script que falha vira ErroDeAcao com o fim do stderr', async () => {
		const fake = executorFalso(() => ({codigo: 1, stderr: 'Já existe: src/videos/x'}));
		await expect(novo(amb(raizDeTeste('x'), fake), {slug: 'x'})).rejects.toThrow(/bun run novo x falhou \(código 1\):\nJá existe/);
	});
});

describe('render', () => {
	it('prova: só bun run render, e confere que o mp4 existe', async () => {
		const raiz = raizDeTeste('x');
		const fake = executorFalso((c, cwd) => {
			if (c.args[1] === 'render') escrever(cwd, 'out/x.mp4', 'mp4');
		});
		expect(await render(amb(raiz, fake), 'x', 'prova')).toEqual({arquivo: 'out/x.mp4'});
		expect(fake.chamadas.map((c) => c.args)).toEqual([['run', 'render', 'x']]);
	});

	it('completo: render e depois narrar, e o arquivo é o -narrado', async () => {
		const raiz = raizDeTeste('x');
		const fake = executorFalso((c, cwd) => {
			if (c.args[1] === 'narrar') escrever(cwd, 'out/x-narrado.mp4', 'mp4');
		});
		expect(await render(amb(raiz, fake), 'x', 'completo')).toEqual({arquivo: 'out/x-narrado.mp4'});
		expect(fake.chamadas.map((c) => c.args)).toEqual([['run', 'render', 'x'], ['run', 'narrar', 'x']]);
	});

	it('completo sem voz: só o render, e o arquivo é o simples', async () => {
		const raiz = raizDeTeste('x');
		const fake = executorFalso((c, cwd) => {
			if (c.args[1] === 'render') escrever(cwd, 'out/x.mp4', 'mp4');
		});
		expect(await render(amb(raiz, fake), 'x', 'completo', false)).toEqual({arquivo: 'out/x.mp4'});
		expect(fake.chamadas.map((c) => c.args)).toEqual([['run', 'render', 'x']]);
	});

	it('script que termina sem deixar o arquivo é um erro, não um sucesso', async () => {
		await expect(render(amb(raizDeTeste('x'), executorFalso()), 'x', 'prova')).rejects.toThrow(/out\/x.mp4 não existe/);
	});
});

describe('folha', () => {
	const fake = (raiz: string) =>
		executorFalso((_c, cwd) => {
			escrever(cwd, 'out/folha-x.jpg', 'jpg');
		});

	it('tempos viram argumentos; marcos viram --marcos e os nomes', async () => {
		const raiz = raizDeTeste('x');
		const f = fake(raiz);
		await folha(amb(raiz, f), 'x', {tempos: [5, 22.5]});
		await folha(amb(raiz, f), 'x', {marcos: ['escreve', 'logo']});
		await folha(amb(raiz, f), 'x', {marcos: []});
		expect(f.chamadas.map((c) => c.args)).toEqual([
			['run', 'folha', 'x', '5', '22.5'],
			['run', 'folha', 'x', '--marcos', 'escreve', 'logo'],
			['run', 'folha', 'x', '--marcos'],
		]);
	});
});

describe('conferir', () => {
	const achado = (origem: 'conferir' | 'audio', tipo: string, em: number) => ({id: `${tipo}@${em.toFixed(2)}`, origem, tipo, em, texto: `um ${tipo}`});
	const relConferir = {
		arquivo: 'out/x.mp4',
		imagem: {largura: 1920, altura: 1080, fps: 30, quadros: 560, duracao: 18.667, quadrosDaTimeline: 560},
		som: {lufs: -14.2, picoReal: -1.7, lra: 2.2},
		parados: {total: 1, segundos: 1, porcento: 5},
		achados: [achado('conferir', 'parado', 0)],
	};
	const relAudio = {trilha: 'public/x/trilha.wav', duracao: 18.6, duracaoDoVideo: 18.6, bpm: 90, beat: 20, curva: [{de: 0, marco: '(início)', dbAbaixoDoTopo: -3}], marcos: [{marco: 'a', em: 1, quadros: 0.3, nota: ''}], somAtrasado: [], semSom: ['b'], achados: [achado('audio', 'sem_som', 4.13)]};

	it('roda conferir e audio com --json, fixa o mp4 e interpreta os relatórios', async () => {
		const fake = executorFalso((c) => ({stdout: JSON.stringify(c.args[1] === 'conferir' ? relConferir : relAudio)}));
		const r = await conferir(amb(raizDeTeste('x'), fake), 'x', 'out/x.mp4');
		expect(fake.chamadas.map((c) => c.args)).toEqual([
			['run', 'conferir', 'x', '--mp4', 'out/x.mp4', '--json'],
			['run', 'audio', 'x', '--json'],
		]);
		expect(r.conferir.achados[0]!.id).toBe('parado@0.00');
		expect(r.audio.achados[0]!.id).toBe('sem_som@4.13');
	});

	it('o script que falha deixa {"erro"} no stdout: a mensagem dele chega', async () => {
		const fake = executorFalso(() => ({codigo: 1, stdout: '{"erro":"Não achei o MP4 de \\"x\\" em out/."}'}));
		await expect(conferir(amb(raizDeTeste('x'), fake), 'x')).rejects.toThrow(/bun run conferir: Não achei o MP4/);
	});

	it('saída que não é JSON é um erro claro', async () => {
		await expect(conferir(amb(raizDeTeste('x'), executorFalso(() => ({stdout: 'lixo'}))), 'x')).rejects.toThrow(/não devolveu JSON/);
	});

	it('JSON fora do esquema é recusado na fronteira, dizendo onde', async () => {
		const quebrado = {...relConferir, achados: [{id: 'a', origem: 'outra', tipo: 't', em: 0, texto: 'x'}]};
		const fake = executorFalso(() => ({stdout: JSON.stringify(quebrado)}));
		await expect(conferir(amb(raizDeTeste('x'), fake), 'x')).rejects.toThrow(/saída de bun run conferir --json: \/achados\/0\/origem/);
	});
});

describe('executorReal', () => {
	it('roda um comando de verdade, devolve stdout, stderr e o código, e avisa cada linha', async () => {
		const linhas: string[] = [];
		const r = await executorReal('node', ['-e', 'console.log("a\\nb"); console.error("c"); process.exit(3)'], {cwd: process.cwd(), aoEscrever: (l) => linhas.push(l)});
		expect(r).toEqual({codigo: 3, stdout: 'a\nb\n', stderr: 'c\n'});
		expect(linhas.sort()).toEqual(['a', 'b', 'c']);
	});

	it('o sinal aborta o comando', async () => {
		const c = new AbortController();
		const p = executorReal('node', ['-e', 'setTimeout(() => {}, 5000)'], {cwd: process.cwd(), sinal: c.signal});
		c.abort();
		await expect(p).rejects.toThrow();
	});
});

it('ErroDeAcao é distinguível', () => {
	expect(new ErroDeAcao('x').name).toBe('ErroDeAcao');
});
