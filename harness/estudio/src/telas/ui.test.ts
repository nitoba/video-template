import {describe, expect, it} from 'vitest';
import {reduzirUi, uiInicial} from './ui';

describe('ui', () => {
	it('trocar de vídeo fecha o item e o diálogo, mas mantém a lateral e a aba', () => {
		let ui = uiInicial('a');
		ui = reduzirUi(ui, {tipo: 'alternar_lateral'});
		ui = reduzirUi(ui, {tipo: 'aba', aba: 'produto'});
		ui = reduzirUi(ui, {tipo: 'abrir_item', item: 'folha-marcos', abreNoPlayer: false});
		ui = reduzirUi(ui, {tipo: 'dialogo', dialogo: {tipo: 'novo'}});
		ui = reduzirUi(ui, {tipo: 'abrir_video', slug: 'b'});
		expect(ui).toMatchObject({slug: 'b', lateralRecolhida: true, aba: 'produto', itemAberto: undefined, dialogo: undefined});
	});

	it('quando a ponte reabre a lista (trocou a pasta do template), o vídeo muda mas as Configurações abertas continuam', () => {
		let ui = reduzirUi(uiInicial('a'), {tipo: 'dialogo', dialogo: {tipo: 'configuracoes', secao: 'pasta'}});
		ui = reduzirUi(ui, {tipo: 'abrir_video', slug: 'b', manterDialogo: true});
		expect(ui).toMatchObject({slug: 'b', dialogo: {tipo: 'configuracoes', secao: 'pasta'}});
	});

	it('prova e render abrem no player; os outros abrem no detalhe, e voltar fecha o detalhe', () => {
		let ui = reduzirUi(uiInicial('a'), {tipo: 'abrir_item', item: 'prova-31', abreNoPlayer: true});
		expect(ui).toMatchObject({itemDoPlayer: 'prova-31', itemAberto: undefined});
		ui = reduzirUi(ui, {tipo: 'abrir_item', item: 'revisao-31', abreNoPlayer: false});
		expect(ui).toMatchObject({itemDoPlayer: 'prova-31', itemAberto: 'revisao-31'});
		expect(reduzirUi(ui, {tipo: 'fechar_item'}).itemAberto).toBeUndefined();
	});

	it('a paleta e o diálogo não ficam abertos juntos', () => {
		let ui = reduzirUi(uiInicial('a'), {tipo: 'dialogo', dialogo: {tipo: 'novo'}});
		ui = reduzirUi(ui, {tipo: 'paleta', aberta: true});
		expect(ui).toMatchObject({paleta: true, dialogo: undefined});
		expect(reduzirUi(ui, {tipo: 'dialogo', dialogo: {tipo: 'novo'}})).toMatchObject({paleta: false, dialogo: {tipo: 'novo'}});
	});

	it('clicar em outra aba reabre o painel recolhido; buscar quadro conta uma nova ordem', () => {
		let ui = reduzirUi(uiInicial('a'), {tipo: 'alternar_painel'});
		ui = reduzirUi(ui, {tipo: 'aba', aba: 'video'});
		expect(ui.painelRecolhido).toBe(false);
		ui = reduzirUi(reduzirUi(ui, {tipo: 'buscar_quadro', quadro: 126}), {tipo: 'buscar_quadro', quadro: 126});
		expect(ui.quadroPedido).toEqual({quadro: 126, n: 2});
	});

	it('a largura arrastada é de cada aba e não mexe na outra', () => {
		let ui = reduzirUi(uiInicial('a'), {tipo: 'largura_do_painel', aba: 'video', largura: 500});
		ui = reduzirUi(ui, {tipo: 'largura_do_painel', aba: 'produto', largura: 600});
		expect(ui.larguraDoPainel).toEqual({video: 500, produto: 600});
		expect(reduzirUi(ui, {tipo: 'largura_do_painel', aba: 'video', largura: undefined}).larguraDoPainel).toEqual({video: undefined, produto: 600});
	});
});
