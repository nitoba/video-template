import {describe, expect, it} from 'vitest';
import {Fase} from './esquemas';
import {caminhoDoArtefato, defDaFase, EXIGE_PORTAO_APROVADO, FASES, fasesDa, FERRAMENTAS_FASES, NOMES_FERRAMENTA, ORDEM_DAS_FASES} from './fases';

describe('FASES', () => {
	it('tem as oito fases, na ordem do desenho, e as mesmas do esquema', () => {
		expect(ORDEM_DAS_FASES).toEqual(['pedido', 'pasta', 'material', 'tratamento', 'telas', 'prova', 'narracao', 'completo']);
		expect(Fase.anyOf.map((f) => f.const)).toEqual(ORDEM_DAS_FASES);
	});

	it('cada portão é do tipo do desenho', () => {
		expect(FASES.map((f) => [f.id, f.portao?.tipo ?? null])).toEqual([
			['pedido', null],
			['pasta', null],
			['material', null],
			['tratamento', 'aprovacao'],
			['telas', 'confirmacao'],
			['prova', 'aprovacao'],
			['narracao', 'custo'],
			['completo', 'aprovacao'],
		]);
		expect(defDaFase('telas').portao).toMatchObject({pergunta: expect.stringContaining('servidores')});
	});

	it('o artefato de cada aprovação é um caminho do vídeo', () => {
		expect(caminhoDoArtefato('tratamento', 'meu')).toBe('src/videos/meu/tratamento.md');
		expect(caminhoDoArtefato('prova', 'meu')).toBe('out/meu.mp4');
		expect(caminhoDoArtefato('completo', 'meu')).toBe('out/meu-narrado.mp4');
		expect(caminhoDoArtefato('completo', 'meu', false)).toBe('out/meu.mp4');
		expect(caminhoDoArtefato('telas', 'meu')).toBeNull();
		expect(caminhoDoArtefato('pedido', 'meu')).toBeNull();
	});

	it('toda fase cita seções do guia que existem como texto (não vazio, exceto a pasta)', () => {
		for (const f of FASES) if (f.id !== 'pasta') expect(f.guia.length).toBeGreaterThan(0);
	});
});

describe('FERRAMENTAS_FASES', () => {
	it('todas as ferramentas do desenho têm entrada e nenhuma sobra', () => {
		expect(Object.keys(FERRAMENTAS_FASES).sort()).toEqual([...NOMES_FERRAMENTA].sort());
		expect(NOMES_FERRAMENTA).toHaveLength(19);
	});

	it('portao_pedir existe onde há portão; fase_concluir, onde nenhuma aprovação fecha a fase', () => {
		expect(fasesDa('portao_pedir')).toEqual(['tratamento', 'telas', 'prova', 'narracao', 'completo']);
		expect(fasesDa('fase_concluir')).toEqual(['pedido', 'pasta', 'material', 'telas', 'narracao']);
	});

	it('as ferramentas de vídeo existem onde o desenho diz', () => {
		expect(fasesDa('render')).toEqual(['prova', 'completo']);
		expect(fasesDa('tela_capturar')).toEqual(['telas']);
		expect(fasesDa('narracao_gerar')).toEqual(['narracao']);
		expect(fasesDa('video_estado')).toEqual(ORDEM_DAS_FASES);
	});

	it('toda fase que tem portão e toda ferramenta com exigência apontam fases válidas e na própria fase da ferramenta', () => {
		for (const [ferramenta, fase] of Object.entries(EXIGE_PORTAO_APROVADO)) {
			expect(defDaFase(fase).portao).not.toBeNull();
			expect(fasesDa(ferramenta as (typeof NOMES_FERRAMENTA)[number])).toContain(fase);
		}
	});
});
