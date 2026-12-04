// A barra do painel do vídeo: as abas "Vídeo" e "Produto <estado>" e o botão que recolhe o painel.
import {Button} from '@gpuix/react/button';
import {cor, espaco, raio} from '../../tema/tokens';
import {anelDeFoco} from '../../tema/derivados';
import {estilo} from '../../tema/estilo';
import {Botao, Icone, Linha} from '../../componentes/base';
import {TextoPx} from '../../componentes/moldura/pecas';

export interface AbasDoPainelProps {
	aba: 'video' | 'produto';
	/** O estado do produto em mono, ao lado do nome: "desligado", "ao vivo", "capturando 3 de 6". */
	produtoEstado: string;
	onAba: (aba: 'video' | 'produto') => void;
	onRecolher: () => void;
}

const anel = {outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento} as const;

function Aba({ativa, icone, rotulo, sufixo, onClick, testId}: {ativa: boolean; icone: string; rotulo: string; sufixo?: string; onClick: () => void; testId: string}) {
	return (
		<Button
			onClick={onClick}
			testId={testId}
			aria-selected={ativa}
			style={estilo(
				{
					display: 'flex',
					flexDirection: 'row',
					alignItems: 'center',
					gap: espaco[2],
					height: 32,
					paddingLeft: espaco[3],
					paddingRight: espaco[3],
					borderRadius: raio.md,
					backgroundColor: ativa ? cor.fill1 : 'transparent',
					borderWidth: 1,
					borderColor: ativa ? cor.border : 'transparent',
					cursor: 'pointer',
					...(!ativa && {hover: {backgroundColor: cor.tintHover}}),
					active: {backgroundColor: cor.tintPressed},
					focusVisible: anel,
				},
				'AbasDoPainel.aba',
			)}
		>
			<Icone nome={icone} tamanho={16} cor={ativa ? 'text' : 'textMuted'} />
			<TextoPx tamanho={13} linha={16} peso={500} cor={ativa ? 'text' : 'textMuted'} fixo>{rotulo}</TextoPx>
			{sufixo && <TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" fixo>{sufixo}</TextoPx>}
		</Button>
	);
}

export function AbasDoPainel({aba, produtoEstado, onAba, onRecolher}: AbasDoPainelProps) {
	return (
		<Linha e={{alignItems: 'center', justifyContent: 'space-between', height: 44, flexShrink: 0, paddingLeft: espaco[3], paddingRight: espaco[3], borderBottomWidth: 1, borderColor: cor.divider}} nome="AbasDoPainel" testId="abas-do-painel">
			<Linha e={{alignItems: 'center', gap: espaco[1]}}>
				<Aba ativa={aba === 'video'} icone="clapperboard" rotulo="Vídeo" onClick={() => onAba('video')} testId="aba-video" />
				<Aba ativa={aba === 'produto'} icone="globe" rotulo="Produto" sufixo={produtoEstado} onClick={() => onAba('produto')} testId="aba-produto" />
			</Linha>
			<Botao familia="semBorda" tamanho="sm" somenteIcone icone="panel-right-close" rotuloAcessivel="Recolher o painel" dica="Recolher o painel" atalho="Ctrl \" onClick={onRecolher} testId="painel-recolher" />
		</Linha>
	);
}
