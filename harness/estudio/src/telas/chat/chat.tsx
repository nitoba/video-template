// O chat com o pi (a coluna do centro da tela do vídeo): a conversa numa lista virtual colada no fim, as chamadas de
// ferramenta, as paradas, o plano e o composer. É o lugar onde o dono passa o tempo (DESIGN.md).
import {useEffect, useMemo, useState, type ReactNode} from 'react';
import {cor, espaco} from '../../tema/tokens';
import {estilo} from '../../tema/estilo';
import {Botao, Caixa, Coluna, EstadoVazio, type ItemDeMenu} from '../../componentes/base';
import {ChamadaDeFerramenta, GrupoDeFerramentas} from '../../componentes/chat/chamada-ferramenta';
import {itensDeArquivos} from '../../componentes/chat/arquivos-do-menu';
import {Composer} from '../../componentes/chat/composer';
import {Mensagem} from '../../componentes/chat/mensagem';
import {ListaVirtual} from '../../componentes/moldura/pecas';
import type {Comandos} from '../../estado/comandos';
import {itensDoMenuDeComandos, rotearTexto, type ContextoDoComando} from '../../estado/comandos-do-composer';
import {chamadaRodando, contextoDoComposer, metaDaSessao, paradasAntesDe, paradasPendentesDe, sessaoAtivaDe, sessoesDePapelTrabalhando, textoDaMeta} from '../../estado/derivados';
import {formatarDuracao, formatarHora, milhar, nomeDoModelo} from '../../estado/formatos';
import {mesmaCondicao, opcaoPadraoDeMeta, opcoesDeMeta} from '../../estado/metas';
import {MODELOS_DO_ESTUDIO} from '../../estado/modelos';
import type {Bloco, Chamada, ParadaRegistro, VideoNoModelo} from '../../estado/modelo';
import type {Modelo} from '../../estado/tipos-do-core';
import {useAgora, useAmbiente} from '../contexto';
import type {AcaoUi} from '../ui';
import {ParadaNaConversa} from './parada-na-conversa';
import {AvisoDeVeto, BlocoDeRaciocinio, ChipDeMeta, LinhaDeAtividade, ParadoPorVoce, PlanoDoPi, SessaoDePapel, SugestoesDoPedido} from './pecas-do-chat';
import {dadosDaFerramenta, MINIMO_PARA_AGRUPAR, partesDoTexto, resumoDosArgs} from './texto-do-pi';

export const MODELOS_DO_CHAT = MODELOS_DO_ESTUDIO;

const SUGESTOES = ['Vídeo da exportação em lote do card AT-412, repositório agrotrace-v3', 'Use a marca pectrace e faça sem narração', 'Quero 45 s, vertical, para o LinkedIn'];

export interface ChatProps {
	slug: string;
	video: VideoNoModelo | undefined;
	comandos: Comandos;
	dispatchUi: (a: AcaoUi) => void;
	/** O texto do composer ao abrir (galeria e testes). */
	rascunhoInicial?: string;
}

/** Quanto sobra de cada lado do texto: o desenho usa 44 px; em coluna estreita, 24. */
const margem = (largura: number) => (largura >= 700 ? 44 : 24);

export function Chat({slug, video, comandos, dispatchUi, rascunhoInicial = ''}: ChatProps) {
	const amb = useAmbiente();
	const [largura, setLargura] = useState(772);
	const [rascunho, setRascunho] = useState(rascunhoInicial);
	/** Por que o último comando digitado não fez nada; some quando o texto muda. */
	const [aviso, setAviso] = useState<string>();
	const sessao = sessaoAtivaDe(video);
	const pendentes = paradasPendentesDe(video);
	const meta = metaDaSessao(video);
	const agora = useAgora(Boolean(sessao?.turno) || sessoesDePapelTrabalhando(video ?? ({sessoes: {}} as unknown as VideoNoModelo)).length > 0);
	const legado = video?.carga === 'legado';
	const carregando = !video || video.carga === 'carregando';
	const m = margem(largura);

	// Os arquivos do "@" vêm da ponte: ao abrir o vídeo, e de novo quando a pessoa digita o "@" (o pi pode ter criado arquivos desde então).
	const pronto = video?.carga === 'pronto';
	useEffect(() => {
		if (pronto) comandos.listarArquivos(slug);
	}, [slug, pronto]);

	const linhas = useMemo(() => (video && video.carga === 'pronto' ? linhasDoChat({video, slug, comandos, dispatchUi, agora, animar: amb.midia === 'vivo'}) : []), [video, slug, comandos, dispatchUi, agora, amb.midia]);
	const vazio = !carregando && !legado && video?.carga === 'pronto' && linhas.length === 0;

	const contextoDaMeta = {estado: video?.estado, temSessao: Boolean(sessao?.viva)};
	const contextoDoComando: ContextoDoComando = {
		slug,
		fase: video?.estado?.fase,
		pedidoPendente: pendentes[0]?.pedido,
		meta: opcaoPadraoDeMeta(contextoDaMeta),
		comandos,
		mostrarEstado: () => {
			dispatchUi({tipo: 'fechar_item'});
			dispatchUi({tipo: 'aba', aba: 'video'});
		},
	};
	/** Roda o que o texto pede, se for comando. Um comando que não vale agora fica no campo, à vista, com o motivo embaixo. */
	const rotear = (t: string, aoSerTexto: () => void) => {
		const roteado = rotearTexto(t, contextoDoComando);
		if (roteado.tipo === 'texto') aoSerTexto();
		if (roteado.tipo === 'recusado') return setAviso(roteado.motivo);
		setRascunho('');
		setAviso(undefined);
	};
	const enviar = (texto: string) => {
		const t = texto.trim();
		rotear(t, () => comandos.enviar(slug, t, 'agora'));
	};
	const metas: ItemDeMenu[] = opcoesDeMeta(contextoDaMeta).map((o) => ({
		id: o.id,
		rotulo: o.rotulo,
		detalhe: o.detalhe,
		desabilitado: o.condicao === undefined,
		icone: meta && o.condicao && mesmaCondicao(o.condicao, meta) ? 'check' : 'circle', // o ✓ marca a meta em vigor; o círculo mantém o texto alinhado
		onSelecionar: () => o.condicao && comandos.definirMeta(slug, o.condicao),
	}));

	const papeis = video ? sessoesDePapelTrabalhando(video) : [];
	const plano = sessao?.plano && (sessao.turno || sessao.plano.some((p) => !p.feito)) ? sessao.plano : undefined;
	const modeloAtual = sessao ? nomeDoModelo(sessao.modelo) : MODELOS_DO_CHAT[0]!.nome;
	const arquivos = useMemo(() => itensDeArquivos(video?.arquivos ?? []), [video?.arquivos]);

	return (
		<Coluna e={{flexGrow: 1, flexShrink: 1, minWidth: 0, height: '100%'}} nome="Chat" testId="chat">
			<div testId="chat-medida" onLayout={(e) => setLargura(Math.round(e.width ?? 772))} style={estilo({flexGrow: 1, minHeight: 0, display: 'flex', flexDirection: 'column'}, 'Chat.medida')}>
				{carregando ? (
					<EsqueletoDoChat margem={m} />
				) : legado ? (
					<Centro>
						<EstadoVazio
							icone="archive"
							titulo="Vídeo legado: só leitura"
							texto={`${slug} foi feito antes do harness e não tem historico.jsonl. Dá para assistir ao MP4 que existe em out/, mas o pi não trabalha nele. Para refazer com o pi, crie um vídeo novo.`}
							acoes={<Botao familia="comBorda" icone="plus" onClick={() => dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'novo'}})} testId="legado-criar">Criar vídeo novo</Botao>}
						/>
					</Centro>
				) : vazio ? (
					<VazioDoChat video={video!} onSugestao={setRascunho} onNovo={() => dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'novo'}})} animar={amb.midia === 'vivo'} />
				) : (
					<ListaVirtual alturaEstimada={96} paddingHorizontal={m} padding={espaco[5]} testId="chat-lista" alinhar="baixo">
						{linhas.map((l) => (
							<Caixa key={l.chave} e={{paddingBottom: espaco[4]}} nome="Chat.linha">
								{l.no}
							</Caixa>
						))}
					</ListaVirtual>
				)}
			</div>
			<Coluna e={{flexShrink: 0, gap: espaco[3], paddingLeft: m, paddingRight: m, paddingBottom: espaco[6], paddingTop: espaco[2]}} nome="Chat.rodape">
				{papeis.map((p) => (
					<SessaoDePapel key={p.id} sessao={p} agora={agora} />
				))}
				{plano && <PlanoDoPi passos={plano} />}
				{meta && <ChipDeMeta texto={textoDaMeta(meta)} onCancelar={() => comandos.cancelarMeta(slug)} />}
				<Composer
					valor={rascunho}
					onMudar={(t) => {
						setRascunho(t);
						setAviso(undefined);
						if (/(^|\s)@$/.test(t)) comandos.listarArquivos(slug);
					}}
					onEnviar={enviar}
					// Com o pi trabalhando, só a conversa espera na fila; um comando fala com a ponte e roda já.
					onEnfileirar={(t) => rotear(t.trim(), () => comandos.enviar(slug, t, 'depois'))}
					onParar={() => comandos.parar(slug)}
					modelo={modeloAtual}
					modelos={MODELOS_DO_CHAT.map((x) => x.nome)}
					onModelo={(nome) => {
						const alvo = MODELOS_DO_CHAT.find((x) => x.nome === nome);
						if (alvo) comandos.trocarModelo(slug, alvo.modelo);
					}}
					contexto={contextoDoComposer(sessao)}
					piTrabalhando={Boolean(sessao?.turno)}
					paradaPendente={pendentes.length > 0}
					fila={sessao?.fila[0]}
					onRemoverDaFila={() => comandos.removerDaFila(slug)}
					desabilitado={legado ? 'Vídeo legado: só leitura. Crie um vídeo novo para trabalhar com o pi.' : undefined}
					comandos={itensDoMenuDeComandos(contextoDoComando)}
					metas={metas}
					aviso={aviso}
					arquivos={arquivos}
					testId="composer"
				/>
			</Coluna>
		</Coluna>
	);
}

const Centro = ({children}: {children: ReactNode}) => (
	<Coluna e={{flexGrow: 1, alignItems: 'center', justifyContent: 'center'}} nome="Chat.centro">
		{children}
	</Coluna>
);

function VazioDoChat({video, onSugestao, onNovo, animar}: {video: VideoNoModelo; onSugestao: (t: string) => void; onNovo: () => void; animar: boolean}) {
	const fase = video.estado?.fase;
	if (fase === 'pedido') {
		return (
			<Centro>
				<EstadoVazio broto="ocioso" animar={animar} titulo="Descreva o vídeo que você quer" texto="O vídeo nasceu com um briefing padrão. Conte a feature, onde está o código e o que tem de aparecer; o pi pergunta o que faltar." />
				<SugestoesDoPedido sugestoes={SUGESTOES} onEscolher={onSugestao} />
			</Centro>
		);
	}
	return (
		<Centro>
			<EstadoVazio
				broto="dormindo"
				animar={animar}
				titulo="O pi não tem conversa aberta"
				texto={`Este vídeo está na fase ${fase ?? ''}. Escreva abaixo para o pi retomar de onde parou; o estado do vídeo está intacto.`}
				acoes={<Botao familia="semBorda" icone="plus" onClick={onNovo}>Novo vídeo</Botao>}
			/>
		</Centro>
	);
}

function EsqueletoDoChat({margem: m}: {margem: number}) {
	const barra = (largura: number | `${number}%`, altura = 12) => <Caixa e={{width: largura, height: altura, backgroundColor: cor.fill1, borderRadius: 6}} nome="Esqueleto.barra" />;
	return (
		<Coluna e={{flexGrow: 1, justifyContent: 'end', gap: espaco[5], paddingLeft: m, paddingRight: m, paddingBottom: espaco[4]}} nome="EsqueletoDoChat" testId="esqueleto-do-chat">
			<Coluna e={{gap: espaco[2]}}>{barra(220)}{barra('92%')}{barra('78%')}</Coluna>
			<Coluna e={{gap: espaco[2]}}>{barra(160)}{barra('88%')}{barra('64%')}</Coluna>
			<Caixa e={{height: 96, backgroundColor: cor.fill1, borderRadius: 8}} nome="Esqueleto.cartao" />
		</Coluna>
	);
}

// ---------------------------------------------------------------------------------------------------------------
// As linhas da conversa

interface LinhaDeChat {
	chave: string;
	no: ReactNode;
}

interface Contexto {
	video: VideoNoModelo;
	slug: string;
	comandos: Comandos;
	dispatchUi: (a: AcaoUi) => void;
	agora: number;
	animar: boolean;
}

export function linhasDoChat(c: Contexto): LinhaDeChat[] {
	const {video, slug, comandos} = c;
	const sessao = sessaoAtivaDe(video);
	const blocos = sessao?.blocos ?? [];
	const estado = video.estado!;
	const linhas: LinhaDeChat[] = [];
	// A parada que espera você fica sempre no fim da conversa; as já decididas ficam onde foram pedidas.
	const pendente = (p: ParadaRegistro) => Object.values(estado.portoes).some((x) => x?.pedido === p.pedido && x.situacao === 'pendente');
	const noDaParada = (p: ParadaRegistro): LinhaDeChat => ({
		chave: `parada-${p.pedido}`,
		no: (
			<ParadaNaConversa
				key={p.pedido}
				registro={p}
				estado={estado}
				onAprovar={(pedido) => comandos.aprovar(slug, pedido)}
				onPedirMudanca={(pedido, texto) => comandos.pedirMudanca(slug, pedido, texto)}
				onAbrirArtefato={(caminho) => abrirArtefato(video, caminho, c.dispatchUi)}
				onVerDiferenca={() => c.dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'diferenca'}})}
				onPedirNova={(fase) => comandos.enviar(slug, `Peça uma nova aprovação do ${fase}.`, 'agora')}
			/>
		),
	});
	const paradasAqui = (i: number) => paradasAntesDe(video, i, blocos.length).filter((p) => !pendente(p)).map(noDaParada);
	blocos.forEach((b, i) => {
		linhas.push(...paradasAqui(i));
		const no = blocoNo(b, c);
		if (no) linhas.push({chave: b.id, no});
	});
	linhas.push(...paradasAqui(blocos.length));
	linhas.push(...video.paradas.filter(pendente).map(noDaParada));
	for (const v of video.vetos.filter((x) => x.camada === 'auditoria' && !x.dispensado)) {
		linhas.push({chave: `veto-${v.veto}`, no: <AvisoDeVeto veto={v} onDesfazer={() => void comandos.desfazerVeto(slug, v.veto)} onManter={() => void comandos.dispensarVeto(slug, v.veto)} />});
	}
	if (sessao?.paradaPorVoce) linhas.push({chave: 'parado-por-voce', no: <ParadoPorVoce em={sessao.paradaPorVoce.em} onContinuar={() => comandos.continuar(slug)} />});
	if (sessao?.turno && !chamadaRodando(sessao)) {
		const ultimo = blocos.at(-1);
		const escrevendo = ultimo?.tipo === 'pi' && ultimo.estado === 'escrevendo';
		if (!escrevendo) {
			const t = c.agora - sessao.turno.inicio;
			linhas.push({chave: 'atividade', no: <LinhaDeAtividade texto={`pi pensando · ${formatarDuracao(t)}`} onParar={t > 30_000 ? () => comandos.parar(slug) : undefined} />});
		}
	}
	return linhas;
}

function abrirArtefato(video: VideoNoModelo, caminho: string, dispatchUi: (a: AcaoUi) => void) {
	const item = [...video.itens].reverse().find((i) => i.artefatos.some((a) => a.caminho === caminho));
	if (!item) return;
	dispatchUi({tipo: 'abrir_item', item: item.id, abreNoPlayer: item.tipoItem === 'prova' || item.tipoItem === 'render'});
	if (item.tipoItem === 'tratamento') dispatchUi({tipo: 'dialogo', dialogo: {tipo: 'tratamento', item: item.id}});
}

function blocoNo(b: Bloco, c: Contexto): ReactNode {
	const {slug, comandos} = c;
	switch (b.tipo) {
		case 'usuario':
			return <Mensagem autor="voce" inicial="D" hora={formatarHora(b.em)} conteudo={b.texto} onCopiar={() => {}} />;
		case 'pi':
			return (
				<Mensagem
					autor="pi"
					modelo={nomeDoModelo(b.modelo)}
					hora={formatarHora(b.em)}
					tokens={b.tokens ? `${milhar(b.tokens)} tokens` : undefined}
					estado={b.estado}
					erro={b.erro}
					paradaAs={b.paradaEm ? formatarHora(b.paradaEm) : undefined}
					conteudo={partesDoTexto(b.texto)}
					animar={c.animar}
					onTentarDeNovo={() => comandos.enviar(slug, 'Tente de novo de onde parou.', 'agora')}
					onRepetir={() => comandos.enviar(slug, 'Repita a última resposta.', 'agora')}
					onCopiar={() => {}}
				/>
			);
		case 'raciocinio':
			return <BlocoDeRaciocinio texto={b.texto} />;
		case 'ferramentas':
			return <FerramentasDoBloco chamadas={b.chamadas} video={c.video} agora={c.agora} />;
	}
}

function FerramentasDoBloco({chamadas, video, agora}: {chamadas: Chamada[]; video: VideoNoModelo; agora: number}) {
	const prontas = chamadas.every((x) => x.status !== 'rodando');
	const normais = chamadas.filter((x) => x.status !== 'vetada');
	const agrupar = prontas && normais.length >= MINIMO_PARA_AGRUPAR;
	const um = (x: Chamada) => <UmaChamada key={x.id} chamada={x} video={video} agora={agora} />;
	if (!agrupar) return <Coluna e={{gap: espaco[1]}} nome="Chat.ferramentas">{chamadas.map(um)}</Coluna>;
	const duracao = Math.max(...normais.map((x) => x.fim ?? x.inicio)) - Math.min(...normais.map((x) => x.inicio));
	return (
		<Coluna e={{gap: espaco[2]}} nome="Chat.ferramentas">
			<GrupoDeFerramentas chamadas={normais.map((x) => dadosDaFerramenta(x, agora))} duracao={formatarDuracao(duracao)} />
			{chamadas.filter((x) => x.status === 'vetada').map(um)}
		</Coluna>
	);
}

function UmaChamada({chamada: x, video, agora}: {chamada: Chamada; video: VideoNoModelo; agora: number}) {
	const veto = x.veto ? video.vetos.find((v) => v.ferramenta === x.nome && v.camada === x.veto!.camada) : undefined;
	return (
		<ChamadaDeFerramenta
			ferramenta={dadosDaFerramenta(x, agora)}
			entrada={resumoDosArgs(x.args, 200) || 'sem argumentos'}
			saida={x.resumo && x.status !== 'vetada' ? [x.resumo] : undefined}
			progresso={x.status === 'rodando' && x.progresso.length > 0 ? {linhas: x.progresso, percentual: x.progresso.length / (x.progresso.length + 1)} : undefined}
			veto={x.veto ? {motivo: x.veto.motivo, camada: x.veto.camada, veto: veto?.veto ?? 0} : undefined}
			testId={`chamada-${x.nome}-${x.id}`}
		/>
	);
}
