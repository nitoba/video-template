// Peças do chat que não são uma mensagem: o raciocínio recolhido, o plano, a linha de atividade, a faixa de "parado por
// você", o chip de meta, o aviso de veto da auditoria, a sessão de papel trabalhando e as sugestões do primeiro pedido.
import {useState} from 'react';
import {Button} from '@gpuix/react/button';
import {cor, espaco, raio} from '../../tema/tokens';
import {anelDeFoco} from '../../tema/derivados';
import {estilo} from '../../tema/estilo';
import {Botao, Caixa, Coluna, Icone, Indicador, Linha} from '../../componentes/base';
import {TextoPx} from '../../componentes/moldura/pecas';
import type {PassoDoPlano, SessaoNoModelo, VetoRegistro} from '../../estado/modelo';
import {formatarDuracao, formatarHora, nomeDoModelo} from '../../estado/formatos';

const anel = {outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento} as const;

/** O raciocínio do modelo: uma linha recolhida; aberta mostra o texto em cinza. */
export function BlocoDeRaciocinio({texto, aberto: abertoInicial = false}: {texto: string; aberto?: boolean}) {
	const [aberto, setAberto] = useState(abertoInicial);
	const linhas = texto.split('\n').filter((l) => l.trim() !== '').length;
	return (
		<Coluna e={{gap: espaco[1]}} nome="BlocoDeRaciocinio" testId="bloco-de-raciocinio">
			<Button
				onClick={() => setAberto((a) => !a)}
				aria-expanded={aberto}
				style={estilo({display: 'flex', flexDirection: 'row', alignItems: 'center', gap: espaco[2], height: 24, alignSelf: 'start', paddingLeft: espaco[1], paddingRight: espaco[2], borderRadius: raio.md, cursor: 'pointer', hover: {backgroundColor: cor.tintHover}, focusVisible: anel}, 'BlocoDeRaciocinio.botao')}
			>
				<Icone nome={aberto ? 'chevron-down' : 'chevron-right'} tamanho={14} cor="textPlaceholder" />
				<Icone nome="brain" tamanho={14} cor="textPlaceholder" />
				<TextoPx tamanho={12} linha={14} cor="textPlaceholder" fixo>{`Raciocínio · ${linhas} ${linhas === 1 ? 'linha' : 'linhas'}`}</TextoPx>
			</Button>
			{aberto && (
				<Caixa e={{paddingLeft: espaco[4], paddingTop: espaco[1], paddingBottom: espaco[1], borderLeftWidth: 1, borderColor: cor.divider, marginLeft: 10}}>
					<TextoPx tamanho={13} linha={19} cor="textMuted">{texto}</TextoPx>
				</Caixa>
			)}
		</Coluna>
	);
}

/** O plano do pi: os passos e quais já foram. Fica acima do composer enquanto há passo por fazer. */
export function PlanoDoPi({passos}: {passos: readonly PassoDoPlano[]}) {
	const feitos = passos.filter((p) => p.feito).length;
	return (
		<Coluna e={{gap: espaco[2], padding: espaco[3], backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg}} nome="PlanoDoPi" testId="plano-do-pi">
			<Linha e={{alignItems: 'center', justifyContent: 'space-between'}}>
				<Linha e={{alignItems: 'center', gap: espaco[2]}}>
					<Icone nome="list-checks" tamanho={14} cor="textMuted" />
					<TextoPx tamanho={13} linha={16} peso={500} fixo>Plano</TextoPx>
				</Linha>
				<TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" fixo>{`${feitos} de ${passos.length}`}</TextoPx>
			</Linha>
			{passos.map((p, i) => (
				<Linha key={i} e={{alignItems: 'center', gap: espaco[2]}}>
					<Icone nome={p.feito ? 'circle-check' : 'circle'} tamanho={14} cor={p.feito ? 'successStrong' : 'textPlaceholder'} />
					<TextoPx tamanho={13} linha={16} cor={p.feito ? 'textMuted' : 'text'}>{p.texto}</TextoPx>
				</Linha>
			))}
		</Coluna>
	);
}

/** "pi pensando · 42 s": o fim da conversa enquanto o turno anda sem texto nem ferramenta à vista. */
export function LinhaDeAtividade({texto, onParar}: {texto: string; onParar?: () => void}) {
	return (
		<Linha e={{alignItems: 'center', gap: espaco[2], height: 28}} nome="LinhaDeAtividade" testId="linha-de-atividade">
			<Indicador tamanho={14} cor="infoStrong" />
			<TextoPx tamanho={13} linha={16} cor="infoText" fixo>{texto}</TextoPx>
			{onParar && <Caixa e={{flexGrow: 1}} />}
			{onParar && <Botao familia="comBorda" tamanho="sm" onClick={onParar} testId="atividade-parar">Parar</Botao>}
		</Linha>
	);
}

/**
 * A meta da sessão: o pi segue sozinho até a condição valer e só para antes de um portão. Discreta, acima do composer; o botão a cancela
 * (Parar também). `texto` é a condição ("até o próximo portão").
 */
export function ChipDeMeta({texto, onCancelar}: {texto: string; onCancelar: () => void}) {
	return (
		<Linha e={{alignItems: 'center', gap: espaco[2], height: 32, paddingLeft: espaco[3], paddingRight: espaco[1], backgroundColor: cor.fill1, borderRadius: raio.lg}} nome="ChipDeMeta" testId="chip-de-meta">
			<Icone nome="target" tamanho={14} cor="accentText" />
			<TextoPx tamanho={13} linha={16} cor="text" fixo>{`Meta: ${texto}`}</TextoPx>
			<TextoPx tamanho={12} linha={16} cor="textPlaceholder" truncar>o pi segue sozinho; parar também cancela</TextoPx>
			<Caixa e={{flexGrow: 1}} />
			<Botao familia="semBorda" tamanho="sm" onClick={onCancelar} testId="meta-cancelar">Cancelar meta</Botao>
		</Linha>
	);
}

/** O turno que você interrompeu: cinza, com Continuar. */
export function ParadoPorVoce({em, onContinuar}: {em: number; onContinuar: () => void}) {
	return (
		<Linha e={{alignItems: 'center', gap: espaco[2], height: 40, paddingLeft: espaco[3], paddingRight: espaco[2], backgroundColor: cor.fill1, borderRadius: raio.lg}} nome="ParadoPorVoce" testId="parado-por-voce">
			<Icone nome="square" tamanho={14} cor="textMuted" />
			<Caixa e={{flexGrow: 1, minWidth: 0}}>
				<TextoPx tamanho={13} linha={16} cor="textMuted" truncar>{`Parado por você às ${formatarHora(em)}`}</TextoPx>
			</Caixa>
			<Botao familia="comBorda" tamanho="sm" onClick={onContinuar} testId="parado-continuar">Continuar</Botao>
		</Linha>
	);
}

/** O veto da auditoria: o core apontou uma mudança fora das regras e o Estúdio sempre pergunta antes de desfazer. */
export function AvisoDeVeto({veto, onDesfazer, onManter}: {veto: VetoRegistro; onDesfazer: () => void; onManter: () => void}) {
	return (
		<Coluna e={{gap: espaco[2], padding: espaco[3], backgroundColor: cor.warnBg, borderRadius: raio.lg}} nome="AvisoDeVeto" testId={`aviso-de-veto-${veto.veto}`}>
			<Linha e={{alignItems: 'center', gap: espaco[2]}}>
				<Icone nome="shield-alert" tamanho={16} cor="warnStrong" />
				<TextoPx tamanho={13} linha={16} peso={500} cor="warnText">A auditoria apontou uma mudança fora das regras</TextoPx>
			</Linha>
			<TextoPx tamanho={13} linha={19} cor="warnText">{`${veto.ferramenta}: ${veto.motivo}`}</TextoPx>
			<Linha e={{alignItems: 'center', gap: espaco[2]}}>
				<Botao familia="comBorda" tamanho="sm" icone="undo-2" onClick={onDesfazer} testId="veto-desfazer">Desfazer a mudança</Botao>
				<Botao familia="semBorda" tamanho="sm" onClick={onManter} testId="veto-manter">Manter</Botao>
			</Linha>
			<TextoPx tamanho={11} linha={15} familia="mono" cor="warnText">{`veto ${veto.veto} · camada ${veto.camada} · nada foi desfeito`}</TextoPx>
		</Coluna>
	);
}

/** Outra sessão trabalhando em paralelo (o revisor): o chat continua seu, e dá para acompanhar. */
export function SessaoDePapel({sessao, agora, onAcompanhar}: {sessao: SessaoNoModelo; agora: number; onAcompanhar?: () => void}) {
	const papel = sessao.papel ?? 'sessão';
	const nome = papel === 'revisor' ? 'Revisão de contexto limpo' : papel;
	return (
		<Linha e={{alignItems: 'center', gap: espaco[3], padding: espaco[3], borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg}} nome="SessaoDePapel" testId="sessao-de-papel">
			<Indicador tamanho={16} cor="infoStrong" />
			<Coluna e={{flexGrow: 1, minWidth: 0, gap: 1}}>
				<TextoPx tamanho={13} linha={16} peso={500} truncar>{`${nome} · ${formatarDuracao(agora - (sessao.turno?.inicio ?? agora))}`}</TextoPx>
				<TextoPx tamanho={12} linha={14} cor="textMuted" truncar>{`${papel} · ${nomeDoModelo(sessao.modelo)} · trabalhando`}</TextoPx>
			</Coluna>
			<Botao familia="comBorda" tamanho="sm" onClick={onAcompanhar} testId="papel-acompanhar">Acompanhar</Botao>
		</Linha>
	);
}

/** O primeiro pedido: três exemplos que preenchem o composer. */
export function SugestoesDoPedido({sugestoes, onEscolher}: {sugestoes: readonly string[]; onEscolher: (texto: string) => void}) {
	return (
		<Coluna e={{gap: espaco[2], width: '100%', maxWidth: 520}} nome="SugestoesDoPedido">
			{sugestoes.map((s) => (
				<Button
					key={s}
					onClick={() => onEscolher(s)}
					testId={`sugestao-${s.slice(0, 12)}`}
					style={estilo({display: 'flex', flexDirection: 'row', alignItems: 'center', gap: espaco[3], height: 34, paddingLeft: espaco[3], paddingRight: espaco[3], borderWidth: 1, borderColor: cor.border, borderRadius: raio.md, cursor: 'pointer', hover: {borderColor: cor.borderHover, backgroundColor: cor.tintHover}, focusVisible: anel}, 'SugestoesDoPedido.item')}
				>
					<Icone nome="corner-down-right" tamanho={14} cor="textPlaceholder" />
					<Caixa e={{flexGrow: 1, minWidth: 0}}>
						<TextoPx tamanho={13} linha={16} truncar fixo>{s}</TextoPx>
					</Caixa>
				</Button>
			))}
		</Coluna>
	);
}
