// O diálogo de novo vídeo (docs/harness/referencias/novo_video.png, estados 3.2): só o título é obrigatório; o resto nasce
// com os padrões do template, como `bun run novo`. O slug vem do título e dá para editar; um slug que já existe (inclusive
// de um vídeo legado) deixa Criar indisponível. Marca, estilo, formato e narração seguem tipados até o `bun run novo`.
import {useEffect, useRef, useState} from 'react';
import {Botao, Caixa, CampoTexto, Coluna, Icone, Interruptor, Linha, Segmentado, Select, Texto} from '../../componentes/base';
import {cor, espaco, raio} from '../../tema/tokens';
import type {NovoVideo} from '../../estado/comandos';
import type {EstiloDoVideo} from '../../estado/tipos-do-core';
import type {Resposta} from '../../ponte/contrato';
import {MolduraDeDialogo} from './moldura-de-dialogo';

/** `Exportação em lote` vira `exportacao-em-lote`. */
export function slugDoTitulo(titulo: string): string {
	return titulo
		.toLowerCase()
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/** As marcas de `src/brands/` quando o ambiente não sabe quais são (a galeria). */
export const MARCAS = [
	{valor: 'agrotrace', rotulo: 'agrotrace'},
	{valor: 'pectrace', rotulo: 'pectrace'},
] as const;
export const MARCA_PADRAO = 'agrotrace';

export interface NovoVideoDialogoProps {
	aberto: boolean;
	onMudar: (aberto: boolean) => void;
	/** Os slugs que já existem (em andamento e legados). */
	slugsExistentes: readonly string[];
	/** Quais dos existentes são de vídeos legados, para a mensagem do erro. */
	legados?: readonly string[];
	onCriar: (v: NovoVideo) => Promise<Resposta>;
	/** Depois de criar: abrir o vídeo novo. */
	onCriado?: (slug: string) => void;
	/** Os ids de `src/brands/`; sem eles, `MARCAS`. */
	marcas?: readonly string[];
	estatico?: boolean;
	/** Estado inicial, para a galeria. */
	inicial?: {titulo?: string; slug?: string; marca?: string; estilo?: EstiloDoVideo; vertical?: boolean; narracao?: boolean; criando?: boolean; erro?: string};
}

/**
 * Pede a criação e aplica a resposta só se o diálogo ainda está na abertura que a pediu. Fechar e abrir de novo enquanto a ponte
 * cria é outra abertura: a resposta atrasada da anterior não fecha o diálogo novo nem põe nele o erro de outro pedido.
 */
export async function criarNestaAbertura(abertura: () => number, pedir: () => Promise<Resposta>, aplicar: (r: Resposta) => void): Promise<void> {
	const minha = abertura();
	const r = await pedir();
	if (abertura() === minha) aplicar(r);
}

export function NovoVideoDialogo({aberto, onMudar, slugsExistentes, legados = [], onCriar, onCriado, marcas, estatico, inicial}: NovoVideoDialogoProps) {
	const [titulo, setTitulo] = useState(inicial?.titulo ?? '');
	const [slugEditado, setSlugEditado] = useState<string | undefined>(inicial?.slug);
	const itensDeMarca = marcas && marcas.length > 0 ? marcas.map((m) => ({valor: m, rotulo: m})) : MARCAS;
	const [marca, setMarca] = useState(inicial?.marca ?? (itensDeMarca.some((m) => m.valor === MARCA_PADRAO) ? MARCA_PADRAO : itensDeMarca[0]!.valor));
	const [estilo, setEstilo] = useState<EstiloDoVideo>(inicial?.estilo ?? 'papel');
	const [vertical, setVertical] = useState(inicial?.vertical ?? false);
	const [narracao, setNarracao] = useState(inicial?.narracao ?? true);
	const [criando, setCriando] = useState(inicial?.criando ?? false);
	const [erro, setErro] = useState<string | undefined>(inicial?.erro);

	// O diálogo fica montado entre uma abertura e outra: sem isto, o formato, o estilo e a narração do vídeo anterior valeriam em silêncio
	// para o próximo. Ao abrir de novo, tudo volta ao padrão do template.
	const estavaAberto = useRef(aberto);
	const abertura = useRef(0);
	useEffect(() => {
		if (aberto && !estavaAberto.current) {
			abertura.current += 1;
			setTitulo('');
			setSlugEditado(undefined);
			setMarca(itensDeMarca.some((m) => m.valor === MARCA_PADRAO) ? MARCA_PADRAO : itensDeMarca[0]!.valor);
			setEstilo('papel');
			setVertical(false);
			setNarracao(true);
			setCriando(false);
			setErro(undefined);
		}
		// Fechar também encerra a abertura: a resposta de um pedido feito antes de fechar não navega nem mostra erro depois.
		if (!aberto && estavaAberto.current) abertura.current += 1;
		estavaAberto.current = aberto;
	}, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps

	const slug = slugEditado ?? slugDoTitulo(titulo);
	const existe = slug !== '' && slugsExistentes.includes(slug);
	const erroDoSlug = existe ? `src/videos/${slug} já existe${legados.includes(slug) ? ' (legado)' : ''}. Escolha outro slug ou abra o existente.` : undefined;
	const podeCriar = titulo.trim() !== '' && slug !== '' && !existe && !criando;

	const criar = async () => {
		if (!podeCriar) return;
		setCriando(true);
		setErro(undefined);
		await criarNestaAbertura(
			() => abertura.current,
			() => onCriar({titulo: titulo.trim(), slug, marca, estilo, vertical, narracao}),
			(r) => {
				setCriando(false);
				if (r.ok) {
					onMudar(false);
					if (r.slug) onCriado?.(r.slug);
				} else setErro(r.erro);
			},
		);
	};

	return (
		<MolduraDeDialogo
			estatico={estatico}
			aberto={aberto}
			onMudar={onMudar}
			titulo="Novo vídeo"
			largura={520}
			prenderCliqueNoFundo={titulo !== ''}
			acoes={
				<>
					<Botao familia="semBorda" onClick={() => onMudar(false)} testId="novo-cancelar">Cancelar</Botao>
					<Botao familia="principal" icone={criando ? undefined : 'plus'} carregando={criando} desabilitado={!podeCriar && !criando} onClick={() => void criar()} testId="novo-criar">{criando ? '' : 'Criar vídeo'}</Botao>
				</>
			}
		>
			{erro && (
				<Linha e={{alignItems: 'start', gap: espaco[2], padding: espaco[3], backgroundColor: cor.dangerBg, borderRadius: raio.md}} nome="NovoVideo.erro" testId="novo-erro">
					<Caixa e={{paddingTop: 2}}>
						<Icone nome="circle-alert" tamanho={16} cor="dangerStrong" />
					</Caixa>
					<Caixa e={{flexGrow: 1, minWidth: 0}}>
						<Texto tipo="body" cor="dangerText">{erro}</Texto>
					</Caixa>
				</Linha>
			)}
			<Coluna e={{gap: espaco[4]}} nome="NovoVideo.campos">
				<CampoTexto rotulo="Título" valor={titulo} onMudar={setTitulo} placeholder="Exportação em lote de atendimentos para a JBS" testId="novo-titulo" onEnviar={() => void criar()} />
				<CampoTexto rotulo="Slug" mono valor={slug} onMudar={(v) => setSlugEditado(v)} erro={erroDoSlug} ajuda="Vira a pasta src/videos/<slug>. Gerado do título; dá para editar." testId="novo-slug" />
				<Linha e={{gap: espaco[4], alignItems: 'end'}}>
					<Select rotulo="Marca" itens={itensDeMarca} valor={marca} onMudar={setMarca} largura={230} testId="novo-marca" />
					<Coluna e={{gap: espaco[1]}}>
						<Texto tipo="small" cor="textMuted" fixo>Formato</Texto>
						<Segmentado opcoes={[{valor: 'h', rotulo: 'Horizontal'}, {valor: 'v', rotulo: 'Vertical'}]} valor={vertical ? 'v' : 'h'} onMudar={(v) => setVertical(v === 'v')} testId="novo-formato" />
					</Coluna>
				</Linha>
				<Coluna e={{gap: espaco[1]}}>
					<Texto tipo="small" cor="textMuted" fixo>Estilo</Texto>
					<Segmentado opcoes={[{valor: 'papel', rotulo: 'Papel'}, {valor: 'luz', rotulo: 'Luz'}]} valor={estilo} onMudar={(v) => setEstilo(v === 'luz' ? 'luz' : 'papel')} testId="novo-estilo" />
					<Texto tipo="small" cor="textMuted">{estilo === 'luz' ? 'Luz: componentes soltos e a luz da marca.' : 'Papel: o padrão do template.'}</Texto>
				</Coluna>
				<Linha e={{gap: espaco[3], alignItems: 'start'}}>
					<Caixa e={{paddingTop: 1}}>
						<Interruptor ligado={narracao} onMudar={setNarracao} rotuloAcessivel="Narração" testId="novo-narracao" />
					</Caixa>
					<Coluna e={{gap: 2, flexGrow: 1, minWidth: 0}}>
						<Texto tipo="rotulo" fixo>Narração</Texto>
						<Texto tipo="small" cor="textMuted">Voz e modelo da skill de narração. O custo é aprovado na fase narração.</Texto>
					</Coluna>
				</Linha>
			</Coluna>
		</MolduraDeDialogo>
	);
}
