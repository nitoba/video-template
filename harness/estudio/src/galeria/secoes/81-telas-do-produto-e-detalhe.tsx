import {definirSecao} from '../secao';
import {TelaDeCenario} from './_telas';

const TAMANHO = {largura: 1440, altura: 900, grupo: 'Telas'} as const;

export default [
	definirSecao({
		...TAMANHO,
		id: 'tela-produto',
		titulo: '2.1 Produto · painel do vídeo',
		ordem: 82,
		descricao: 'A aba Produto abre o painel largo (560 px) com a página do produto e as telas já capturadas. Em mídia estática a página é a captura real da lista.',
		Conteudo: () => <TelaDeCenario cenario="padrao" ui={{aba: 'produto'}} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-detalhe-revisao',
		titulo: '6.1 Detalhe · revisão',
		ordem: 83,
		descricao: 'Clicar num item do feed troca só a lista pelo detalhe e mantém o player em cima.',
		Conteudo: () => <TelaDeCenario cenario="padrao" ui={{itemAberto: 'revisao-31'}} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-detalhe-conferencia',
		titulo: '6.2 Detalhe · conferência',
		ordem: 83,
		Conteudo: () => <TelaDeCenario cenario="padrao" ui={{itemAberto: 'conferencia-31'}} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-detalhe-tratamento',
		titulo: '6.2 Detalhe · tratamento',
		ordem: 83,
		Conteudo: () => <TelaDeCenario cenario="padrao" ui={{itemAberto: 'tratamento-v2'}} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-detalhe-folha',
		titulo: '6.2 Detalhe · folha',
		ordem: 83,
		Conteudo: () => <TelaDeCenario cenario="padrao" ui={{itemAberto: 'folha-marcos'}} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-detalhe-tela',
		titulo: '6.2 Detalhe · tela capturada',
		ordem: 83,
		Conteudo: () => <TelaDeCenario cenario="padrao" ui={{itemAberto: 'tela-dossie-copia'}} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-diferenca',
		titulo: '6.3 Diferença (abrir grande)',
		ordem: 84,
		descricao: 'O tratamento mudou depois da aprovação: o antes e o depois, linha por linha. Só avisa.',
		Conteudo: () => <TelaDeCenario cenario="vencido" arquivosComTratamentoMudado ui={{dialogo: {tipo: 'diferenca'}}} />,
	}),
];
