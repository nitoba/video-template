import {describe, expect, it} from 'vitest';
import {montarCenario} from '../dados/telas';
import {criarComandos, type Comandos} from './comandos';
import {COMANDOS_DO_COMPOSER, itensDoMenuDeComandos, rotearTexto, type ContextoDoComando} from './comandos-do-composer';
import {metaDaSessao, paradasPendentesDe, sessaoAtivaDe} from './derivados';
import {opcaoPadraoDeMeta, opcoesDeMeta, type OpcaoDeMeta} from './metas';

const metaPossivel: OpcaoDeMeta = {id: 'proximo_portao', rotulo: 'Até o próximo portão', detalhe: '', condicao: {tipo: 'proximo_portao'}};

/** Um `Comandos` que só anota o que foi chamado: o registro tem de falar por ele, nunca por `enviar` (texto para o pi). */
function gravador() {
	const chamadas: string[] = [];
	const comandos = {
		aprovar: (slug: string, pedido: number) => chamadas.push(`aprovar ${slug} ${pedido}`),
		pedirRevisao: (slug: string, modelo?: {provedor: string; id: string}) => chamadas.push(`pedirRevisao ${slug}${modelo ? ` ${modelo.provedor}/${modelo.id}` : ''}`),
		definirMeta: (slug: string, condicao: unknown) => chamadas.push(`definirMeta ${slug} ${JSON.stringify(condicao)}`),
		enviar: (slug: string, texto: string) => chamadas.push(`enviar ${slug} ${texto}`),
	} as unknown as Comandos;
	return {chamadas, comandos};
}

function contexto(parcial: Partial<ContextoDoComando> = {}, g = gravador()) {
	const mostrados: number[] = [];
	const c: ContextoDoComando = {slug: 'v', fase: 'prova', pedidoPendente: 7, meta: metaPossivel, comandos: g.comandos, mostrarEstado: () => mostrados.push(1), ...parcial};
	return {c, g, mostrados};
}

describe('registro dos comandos do composer', () => {
	it('/aprovar aprova a parada pendente, /revisar pede a revisão e /estado mostra o andamento, e nenhum vira texto para o pi', () => {
		const {c, g, mostrados} = contexto();
		expect(rotearTexto('/aprovar', c)).toEqual({tipo: 'comando'});
		expect(rotearTexto('/revisar', c)).toEqual({tipo: 'comando'});
		expect(rotearTexto('/estado', c)).toEqual({tipo: 'comando'});
		expect(g.chamadas).toEqual(['aprovar v 7', 'pedirRevisao v']);
		expect(mostrados).toHaveLength(1);
	});

	it('/revisar com o modelo (como no pi) pede a revisão com ele, pela ação da ponte; um argumento que não é provedor/id é recusado', () => {
		const {c, g} = contexto();
		expect(rotearTexto('/revisar openai/gpt-5', c)).toEqual({tipo: 'comando'});
		expect(rotearTexto('  /Revisar   anthropic/claude-opus-5-5  ', c)).toEqual({tipo: 'comando'});
		expect(rotearTexto('/revisar olha a abertura', c)).toMatchObject({tipo: 'recusado', motivo: expect.stringMatching(/provedor\/id/)});
		expect(g.chamadas).toEqual(['pedirRevisao v openai/gpt-5', 'pedirRevisao v anthropic/claude-opus-5-5']);
	});

	it('nenhum comando do registro vai ao pi como texto, nem com argumento: o que ele não aceita é recusado com o motivo', () => {
		const {c, g, mostrados} = contexto();
		for (const texto of ['/aprovar 7', '/estado agora', '/meta até o fim', '/aprovar\n8']) {
			expect(rotearTexto(texto, c), texto).toMatchObject({tipo: 'recusado', motivo: expect.stringMatching(/não leva argumento/)});
		}
		expect(rotearTexto('/video continuar x', c)).toMatchObject({tipo: 'recusado', motivo: expect.stringMatching(/lateral/)});
		expect(g.chamadas).toEqual([]);
		expect(mostrados).toEqual([]);
		// o que não é comando do registro segue como conversa
		expect(rotearTexto('/revisarx', c)).toEqual({tipo: 'texto'});
		expect(rotearTexto('revisar o vídeo', c)).toEqual({tipo: 'texto'});
	});

	it('/meta define a meta padrão (até o próximo portão) pela ação da ponte; sem como definir, é recusado com o motivo da meta', () => {
		const {c, g} = contexto();
		expect(rotearTexto('/meta', c)).toEqual({tipo: 'comando'});
		expect(g.chamadas).toEqual(['definirMeta v {"tipo":"proximo_portao"}']);
		const sem = contexto({meta: {id: 'proximo_portao', rotulo: 'Até o próximo portão', detalhe: 'Comece a conversa com o pi.', indisponivel: 'Comece a conversa com o pi.'}});
		expect(rotearTexto('/meta', sem.c)).toEqual({tipo: 'recusado', motivo: 'Comece a conversa com o pi.'});
		expect(sem.g.chamadas).toEqual([]);
	});

	it('aceita espaços e caixa alta em volta do comando, que é o que o menu deixa no campo ("/revisar ")', () => {
		const {c, g} = contexto();
		expect(rotearTexto('  /Revisar \n', c)).toEqual({tipo: 'comando'});
		expect(g.chamadas).toEqual(['pedirRevisao v']);
	});

	it('o que não está no registro é conversa: comando desconhecido e texto comum', () => {
		const {c, g} = contexto();
		for (const t of ['/resumir', 'aprovar', 'oi, pode /revisar?', '/']) expect(rotearTexto(t, c), t).toEqual({tipo: 'texto'});
		expect(g.chamadas).toEqual([]);
	});

	it('um comando que não vale agora é recusado e não vai a lugar nenhum, nem como texto', () => {
		const semParada = contexto({pedidoPendente: undefined});
		expect(rotearTexto('/aprovar', semParada.c)).toEqual({tipo: 'recusado', motivo: 'Não há parada esperando você.'});
		const naFaseDoTratamento = contexto({fase: 'tratamento'});
		expect(rotearTexto('/revisar', naFaseDoTratamento.c)).toEqual({tipo: 'recusado', motivo: 'A revisão só existe nas fases prova e completo.'});
		const semFase = contexto({fase: undefined});
		expect(rotearTexto('/revisar', semFase.c)).toMatchObject({tipo: 'recusado'});
		expect([...semParada.g.chamadas, ...naFaseDoTratamento.g.chamadas, ...semFase.g.chamadas]).toEqual([]);
	});

	it('o menu é derivado do registro e só oferece o que vale', () => {
		expect(itensDoMenuDeComandos(contexto().c).map((i) => i.rotulo)).toEqual(['/aprovar', '/revisar', '/estado', '/meta']);
		expect(itensDoMenuDeComandos(contexto({pedidoPendente: undefined, fase: 'pedido'}).c).map((i) => i.rotulo)).toEqual(['/estado', '/meta']);
		expect(itensDoMenuDeComandos(contexto({pedidoPendente: undefined, fase: 'pedido', meta: {id: 'proximo_portao', rotulo: 'Até o próximo portão', detalhe: 'x', indisponivel: 'x'}}).c).map((i) => i.rotulo)).toEqual(['/estado']);
		expect(new Set(COMANDOS_DO_COMPOSER.map((x) => x.rotulo)).size).toBe(COMANDOS_DO_COMPOSER.length);
		for (const x of COMANDOS_DO_COMPOSER) expect(x.rotulo).toBe(`/${x.id}`);
	});
});

describe('os comandos do composer sobre a ponte de roteiro', () => {
	it('/revisar abre a sessão do revisor e deixa a sessão do pi livre, com a mesma id e sem mensagem "/revisar" na conversa', async () => {
		const cenario = await montarCenario('padrao');
		const {store, slug} = cenario;
		const comandos = criarComandos(cenario.ponte, store);
		const antes = sessaoAtivaDe(store.ler().abertos[slug]);
		expect(antes?.turno).toBeNull();

		const c: ContextoDoComando = {slug, fase: store.ler().abertos[slug]!.estado!.fase, pedidoPendente: undefined, meta: metaPossivel, comandos, mostrarEstado() {}};
		expect(rotearTexto('/revisar', c)).toEqual({tipo: 'comando'});
		await cenario.agir({tipo: 'listar'}, 600);

		const video = () => store.ler().abertos[slug]!;
		const papel = Object.values(video().sessoes).find((s) => s.papel === 'revisor');
		expect(papel).toMatchObject({viva: true, turno: {papel: 'revisor'}});
		expect(video().sessaoAtiva).toBe(antes!.id);
		expect(sessaoAtivaDe(video())).toMatchObject({id: antes!.id, turno: null, viva: true});

		await cenario.agir({tipo: 'listar'}, 5000);
		expect(Object.values(video().sessoes).find((s) => s.papel === 'revisor')).toMatchObject({viva: false, turno: null});
		const conversa = sessaoAtivaDe(video())!.blocos;
		expect(conversa.filter((b) => b.tipo === 'usuario' && b.texto.includes('/revisar'))).toEqual([]);
		expect(conversa).toEqual(antes!.blocos);

		// Livre de verdade: a próxima mensagem para o pi abre um turno e ele termina.
		comandos.enviar(slug, 'Anota isto.', 'agora');
		await cenario.agir({tipo: 'listar'}, 100);
		expect(sessaoAtivaDe(video())!.turno).not.toBeNull();
		await cenario.agir({tipo: 'listar'}, 60_000);
		expect(sessaoAtivaDe(video())!.turno).toBeNull();
	});

	it('/aprovar aprova a parada pendente do vídeo pela ação da ponte', async () => {
		const cenario = await montarCenario('padrao');
		const {store, slug} = cenario;
		const comandos = criarComandos(cenario.ponte, store);
		const pendentes = () => paradasPendentesDe(store.ler().abertos[slug]);
		expect(pendentes()).toHaveLength(1);
		const c: ContextoDoComando = {slug, fase: 'prova', pedidoPendente: pendentes()[0]!.pedido, meta: metaPossivel, comandos, mostrarEstado() {}};
		expect(rotearTexto('/aprovar', c)).toEqual({tipo: 'comando'});
		await cenario.agir({tipo: 'listar'}, 100);
		expect(pendentes()).toHaveLength(0);
		expect(sessaoAtivaDe(store.ler().abertos[slug])!.blocos.some((b) => b.tipo === 'usuario' && b.texto === '/aprovar')).toBe(false);
	});
});

describe('definir e cancelar a meta sobre a ponte de roteiro', () => {
	it('definirMeta grava a meta na sessão ativa (a ponte devolve o evento e o chip aparece), troca a anterior e cancelarMeta a tira', async () => {
		const cenario = await montarCenario('padrao');
		const {store, slug} = cenario;
		const comandos = criarComandos(cenario.ponte, store);
		const meta = () => metaDaSessao(store.ler().abertos[slug]);
		expect(meta()).toBeUndefined();

		comandos.definirMeta(slug, {tipo: 'conferencia_limpa'});
		await cenario.agir({tipo: 'listar'}, 100);
		expect(meta()).toEqual({tipo: 'conferencia_limpa'});

		comandos.definirMeta(slug, {tipo: 'comentarios_resolvidos', item: 'prova-31'});
		await cenario.agir({tipo: 'listar'}, 100);
		expect(meta()).toEqual({tipo: 'comentarios_resolvidos', item: 'prova-31'});

		comandos.cancelarMeta(slug);
		await cenario.agir({tipo: 'listar'}, 100);
		expect(meta()).toBeUndefined();
		expect(sessaoAtivaDe(store.ler().abertos[slug])!.blocos.some((b) => b.tipo === 'usuario')).toBe(false); // meta é ação da ponte, nunca mensagem ao pi
	});

	it('/meta: sem sessão do pi é recusado com o motivo; com a sessão viva (e sem parada) define até o próximo portão', async () => {
		const cenario = await montarCenario('padrao');
		const {store} = cenario;
		const slug = 'reserva-de-horario';
		await cenario.agir({tipo: 'assinar', slug}, 100);
		const comandos = criarComandos(cenario.ponte, store);
		const video = () => store.ler().abertos[slug]!;
		const contextoDe = (temSessao: boolean): ContextoDoComando => ({
			slug,
			fase: video().estado!.fase,
			pedidoPendente: paradasPendentesDe(video())[0]?.pedido,
			meta: opcaoPadraoDeMeta({estado: video().estado, temSessao}),
			comandos,
			mostrarEstado() {},
		});

		expect(rotearTexto('/meta', contextoDe(false))).toEqual({tipo: 'recusado', motivo: expect.stringContaining('Comece a conversa')});
		expect(rotearTexto('/meta', contextoDe(Boolean(sessaoAtivaDe(video())?.viva)))).toEqual({tipo: 'comando'});
		await cenario.agir({tipo: 'listar'}, 100);
		expect(metaDaSessao(video())).toEqual({tipo: 'proximo_portao'});
	});

	it('/meta com uma parada esperando é recusado: o portão já cumpre a meta', async () => {
		const cenario = await montarCenario('padrao');
		const {store, slug} = cenario;
		const comandos = criarComandos(cenario.ponte, store);
		const video = store.ler().abertos[slug]!;
		const c: ContextoDoComando = {slug, fase: 'prova', pedidoPendente: paradasPendentesDe(video)[0]!.pedido, meta: opcaoPadraoDeMeta({estado: video.estado, temSessao: true}), comandos, mostrarEstado() {}};
		expect(rotearTexto('/meta', c)).toEqual({tipo: 'recusado', motivo: 'Já há uma parada esperando você: decida nela.'});
		expect(metaDaSessao(store.ler().abertos[slug])).toBeUndefined();
	});
});
