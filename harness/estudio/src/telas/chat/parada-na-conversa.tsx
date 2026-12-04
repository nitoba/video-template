// A parada (portão) na conversa: o cartão com a ação principal enquanto espera você, a linha encolhida depois de decidida
// e o aviso de aprovação vencida. A situação de verdade vem de `estado.portoes`; o registro só diz onde ela entrou.
import {useState} from 'react';
import {CartaoDeParada, ParadaDecidida, ParadaVencida, type EstadoDoCartaoDeParada, type CartaoDeParadaProps} from '../../componentes/chat/cartao-parada';
import type {PortaoEstado} from '../../../../core/estado';
import type {Fase} from '../../estado/tipos-do-core';
import type {Estado} from '../../estado/tipos-do-core';
import type {ParadaRegistro} from '../../estado/modelo';
import type {Resposta} from '../../ponte/contrato';
import {formatarDolares, formatarHora, hashCurto, milhar} from '../../estado/formatos';
import {rotuloDaFase} from '../../estado/derivados';
import {useAmbiente} from '../contexto';

export interface ParadaNaConversaProps {
	registro: ParadaRegistro;
	estado: Estado;
	/** A resposta da ponte: se ela recusa, o cartão deixa de girar e volta a esperar você (o erro aparece na faixa do topo). */
	onAprovar: (pedido: number) => Promise<Resposta> | void;
	onPedirMudanca: (pedido: number, texto: string) => Promise<Resposta> | void;
	/** "Abrir" no arquivo: o tratamento abre no detalhe, a prova no player. */
	onAbrirArtefato: (caminho: string) => void;
	onVerDiferenca: () => void;
	onPedirNova: (fase: string) => void;
}

const TITULOS: Record<string, {titulo: string; aprovar: string}> = {
	tratamento: {titulo: 'Aprovar o tratamento?', aprovar: 'Aprovar tratamento'},
	telas: {titulo: 'Os servidores do produto estão no ar?', aprovar: 'Confirmar telas'},
	prova: {titulo: 'Aprovar a prova?', aprovar: 'Aprovar prova'},
	narracao: {titulo: 'Gerar a narração?', aprovar: 'Aprovar custo'},
	completo: {titulo: 'Aprovar o vídeo completo?', aprovar: 'Aprovar vídeo'},
};

const FRASES: Record<string, {aprovada: string; mudanca: string; vencido: string}> = {
	tratamento: {aprovada: 'Tratamento aprovado por você', mudanca: 'Você pediu mudança no tratamento', vencido: 'O tratamento mudou depois que você aprovou'},
	telas: {aprovada: 'Servidores confirmados por você', mudanca: 'Você pediu mudança nas telas', vencido: 'As telas mudaram depois que você confirmou'},
	prova: {aprovada: 'Prova aprovada por você', mudanca: 'Você pediu mudança na prova', vencido: 'A prova mudou depois que você aprovou'},
	narracao: {aprovada: 'Custo da narração aprovado por você', mudanca: 'Você pediu mudança na narração', vencido: 'A narração mudou depois que você aprovou'},
	completo: {aprovada: 'Vídeo completo aprovado por você', mudanca: 'Você pediu mudança no vídeo completo', vencido: 'O vídeo completo mudou depois que você aprovou'},
};

function portaoDoPedido(estado: Estado, pedido: number): [Fase, PortaoEstado] | undefined {
	return (Object.entries(estado.portoes) as [Fase, PortaoEstado][]).find(([, p]) => p.pedido === pedido);
}

export function ParadaNaConversa({registro, estado, onAprovar, onPedirMudanca, onAbrirArtefato, onVerDiferenca, onPedirNova}: ParadaNaConversaProps) {
	const achado = portaoDoPedido(estado, registro.pedido);
	const [local, setLocal] = useState<{estado: EstadoDoCartaoDeParada; texto: string}>({estado: 'pendente', texto: ''});
	const amb = useAmbiente();
	// Um pedido mais novo da mesma fase substituiu este: não há mais o que mostrar.
	if (!achado) return null;
	const [fase, portao] = achado;
	const frases = FRASES[fase] ?? {aprovada: `${rotuloDaFase(fase)} aprovado por você`, mudanca: `Você pediu mudança em ${rotuloDaFase(fase)}`, vencido: `${rotuloDaFase(fase)} mudou depois que você aprovou`};
	const quando = formatarHora(registro.decisao?.em ?? 0);

	if (portao.situacao === 'aprovado') {
		return <ParadaDecidida decisao="aprovado" texto={frases.aprovada} quando={quando} pedido={portao.pedido} testId={`parada-decidida-${portao.pedido}`} />;
	}
	if (portao.situacao === 'mudanca') {
		return <ParadaDecidida decisao="mudanca" texto={frases.mudanca} quando={quando} pedido={portao.pedido} testId={`parada-decidida-${portao.pedido}`} />;
	}
	if (portao.situacao === 'vencido') {
		return (
			<ParadaVencida
				fase={fase}
				titulo={frases.vencido}
				descricao="Nada foi bloqueado: o pi segue. Se a mudança for de direção, peça uma nova aprovação."
				arquivo={portao.aprovado.caminho.split('/').at(-1) ?? portao.aprovado.caminho}
				aprovado={hashCurto(portao.aprovado.hash)}
				agora={hashCurto(portao.atual)}
				onVerDiferenca={onVerDiferenca}
				onPedirNova={() => onPedirNova(fase)}
				testId={`parada-vencida-${portao.pedido}`}
			/>
		);
	}

	const t = TITULOS[fase] ?? {titulo: `Aprovar ${rotuloDaFase(fase)}?`, aprovar: `Aprovar ${rotuloDaFase(fase)}`};
	const comum = {
		fase: rotuloDaFase(fase),
		titulo: t.titulo,
		descricao: registro.resumo || portao.resumo,
		estado: local.estado,
		pedido: local.texto,
		onPedido: (texto: string) => setLocal((l) => ({...l, texto})),
		onAprovar: () => {
			setLocal((l) => ({...l, estado: 'enviando'}));
			void Promise.resolve(onAprovar(portao.pedido)).then((r) => r && !r.ok && setLocal((l) => ({...l, estado: 'pendente'})));
		},
		onPedirMudanca: () => setLocal((l) => ({...l, estado: 'pedindoMudanca'})),
		onEnviarMudanca: () => {
			setLocal((l) => ({...l, estado: 'enviando'}));
			// Recusado, o texto que você escreveu continua à mão para tentar de novo.
			void Promise.resolve(onPedirMudanca(portao.pedido, local.texto)).then((r) => r && !r.ok && setLocal((l) => ({...l, estado: 'pedindoMudanca'})));
		},
		onCancelar: () => setLocal({estado: 'pendente', texto: ''}),
		animar: amb.midia === 'vivo',
		testId: `parada-${portao.pedido}`,
	} satisfies Partial<CartaoDeParadaProps>;

	if (portao.custo) {
		// O custo desta geração é o que você aprova: é o portão do core, não um orçamento (não há limite por vídeo).
		const {custo} = portao;
		const numero = custo.servico === 'gemini' ? {rotulo: 'custo estimado', valor: formatarDolares(custo.dolares)} : {rotulo: 'créditos', valor: milhar(custo.creditos)};
		return <CartaoDeParada {...comum} tipo="custo" numeros={[numero]} rotuloAprovar={`Aprovar ${numero.valor}${custo.servico === 'gemini' ? '' : ' créditos'}`} />;
	}
	if (portao.artefato) {
		const {caminho, hash} = portao.artefato;
		return <CartaoDeParada {...comum} tipo="aprovacao" arquivo={{caminho, hash: hashCurto(hash)}} onAbrir={() => onAbrirArtefato(caminho)} rotuloAprovar={t.aprovar} />;
	}
	return <CartaoDeParada {...comum} tipo="confirmacao" rotuloAprovar={t.aprovar} />;
}
