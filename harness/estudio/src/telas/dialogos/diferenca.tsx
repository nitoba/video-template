// A diferença de uma aprovação vencida (docs/harness/referencias, quadro 6.3): o arquivo mudou depois que você aprovou.
// Lado a lado ou unificado, linha por linha. Nada foi bloqueado: só avisa, e "Pedir nova aprovação" é opcional.
import {useMemo, useState} from 'react';
import {cor, espaco, raio, sombra} from '../../tema/tokens';
import {estilo} from '../../tema/estilo';
import {Botao, Caixa, Coluna, Linha, Segmentado} from '../../componentes/base';
import {TextoPx} from '../../componentes/moldura/pecas';
import type {Arquivos} from '../../estado/arquivos';
import {hashCurto} from '../../estado/formatos';
import type {VideoNoModelo} from '../../estado/modelo';
import {CamadaDeDialogo} from './moldura-de-dialogo';

export interface LinhaDeDiferenca {
	tipo: 'igual' | 'removida' | 'adicionada';
	n: number;
	texto: string;
}
export interface LinhaPareada {
	esq?: LinhaDeDiferenca;
	dir?: LinhaDeDiferenca;
}

/** A diferença por linhas (maior subsequência comum). Devolve as linhas pareadas lado a lado: uma troca fica na mesma altura. */
export function diferencaDeLinhas(antes: string, depois: string): LinhaPareada[] {
	const a = antes.split('\n');
	const b = depois.split('\n');
	const m = a.length;
	const n = b.length;
	const t: number[][] = Array.from({length: m + 1}, () => Array<number>(n + 1).fill(0));
	for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) t[i]![j] = a[i] === b[j] ? t[i + 1]![j + 1]! + 1 : Math.max(t[i + 1]![j]!, t[i]![j + 1]!);
	const linhas: LinhaPareada[] = [];
	let removidas: LinhaDeDiferenca[] = [];
	let adicionadas: LinhaDeDiferenca[] = [];
	const soltar = () => {
		for (let k = 0; k < Math.max(removidas.length, adicionadas.length); k++) linhas.push({esq: removidas[k], dir: adicionadas[k]});
		removidas = [];
		adicionadas = [];
	};
	let i = 0;
	let j = 0;
	while (i < m || j < n) {
		if (i < m && j < n && a[i] === b[j]) {
			soltar();
			linhas.push({esq: {tipo: 'igual', n: i + 1, texto: a[i]!}, dir: {tipo: 'igual', n: j + 1, texto: b[j]!}});
			i++;
			j++;
		} else if (j < n && (i === m || t[i]![j + 1]! >= t[i + 1]![j]!)) {
			adicionadas.push({tipo: 'adicionada', n: j + 1, texto: b[j]!});
			j++;
		} else {
			removidas.push({tipo: 'removida', n: i + 1, texto: a[i]!});
			i++;
		}
	}
	soltar();
	return linhas;
}

export const contarMudancas = (l: readonly LinhaPareada[]) => ({mais: l.filter((x) => x.dir?.tipo === 'adicionada').length, menos: l.filter((x) => x.esq?.tipo === 'removida').length});

/** Só as linhas perto das mudanças (duas de contexto), como um `git diff` curto. */
export function comContexto(linhas: readonly LinhaPareada[], contexto = 2): LinhaPareada[] {
	const muda = linhas.map((l) => l.esq?.tipo !== 'igual' || l.dir?.tipo !== 'igual');
	return linhas.filter((_, i) => muda.slice(Math.max(0, i - contexto), i + contexto + 1).some(Boolean));
}

const FUNDO = {removida: cor.dangerBg, adicionada: cor.successBg, igual: 'transparent'} as const;
const TEXTO = {removida: 'dangerText', adicionada: 'successText', igual: 'text'} as const;

function Celula({l, sinal}: {l?: LinhaDeDiferenca; sinal?: boolean}) {
	return (
		<Linha e={{alignItems: 'center', height: 24, gap: espaco[3], paddingLeft: espaco[3], paddingRight: espaco[3], backgroundColor: l ? FUNDO[l.tipo] : cor.fill1}} nome="Diferenca.celula">
			<Caixa e={{width: 24, flexShrink: 0}}>
				<TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" fixo alinhar="right">{l ? String(l.n) : ''}</TextoPx>
			</Caixa>
			{sinal && l && <TextoPx tamanho={12} linha={16} familia="mono" cor={TEXTO[l.tipo]} fixo>{l.tipo === 'adicionada' ? '+' : l.tipo === 'removida' ? '-' : ' '}</TextoPx>}
			<Caixa e={{flexGrow: 1, minWidth: 0}}>
				<TextoPx tamanho={12} linha={16} familia="mono" cor={l ? TEXTO[l.tipo] : 'text'} truncar>{l?.texto === '' ? ' ' : (l?.texto ?? '')}</TextoPx>
			</Caixa>
		</Linha>
	);
}

export interface DiferencaDoDialogoProps {
	aberta: boolean;
	onFechar: () => void;
	video: VideoNoModelo | undefined;
	arquivos: Arquivos;
	onPedirNova: (fase: string) => void;
	estatico?: boolean;
	modoInicial?: 'lado' | 'unificado';
}

export function DiferencaDoDialogo({aberta, onFechar, video, arquivos, onPedirNova, estatico, modoInicial = 'lado'}: DiferencaDoDialogoProps) {
	const [modo, setModo] = useState(modoInicial);
	const vencido = (Object.entries(video?.estado?.portoes ?? {}) as [string, {situacao: string; aprovado?: {caminho: string; hash: string}; atual?: string}][]).find(([, p]) => p.situacao === 'vencido');
	const aprovado = vencido?.[1].aprovado;
	const antes = aprovado ? arquivos.antes(aprovado.caminho, aprovado.hash) : undefined;
	const depois = aprovado ? arquivos.texto(aprovado.caminho) : undefined;
	const linhas = useMemo(() => (antes !== undefined && depois !== undefined ? comContexto(diferencaDeLinhas(antes, depois)) : []), [antes, depois]);
	const {mais, menos} = contarMudancas(linhas);
	const arquivo = aprovado?.caminho.split('/').at(-1) ?? 'arquivo';
	return (
		<CamadaDeDialogo estatico={estatico} aberto={aberta} onFechar={onFechar} titulo="Diferença">
			<div testId="diferenca" style={estilo({display: 'flex', flexDirection: 'column', width: 1100, height: 760, backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderRadius: raio.xl, boxShadow: sombra.shadowStrong}, 'Diferenca.cartao')}>
				<Linha e={{alignItems: 'center', justifyContent: 'space-between', gap: espaco[4], padding: espaco[5], paddingBottom: espaco[4], flexShrink: 0}}>
					<Coluna e={{gap: espaco[1], minWidth: 0, flexShrink: 1}}>
						<TextoPx tamanho={17} linha={24} familia="display" peso={600} truncar>{`${arquivo} mudou depois que você aprovou`}</TextoPx>
						<TextoPx tamanho={11} linha={15} familia="mono" cor="textPlaceholder" truncar>{aprovado ? `aprovado ${hashCurto(aprovado.hash)} → agora ${hashCurto(vencido![1].atual ?? '')}${antes !== undefined ? ` · +${mais} -${menos} linhas` : ''}` : ''}</TextoPx>
					</Coluna>
					<Linha e={{alignItems: 'center', gap: espaco[2], flexShrink: 0}}>
						<Segmentado tamanho="sm" opcoes={[{valor: 'lado', rotulo: 'Lado a lado'}, {valor: 'unificado', rotulo: 'Unificado'}]} valor={modo} onMudar={(v) => setModo(v as 'lado' | 'unificado')} testId="diferenca-modo" />
						<Botao familia="semBorda" tamanho="sm" somenteIcone icone="x" rotuloAcessivel="Fechar" onClick={onFechar} testId="diferenca-fechar" />
					</Linha>
				</Linha>
				<div style={estilo({flexGrow: 1, minHeight: 0, overflowY: 'scroll', backgroundColor: cor.surface, borderTopWidth: 1, borderBottomWidth: 1, borderColor: cor.divider, scrollbarColor: cor.border, scrollbarWidth: 6}, 'Diferenca.corpo')}>
					{linhas.length === 0 ? (
						<Coluna e={{padding: espaco[6], gap: espaco[2]}}>
							<TextoPx tamanho={14} linha={18} peso={500}>O Estúdio não tem o texto que você aprovou.</TextoPx>
							<TextoPx tamanho={13} linha={19} cor="textMuted">O core guarda a cópia de cada aprovação de texto, mas esta é anterior a isso, ou o arquivo é binário ou grande demais. Compare com o git: git diff -- {aprovado?.caminho ?? ''}</TextoPx>
						</Coluna>
					) : modo === 'lado' ? (
						<Linha nome="Diferenca.lado">
							<Coluna e={{width: '50%', borderRightWidth: 1, borderColor: cor.divider}}>
								<Caixa e={{height: 28, paddingLeft: espaco[3], display: 'flex', justifyContent: 'center'}}>
									<TextoPx tamanho={11} linha={15} familia="mono" cor="textMuted">{`aprovado · ${hashCurto(aprovado!.hash)}`}</TextoPx>
								</Caixa>
								{linhas.map((l, i) => <Celula key={i} l={l.esq} />)}
							</Coluna>
							<Coluna e={{width: '50%'}}>
								<Caixa e={{height: 28, paddingLeft: espaco[3], display: 'flex', justifyContent: 'center'}}>
									<TextoPx tamanho={11} linha={15} familia="mono" cor="textMuted">{`agora · ${hashCurto(vencido![1].atual ?? '')}`}</TextoPx>
								</Caixa>
								{linhas.map((l, i) => <Celula key={i} l={l.dir} />)}
							</Coluna>
						</Linha>
					) : (
						<Coluna nome="Diferenca.unificado">
							{linhas.flatMap((l, i) => [l.esq?.tipo === 'removida' ? <Celula key={`e${i}`} l={l.esq} sinal /> : l.esq?.tipo === 'igual' ? <Celula key={`e${i}`} l={l.esq} sinal /> : null, l.dir?.tipo === 'adicionada' ? <Celula key={`d${i}`} l={l.dir} sinal /> : null])}
						</Coluna>
					)}
				</div>
				<Linha e={{alignItems: 'center', justifyContent: 'space-between', gap: espaco[4], padding: espaco[4], paddingLeft: espaco[5], paddingRight: espaco[5], flexShrink: 0}}>
					<Caixa e={{flexGrow: 1, minWidth: 0}}>
						<TextoPx tamanho={13} linha={19} cor="textMuted">Nada foi bloqueado: o pi seguiu. Se a mudança for de direção, peça uma nova aprovação.</TextoPx>
					</Caixa>
					<Linha e={{gap: espaco[2], flexShrink: 0}}>
						<Botao familia="comBorda" onClick={onFechar} testId="diferenca-ignorar">Ignorar</Botao>
						<Botao familia="comBorda" icone="rotate-ccw" onClick={() => (onPedirNova(vencido?.[0] ?? ''), onFechar())} testId="diferenca-pedir-nova">Pedir nova aprovação</Botao>
					</Linha>
				</Linha>
			</div>
		</CamadaDeDialogo>
	);
}
