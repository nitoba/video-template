import {describe, expect, it} from 'vitest';
import {
	criarRestos,
	criarTroca,
	escolherCertificadora,
	normalizarNome,
	scriptDeAbreviar,
	scriptDeAdiarAviso,
	scriptDeAvisoDoApp,
	scriptDeClique,
	scriptDeConfirmarCertificadora,
	scriptDeEscolherCertificadora,
	scriptDeFecharAviso,
	scriptDeFixarIdioma,
	scriptDeMedida,
	scriptDeObservarLogin,
	scriptDePreencherCodigo,
	scriptDeRecarregada,
	scriptDeSessao,
	scriptDeTrocarContexto,
	scriptDeValidarCodigo,
	slugDe,
} from './pagina';

describe('a troca de texto que vai à página', () => {
	it('troca todas as ocorrências, de vários pares, numa passada só', () => {
		const troca = criarTroca([
			{de: 'Wesley Santos', para: 'Wesley S.'},
			{de: 'Kaique Rocha', para: 'Kaique R.'},
		]);
		expect(troca('Wesley Santos atendeu; Kaique Rocha viu; de novo Wesley Santos')).toBe('Wesley S. atendeu; Kaique R. viu; de novo Wesley S.');
		expect(troca('nada a trocar')).toBe('nada a trocar');
	});

	it('o texto novo de um par não é trocado de novo por outro', () => {
		const troca = criarTroca([
			{de: 'Ana', para: 'Beto'},
			{de: 'Beto', para: 'Caio'},
		]);
		expect(troca('Ana e Beto')).toBe('Beto e Caio');
	});

	it('o mais longo ganha quando um original contém outro', () => {
		const troca = criarTroca([
			{de: 'SITIO TAISMARA', para: 'SITIO'},
			{de: 'SITIO TAISMARA - FULANO DE TAL', para: 'SITIO TAISMARA'},
		]);
		expect(troca('SITIO TAISMARA - FULANO DE TAL')).toBe('SITIO TAISMARA');
	});

	it('trata o que é de regex como texto', () => {
		const troca = criarTroca([{de: 'J. (Silva) [2]', para: 'J. S.'}]);
		expect(troca('Ref: J. (Silva) [2]!')).toBe('Ref: J. S.!');
	});

	it('sem pares, o texto passa como está', () => {
		expect(criarTroca([])('Wesley Santos')).toBe('Wesley Santos');
	});
});

describe('a conferência de sobras', () => {
	const pares = [{de: 'Wesley Santos', para: 'Wesley S.'}];

	it('acusa o original que ainda aparece, e só ele', () => {
		const restos = criarRestos(pares);
		expect(restos('Técnico: Wesley Santos')).toEqual(['Wesley Santos']);
		expect(restos('Técnico: Wesley S.')).toEqual([]);
	});

	it('um texto novo que contém o original não conta como sobra', () => {
		const restos = criarRestos([{de: 'Silva', para: 'Silva S.'}]);
		expect(restos('Maria Silva S.')).toEqual([]);
		expect(restos('Maria Silva S. e João Silva')).toEqual(['Silva']);
	});

	it('o que é diferente em maiúsculas é outro texto: a conferência é exata', () => {
		expect(criarRestos(pares)('WESLEY SANTOS')).toEqual([]);
	});
});

describe('os scripts', () => {
	it('levam os argumentos como JSON, sem quebrar com aspas e crases', () => {
		const pares = [{de: 'O\'Brien "Jr" `x` ${y}', para: 'O.'}];
		expect(scriptDeAbreviar(pares)).toContain(JSON.stringify(pares));
		expect(scriptDeClique({texto: 'Aba "Validação"'})).toContain(JSON.stringify({texto: 'Aba "Validação"'}));
		expect(scriptDeMedida([{nome: 'a', alvo: {seletor: '#a'}}])).toContain(JSON.stringify([{nome: 'a', alvo: {seletor: '#a'}}]));
	});

	it('são JavaScript válido (a página os avalia)', () => {
		for (const s of [scriptDeAbreviar([{de: 'a', para: 'b'}]), scriptDeClique({seletor: '#x'}), scriptDeMedida([{nome: 'a', alvo: {texto: 't'}}])]) {
			expect(() => new Function(`return ${s}`)).not.toThrow();
		}
	});
});

describe('casar a certificadora pedida com o nome da lista', () => {
	// pares (nome, slug) do banco do produto: o slug é o nome sem acento, em minúsculas, com o resto virado "-"
	const NOMES: [string, string][] = [
		['ATER - JBS', 'ater-jbs'],
		['Proteger & Restaurar', 'proteger-restaurar'],
		['Framework – Sicredi', 'framework-sicredi'],
		['PROGRAMA DEMONSTRAÇÃO', 'programa-demonstracao'],
		['AproSoja / Carbono', 'aprosoja-carbono'],
		['Leite & Genética', 'leite-genetica'],
		['Pecuária e Genética', 'pecuaria-e-genetica'],
		['PECUÁRIA POTIGUAR', 'pecuaria-potiguar'],
		['Checkcacau - Promise Verified - 2022', 'checkcacau-promise-verified-2022'],
		['Agro Plus - TESTE', 'agro-plus-teste'],
		['3S', '3s'],
	];

	it('o slug do produto é o que `slugDe` calcula do nome', () => {
		for (const [nome, slug] of NOMES) expect(slugDe(nome)).toBe(slug);
	});

	it('escolhe pelo nome exato (sem acento, caixa nem espaço a mais) ou pelo slug', () => {
		const nomes = NOMES.map(([n]) => n);
		for (const [nome, slug] of NOMES) {
			expect(escolherCertificadora(nome, nomes)).toEqual({nome});
			expect(escolherCertificadora(slug, nomes)).toEqual({nome});
			expect(escolherCertificadora(`  ${normalizarNome(nome).toUpperCase()}  `, nomes)).toEqual({nome});
		}
	});

	it('o nome exato ganha de um slug que outro nome também tem', () => {
		expect(escolherCertificadora('Leite & Genética', ['Leite - Genetica', 'Leite & Genética'])).toEqual({nome: 'Leite & Genética'});
	});

	it('nunca por parte do nome, e devolve os nomes para a mensagem', () => {
		const nomes = ['Agro Plus', 'Agro Plus - TESTE', 'Dev Agro'];
		expect(escolherCertificadora('agro', nomes)).toEqual({erro: 'nenhuma', nomes});
		expect(escolherCertificadora('plus', nomes)).toMatchObject({erro: 'nenhuma'});
		expect(escolherCertificadora('', nomes)).toMatchObject({erro: 'nenhuma'});
	});

	it('dois nomes com o mesmo slug e nenhum exato: ambígua', () => {
		expect(escolherCertificadora('leite-genetica', ['Leite & Genética', 'Leite - Genetica'])).toEqual({erro: 'ambigua', nomes: ['Leite & Genética', 'Leite - Genetica']});
	});
});

describe('os scripts do login são JavaScript válido', () => {
	it.each([
		['observar', scriptDeObservarLogin()],
		['sessão', scriptDeSessao()],
		['idioma', scriptDeFixarIdioma()],
		['recarregada', scriptDeRecarregada()],
		['trocar', scriptDeTrocarContexto()],
		['certificadora', scriptDeEscolherCertificadora('ATER - JBS')],
		['confirmar', scriptDeConfirmarCertificadora()],
		['código', scriptDePreencherCodigo('123456')],
		['validar', scriptDeValidarCodigo()],
		['aviso', scriptDeAvisoDoApp()],
		['adiar', scriptDeAdiarAviso()],
		['fechar aviso', scriptDeFecharAviso()],
	])('%s', (_nome, script) => {
		expect(() => new Function(`return ${script}`)).not.toThrow();
	});

	it('o nome pedido vai como texto, sem escapar do script', () => {
		const script = scriptDeEscolherCertificadora('a"); alert(1); ("');
		expect(() => new Function(`return ${script}`)).not.toThrow();
		expect(script).toContain(JSON.stringify('a"); alert(1); ("'));
	});

	it('o idioma só grava a chave do web (nada vai ao servidor)', () => {
		const script = scriptDeFixarIdioma();
		expect(script).toContain('IBS_AGROTRACE_lang');
		expect(script).not.toMatch(/fetch|XMLHttpRequest|sendBeacon/);
	});
});

describe('o aviso do app autenticador', () => {
	it('os scripts de clique só alcançam "Lembrar em 7 dias" e o X, dentro do cartão, nunca "Configurar"', () => {
		const adiar = scriptDeAdiarAviso();
		const fechar = scriptDeFecharAviso();
		expect(adiar).toContain('lembrar em 7 dias|remind me in 7 days');
		expect(fechar).toContain('fechar aviso|dismiss notice');
		for (const script of [adiar, fechar]) {
			expect(script).not.toMatch(/configur/i);
			expect(script).toContain('totp-reminder-title');
		}
	});
});
