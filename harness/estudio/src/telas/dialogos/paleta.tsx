// A paleta Ctrl K (docs/harness/referencias/paleta.png, estados 4.2): busca vídeos e comandos num só campo. Setas movem o
// realce, Enter aciona, Esc fecha. Comandos que não valem agora ficam apagados e dizem por quê. Só comandos do humano.
import {useMemo, useState} from 'react';
import * as Primitivo from '@gpuix/react/dialog';
import {Button} from '@gpuix/react/button';
import type {KeyEvent} from '@gpuix/native/host';
import {cor, espaco, raio, sombra} from '../../tema/tokens';
import {anelDeFoco} from '../../tema/derivados';
import {estilo} from '../../tema/estilo';
import {Caixa, Coluna, Icone, Linha} from '../../componentes/base';
import {Selo, TextoPx} from '../../componentes/moldura/pecas';
import {Sobreposicao} from './moldura-de-dialogo';
import {destacar, filtrarPaleta, moverSelecao, ROTULO_DO_GRUPO, type ItemDaPaleta} from './paleta-logica';

export interface PaletaProps {
	aberta: boolean;
	onFechar: () => void;
	itens: readonly ItemDaPaleta[];
	onExecutar: (id: string) => void;
	estatico?: boolean;
	inicial?: {busca?: string; indice?: number};
}

const LARGURA = 560;
const temaDoCampo = {caret: cor.focus, text: cor.text, textFaint: cor.textPlaceholder, textMuted: cor.textMuted} as const;
const anel = {outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: -2} as const;

export function Paleta({aberta, onFechar, itens, onExecutar, estatico, inicial}: PaletaProps) {
	if (!aberta) return null;
	if (estatico) {
		return (
			<Sobreposicao topo={120}>
				<CartaoDaPaleta itens={itens} onFechar={onFechar} onExecutar={onExecutar} inicial={inicial} />
			</Sobreposicao>
		);
	}
	return (
		<Primitivo.Root open={aberta} onOpenChange={(a) => !a && onFechar()}>
			<Primitivo.Portal style={estilo({alignItems: 'start', paddingTop: 120}, 'Paleta.camada')}>
				<Primitivo.Backdrop style={estilo({backgroundColor: cor.overlay}, 'Paleta.fundo')} />
				<Primitivo.Popup style={estilo({display: 'flex', flexDirection: 'column'}, 'Paleta.popup')}>
					<Primitivo.Title>
						<Caixa e={{height: 0, overflow: 'hidden'}} />
					</Primitivo.Title>
					<CartaoDaPaleta itens={itens} onFechar={onFechar} onExecutar={onExecutar} inicial={inicial} />
				</Primitivo.Popup>
			</Primitivo.Portal>
		</Primitivo.Root>
	);
}

function CartaoDaPaleta({itens, onFechar, onExecutar, inicial}: Pick<PaletaProps, 'itens' | 'onFechar' | 'onExecutar' | 'inicial'>) {
	const [busca, setBusca] = useState(inicial?.busca ?? '');
	const [indiceBruto, setIndice] = useState(inicial?.indice);
	const visiveis = useMemo(() => filtrarPaleta(itens, busca), [itens, busca]);
	const primeiro = moverSelecao(visiveis, -1, 1);
	const indice = indiceBruto !== undefined && visiveis[indiceBruto] && !visiveis[indiceBruto]!.desabilitado ? indiceBruto : primeiro;

	const executar = (n: number) => {
		const item = visiveis[n];
		if (!item || item.desabilitado) return;
		onFechar();
		onExecutar(item.id);
	};
	const aoTeclar = (e: KeyEvent) => {
		const k = e.key;
		if (k === 'down') (e.preventDefault(), setIndice(moverSelecao(visiveis, indice, 1)));
		else if (k === 'up') (e.preventDefault(), setIndice(moverSelecao(visiveis, indice, -1)));
		else if (k === 'enter') (e.preventDefault(), executar(indice));
		else if (k === 'escape') (e.preventDefault(), onFechar());
	};

	let grupoAtual: string | undefined;
	return (
		<div testId="paleta" onKeyDown={aoTeclar} style={estilo({width: LARGURA, display: 'flex', flexDirection: 'column', backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderRadius: raio.xl, boxShadow: sombra.shadowStrong}, 'Paleta.cartao')}>
			<Linha e={{alignItems: 'center', gap: espaco[3], height: 52, paddingLeft: espaco[4], paddingRight: espaco[3], borderBottomWidth: 1, borderColor: cor.divider}} nome="Paleta.busca">
				<Icone nome="search" tamanho={16} cor="textMuted" />
				<input
					testId="paleta-busca"
					value={busca}
					placeholder="Buscar vídeo ou comando"
					theme={temaDoCampo}
					onChange={(e) => {
						setBusca(e.value ?? '');
						setIndice(undefined);
					}}
					style={estilo({flexGrow: 1, minWidth: 0, fontFamily: 'Rubik', fontSize: 16, lineHeight: 22, fontWeight: 400, color: cor.text}, 'Paleta.input')}
				/>
				<Caixa e={{paddingLeft: espaco[2], paddingRight: espaco[2], height: 20, display: 'flex', alignItems: 'center', backgroundColor: cor.fill1, borderWidth: 1, borderColor: cor.border, borderRadius: raio.sm}}>
					<TextoPx tamanho={11} linha={15} familia="mono" cor="textMuted" fixo>Esc</TextoPx>
				</Caixa>
			</Linha>
			{visiveis.length === 0 ? (
				<Coluna e={{alignItems: 'center', gap: espaco[1], paddingTop: espaco[6], paddingBottom: espaco[6]}} nome="Paleta.vazio" testId="paleta-sem-resultado">
					<TextoPx tamanho={14} linha={18} peso={500} cor="textMuted">{`Nada com “${busca.trim()}”`}</TextoPx>
					<TextoPx tamanho={12} linha={16} cor="textPlaceholder">Busque pelo título do vídeo ou pelo nome do comando.</TextoPx>
				</Coluna>
			) : (
				<Coluna e={{padding: espaco[2], gap: 2}} nome="Paleta.lista">
					{visiveis.map((item, n) => {
						const novoGrupo = item.grupo !== grupoAtual;
						grupoAtual = item.grupo;
						return (
							<Coluna key={item.id} e={{gap: 2}}>
								{novoGrupo && (
									<Caixa e={{paddingLeft: espaco[2], paddingTop: n === 0 ? espaco[1] : espaco[3], paddingBottom: espaco[1]}}>
										<TextoPx tamanho={12} linha={14} cor="textPlaceholder" fixo>{ROTULO_DO_GRUPO[item.grupo]}</TextoPx>
									</Caixa>
								)}
								<LinhaDaPaleta item={item} busca={busca} selecionada={n === indice} onEscolher={() => executar(n)} onPassar={() => setIndice(n)} />
							</Coluna>
						);
					})}
				</Coluna>
			)}
			<Linha e={{alignItems: 'center', gap: espaco[4], height: 32, paddingLeft: espaco[4], borderTopWidth: 1, borderColor: cor.divider}} nome="Paleta.rodape">
				{['↑↓ mover', 'Enter abrir', 'Esc fechar'].map((t) => (
					<TextoPx key={t} tamanho={11} linha={15} familia="mono" cor="textPlaceholder" fixo>{t}</TextoPx>
				))}
			</Linha>
		</div>
	);
}

function LinhaDaPaleta({item, busca, selecionada, onEscolher, onPassar}: {item: ItemDaPaleta; busca: string; selecionada: boolean; onEscolher: () => void; onPassar: () => void}) {
	const apagado = Boolean(item.desabilitado);
	const d = destacar(item.titulo, busca);
	const corDoTitulo = apagado ? 'textDisabled' : 'text';
	return (
		<Button
			onClick={onEscolher}
			onMouseEnter={onPassar}
			testId={`paleta-item-${item.id}`}
			aria-selected={selecionada}
			style={estilo(
				{
					display: 'flex',
					flexDirection: 'row',
					alignItems: 'center',
					gap: espaco[3],
					width: '100%',
					height: 38,
					paddingLeft: espaco[2],
					paddingRight: espaco[2],
					borderRadius: raio.md,
					backgroundColor: selecionada ? cor.tintSelected : 'transparent',
					cursor: apagado ? 'default' : 'pointer',
					focusVisible: anel,
				},
				'Paleta.linha',
			)}
		>
			<Icone nome={item.icone} tamanho={16} cor={apagado ? 'textDisabled' : 'textMuted'} />
			<Linha e={{alignItems: 'center', gap: espaco[2], flexGrow: 1, minWidth: 0}}>
				<Linha e={{alignItems: 'center', flexShrink: 0}}>
					{d.antes !== '' && <TextoPx tamanho={14} linha={18} cor={corDoTitulo} fixo>{d.antes}</TextoPx>}
					{d.bate !== '' && <TextoPx tamanho={14} linha={18} cor="accentText" fixo>{d.bate}</TextoPx>}
					{d.depois !== '' && <TextoPx tamanho={14} linha={18} cor={corDoTitulo} fixo>{d.depois}</TextoPx>}
				</Linha>
				{item.detalhe && <TextoPx tamanho={12} linha={16} cor={apagado ? 'textDisabled' : 'textPlaceholder'} truncar fixo e={{flexShrink: 1, minWidth: 0}}>{item.detalhe}</TextoPx>}
			</Linha>
			{item.etiqueta && <Selo tom="apagado" variante="legado">{item.etiqueta}</Selo>}
			{item.atalho && !item.etiqueta && !selecionada && (
				<Caixa e={{height: 20, display: 'flex', alignItems: 'center', paddingLeft: espaco[2], paddingRight: espaco[2], backgroundColor: cor.fill1, borderRadius: raio.sm}}>
					<TextoPx tamanho={11} linha={15} familia="mono" cor="textMuted" fixo>{item.atalho}</TextoPx>
				</Caixa>
			)}
			{selecionada && !apagado && <Icone nome="corner-down-left" tamanho={14} cor="textMuted" />}
		</Button>
	);
}
