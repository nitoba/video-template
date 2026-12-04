// A moldura comum dos diálogos das telas. Ao vivo é o `Dialogo` do GPUIX (camada de janela inteira, foco preso, Esc
// fecha). Na galeria (`estatico`) é a mesma superfície sobre um véu desenhado no quadro da tela: o GPUIX só tem uma
// camada de diálogo por janela, e a captura fora da tela não a mostraria por cima de uma seção.
import type {ReactNode} from 'react';
import * as Primitivo from '@gpuix/react/dialog';
import {Caixa, CartaoDeDialogo, Dialogo} from '../../componentes/base';
import {estilo} from '../../tema/estilo';
import {cor} from '../../tema/tokens';

export interface MolduraDeDialogoProps {
	estatico?: boolean;
	aberto: boolean;
	onMudar: (aberto: boolean) => void;
	titulo: string;
	descricao?: string;
	acoes?: ReactNode;
	largura?: number;
	prenderCliqueNoFundo?: boolean;
	children?: ReactNode;
}

/** O véu da janela e o conteúdo centrado em cima do quadro da tela (o pai precisa ser `position: relative`). */
export function Sobreposicao({children, topo}: {children: ReactNode; topo?: number}) {
	return (
		<Caixa
			e={{position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: topo === undefined ? 'center' : 'start', paddingTop: topo ?? 0, backgroundColor: cor.overlay}}
			nome="Sobreposicao"
		>
			{children}
		</Caixa>
	);
}

export function MolduraDeDialogo({estatico, aberto, onMudar, titulo, descricao, acoes, largura = 480, prenderCliqueNoFundo, children}: MolduraDeDialogoProps) {
	if (!aberto) return null;
	if (estatico) {
		return (
			<Sobreposicao>
				<CartaoDeDialogo titulo={titulo} descricao={descricao} acoes={acoes} largura={largura}>
					{children}
				</CartaoDeDialogo>
			</Sobreposicao>
		);
	}
	return (
		<Dialogo aberto={aberto} onMudar={onMudar} titulo={titulo} descricao={descricao} acoes={acoes} largura={largura} prenderCliqueNoFundo={prenderCliqueNoFundo}>
			{children}
		</Dialogo>
	);
}

/** Um diálogo com superfície própria (configurações, diferença): ao vivo a camada do GPUIX, na galeria o véu do quadro. */
export function CamadaDeDialogo({estatico, aberto, onFechar, children, titulo}: {estatico?: boolean; aberto: boolean; onFechar: () => void; titulo: string; children: ReactNode}) {
	if (!aberto) return null;
	if (estatico) return <Sobreposicao>{children}</Sobreposicao>;
	return (
		<Primitivo.Root open={aberto} onOpenChange={(a) => !a && onFechar()}>
			<Primitivo.Portal>
				<Primitivo.Backdrop style={estilo({backgroundColor: cor.overlay}, 'CamadaDeDialogo.fundo')} />
				<Primitivo.Popup style={estilo({display: 'flex', flexDirection: 'column'}, 'CamadaDeDialogo.popup')}>
					<Primitivo.Title>
						<Caixa e={{height: 0, overflow: 'hidden'}} nome={titulo} />
					</Primitivo.Title>
					{children}
				</Primitivo.Popup>
			</Primitivo.Portal>
		</Primitivo.Root>
	);
}
