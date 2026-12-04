import {definirSecao} from '../secao';
import {TelaDeCenario} from './_telas';

const TAMANHO = {largura: 1440, altura: 900, grupo: 'Telas'} as const;

export default [
	definirSecao({
		...TAMANHO,
		id: 'tela-padrao',
		titulo: '1.1 Vídeo · parada esperando',
		ordem: 80,
		descricao: 'A tela do vídeo na fase prova: o pi pediu a aprovação e espera.',
		Conteudo: () => <TelaDeCenario cenario="padrao" />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-trabalhando',
		titulo: '1.1 Vídeo · pi trabalhando',
		ordem: 81,
		descricao: 'Depois de uma mensagem sua: raciocínio, texto, ferramentas e o plano andando.',
		Conteudo: () => <TelaDeCenario cenario="trabalhando" ms={4800} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-vazio',
		titulo: '1.2 Vídeo · sem nenhum vídeo',
		ordem: 82,
		Conteudo: () => <TelaDeCenario cenario="vazio" />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-recem-criado',
		titulo: '1.3 Vídeo · recém-criado',
		ordem: 83,
		Conteudo: () => <TelaDeCenario cenario="recemCriado" ms={100} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-erro-ao-abrir',
		titulo: '1.4 Vídeo · não deu para carregar',
		ordem: 84,
		Conteudo: () => <TelaDeCenario cenario="erroAoAbrir" />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-legado',
		titulo: '1.5 Vídeo · legado',
		ordem: 85,
		Conteudo: () => <TelaDeCenario cenario="legado" />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-aviso',
		titulo: '1.6 Vídeo · aprovação vencida e faixa',
		ordem: 86,
		descricao: 'O tratamento mudou depois de aprovado (só avisa) e o app perdeu a conexão (faixa no topo).',
		Conteudo: () => <TelaDeCenario cenario="vencido" arquivosComTratamentoMudado faixa={{tom: 'aviso', texto: 'Sem conexão com a Anthropic desde 14h31. O que você escrever fica na fila e sai quando voltar.', acao: {rotulo: 'Tentar agora', onClick: () => {}}}} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-veto-e-erro',
		titulo: '1.7 Vídeo · veto da auditoria',
		ordem: 87,
		descricao: 'O core apontou uma mudança fora das regras e o Estúdio pergunta antes de desfazer; a chamada vetada fica no próprio chat.',
		Conteudo: () => <TelaDeCenario cenario="veto" ms={14000} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-erro-do-modelo',
		titulo: '1.7 Vídeo · erro do modelo',
		ordem: 88,
		Conteudo: () => <TelaDeCenario cenario="erroDoModelo" ms={14000} />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-meta',
		titulo: '1.8 Vídeo · meta da sessão',
		ordem: 89,
		descricao: 'O pi segue sozinho até a condição valer, e o chip acima do composer diz até quando e como cancelar. Uma meta nunca atravessa o portão: a prova espera você.',
		Conteudo: () => <TelaDeCenario cenario="meta" />,
	}),
	definirSecao({
		...TAMANHO,
		id: 'tela-falha-de-acao',
		titulo: '1.9 Vídeo · a ponte recusou uma ação',
		ordem: 90,
		descricao: 'Aprovar um pedido que já venceu: a ponte recusa e a faixa no topo diz o que não deu, com a frase dela e o X para dispensar.',
		Conteudo: () => <TelaDeCenario cenario="padrao" faixa={{tom: 'perigo', titulo: 'Não deu para aprovar', texto: 'O pedido 31 não está pendente.', onFechar: () => {}}} />,
	}),
];
