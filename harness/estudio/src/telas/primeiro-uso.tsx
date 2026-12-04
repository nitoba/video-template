// O primeiro uso (docs/harness/referencias/primeiro_uso.png, estados 5.x): três passos antes da tela do vídeo. Conectar um
// modelo (reaproveita o login do pi quando ele existe), escolher o padrão e apontar a pasta do template. O Estúdio não
// guarda senha nem chave: o login fica no pi, como no terminal. A ponte só diz quais provedores têm login; nunca o token.
// O que se escolhe aqui é o que as Configurações mostram depois: o mesmo `estudio.json`. Ele só abre quando esse arquivo não existe.
import {fileURLToPath} from 'node:url';
import {useEffect, useState} from 'react';
import {cor, espaco, raio} from '../tema/tokens';
import {estilo} from '../tema/estilo';
import {Botao, Broto, Caixa, Coluna, Icone, Linha, Segmentado, Select, Tag} from '../componentes/base';
import {CampoDePasta} from '../componentes/formulario/campo-de-pasta';
import {MODELO_PADRAO_DO_PI, type ConfiguracoesDoEstudio, type ProvedorDoPi, type Resposta} from '../ponte/contrato';
import {ITENS_DE_MODELO} from '../estado/modelos';
import {nomeDoProvedor} from '../estado/formatos';
import {TextoPx} from '../componentes/moldura/pecas';
import {useAmbiente} from './contexto';
import {RAIZ_DO_REPOSITORIO} from '../estado/arquivos';

const WORDMARK = fileURLToPath(new URL('../../../../docs/harness/agrotrace-wordmark.png', import.meta.url));

export type SituacaoDoPrimeiroUso = 'padrao' | 'encontrado' | 'naoEncontrado';

/** O que o primeiro uso escolheu: vai para `estudio.json` (modelo, raciocínio e a pasta do template). */
export interface EscolhasDoPrimeiroUso {
	provedor?: string;
	modelo: string;
	raciocinio: ConfiguracoesDoEstudio['raciocinio'];
	pasta: string;
}

export interface PrimeiroUsoProps {
	situacao?: SituacaoDoPrimeiroUso;
	passoInicial?: 1 | 2 | 3;
	/** Os provedores com login no pi; sem a lista, `encontrado` mostra a Anthropic (a galeria). */
	provedores?: readonly ProvedorDoPi[];
	/** Pede à ponte para ler o login do pi de novo ("Procurar de novo"). */
	onProcurar?: () => void;
	/** A pasta do template em uso (ou a já guardada), se houver. */
	pastaInicial?: string;
	/** A pasta é um template? A ponte olha o disco; sem ela (a galeria), toda pasta vale. */
	onValidarPasta?: (pasta: string) => Promise<Resposta>;
	/** Grava as escolhas. Se a ponte recusar (a pasta não é o template), o erro aparece no campo e o primeiro uso continua aberto. */
	onConcluir: (escolhas: EscolhasDoPrimeiroUso) => Promise<Resposta> | void;
}

const PASSOS = ['Conectar um modelo', 'Modelo padrão', 'Pasta do template'] as const;

const PROVEDORES = [
	{id: 'anthropic', inicial: 'A', nome: 'Anthropic', descricao: 'Login da sua conta (Pro/Max) ou chave de API', recomendado: true},
	{id: 'openai', inicial: 'O', nome: 'OpenAI', descricao: 'Login do ChatGPT ou chave de API'},
	{id: 'google', inicial: 'G', nome: 'Google', descricao: 'Login do Gemini ou chave de API'},
	{id: 'outro', inicial: '…', nome: 'Outro provedor', descricao: 'Endereço compatível e chave (models.json do pi)'},
];

const MODELOS_DA_ANTHROPIC = ITENS_DE_MODELO.map((m, i) => (i === 0 ? {...m, rotulo: `${m.rotulo} (recomendado)`} : m));
/** Só conhecemos os modelos da Anthropic; para os outros provedores o pi usa o modelo que ele mesmo escolheu. */
const MODELO_DO_PI = [{valor: MODELO_PADRAO_DO_PI, rotulo: 'O modelo padrão do pi'}];
const RACIOCINIOS = [
	{valor: 'baixo', rotulo: 'Baixo'},
	{valor: 'medio', rotulo: 'Médio'},
	{valor: 'alto', rotulo: 'Alto'},
];
const EXEMPLO_ENCONTRADO: readonly ProvedorDoPi[] = [{id: 'anthropic', login: 'oauth'}];

export function PrimeiroUso({situacao = 'padrao', passoInicial = 1, provedores, onProcurar, pastaInicial, onValidarPasta, onConcluir}: PrimeiroUsoProps) {
	const amb = useAmbiente();
	const [passo, setPasso] = useState<1 | 2 | 3>(passoInicial);
	const achados = provedores ?? (situacao === 'encontrado' ? EXEMPLO_ENCONTRADO : []);
	const [provedor, setProvedor] = useState<string | undefined>(achados.find((p) => p.id === 'anthropic')?.id ?? achados[0]?.id);
	const ehAnthropic = (provedor ?? 'anthropic') === 'anthropic';
	const modelos = ehAnthropic ? MODELOS_DA_ANTHROPIC : MODELO_DO_PI;
	const [modelo, setModelo] = useState(modelos[0]!.valor);
	const [raciocinio, setRaciocinio] = useState<ConfiguracoesDoEstudio['raciocinio']>('medio');
	const [pasta, setPasta] = useState(pastaInicial ?? RAIZ_DO_REPOSITORIO.replace(/\/$/, ''));
	const usar = (id: string) => {
		setProvedor(id);
		setModelo(id === 'anthropic' ? MODELOS_DA_ANTHROPIC[0]!.valor : MODELO_DO_PI[0]!.valor);
		setPasso(2);
	};
	const limpa = pasta.trim().replace(/\/+$/, '');
	// A ponte diz se a pasta é o template (remotion.config.ts, src/videos/, o script novo e a extensão do pi) e o que falta, se não for.
	const [conferida, setConferida] = useState<{pasta: string; erro?: string} | undefined>();
	const [concluindo, setConcluindo] = useState(false);
	useEffect(() => {
		if (passo !== 3) return;
		let vivo = true;
		void (limpa === '' ? Promise.resolve({ok: false as const, erro: 'Escolha a pasta do template.'}) : (onValidarPasta?.(limpa) ?? Promise.resolve({ok: true as const}))).then((r) => vivo && setConferida({pasta: limpa, ...(!r.ok && {erro: r.erro})}));
		return () => {
			vivo = false;
		};
	}, [passo, limpa, onValidarPasta]);
	const erroDaPasta = conferida?.pasta === limpa ? conferida.erro : undefined;
	const pastaValida = conferida?.pasta === limpa && conferida.erro === undefined;
	const concluir = () => {
		if (!pastaValida || concluindo) return;
		setConcluindo(true);
		void Promise.resolve(onConcluir({provedor, modelo, raciocinio, pasta: limpa})).then((r) => {
			setConcluindo(false);
			if (r && !r.ok) setConferida({pasta: limpa, erro: r.erro});
		});
	};
	return (
		<Coluna e={{flexGrow: 1, width: '100%', height: '100%', backgroundColor: cor.ground}} nome="PrimeiroUso" testId="primeiro-uso">
			<Linha e={{alignItems: 'center', gap: espaco[2], height: 56, paddingLeft: 24}}>
				<img src={WORDMARK} alt="Agrotrace" objectFit="contain" style={estilo({width: 96, height: 18}, 'PrimeiroUso.marca')} />
				<TextoPx tamanho={13} linha={15} cor="textMuted" fixo>Estúdio</TextoPx>
			</Linha>
			<Coluna e={{flexGrow: 1, alignItems: 'center', gap: espaco[5], paddingTop: 117}}>
				<Linha e={{alignItems: 'center', gap: espaco[3]}} nome="PrimeiroUso.passos">
					{PASSOS.map((p, i) => {
						const atual = i + 1 === passo;
						return (
							<Linha key={p} e={{alignItems: 'center', gap: espaco[3]}}>
								<Linha e={{alignItems: 'center', gap: espaco[2], height: 24, paddingLeft: espaco[2], paddingRight: espaco[2], borderRadius: 12, backgroundColor: atual ? cor.fill1 : 'transparent'}}>
									{i + 1 < passo ? <Icone nome="check" tamanho={12} cor="accentText" /> : <TextoPx tamanho={11} linha={15} familia="mono" cor={atual ? 'accentText' : 'textPlaceholder'} fixo>{String(i + 1)}</TextoPx>}
									<TextoPx tamanho={12} linha={14} peso={atual ? 500 : 400} cor={atual ? 'text' : 'textPlaceholder'} fixo>{p}</TextoPx>
								</Linha>
								{i < PASSOS.length - 1 && <Caixa e={{width: 32, height: 1, backgroundColor: cor.divider}} />}
							</Linha>
						);
					})}
				</Linha>
				<Broto pose={situacao === 'naoEncontrado' && passo === 1 ? 'falhou' : 'dormindo'} tamanho={96} animar={amb.midia === 'vivo'} />
				{passo === 1 && <PassoConectar situacao={situacao} achados={achados} onUsar={usar} onProcurar={onProcurar ?? (() => setPasso(2))} />}
				{passo === 2 && (
					<Coluna e={{alignItems: 'center', gap: espaco[4], width: 560}} nome="PrimeiroUso.modelo">
						<TextoPx tamanho={24} linha={32} familia="display" peso={600} alinhar="center">Qual modelo o pi usa no chat?</TextoPx>
						<TextoPx tamanho={14} linha={22} cor="textMuted" alinhar="center">{provedor ? `Provedor: ${nomeDoProvedor(provedor)}, com o login do pi. ` : ''}Dá para trocar por sessão no composer e por papel nas Configurações.</TextoPx>
						<Coluna e={{gap: espaco[3], alignItems: 'start'}}>
							<Select rotulo="Modelo" itens={modelos} valor={modelo} onMudar={setModelo} largura={360} testId="uso-modelo" />
							<Coluna e={{gap: espaco[1]}}>
								<TextoPx tamanho={13} linha={16} cor="textMuted" fixo>Raciocínio</TextoPx>
								<Segmentado opcoes={RACIOCINIOS} valor={raciocinio} onMudar={(v) => setRaciocinio(v as ConfiguracoesDoEstudio['raciocinio'])} testId="uso-raciocinio" />
							</Coluna>
						</Coluna>
						<Linha e={{gap: espaco[2]}}>
							<Botao familia="semBorda" onClick={() => setPasso(1)} testId="uso-voltar">Voltar</Botao>
							<Botao familia="principal" onClick={() => setPasso(3)} testId="uso-continuar">Continuar</Botao>
						</Linha>
					</Coluna>
				)}
				{passo === 3 && (
					<Coluna e={{alignItems: 'center', gap: espaco[4], width: 560}} nome="PrimeiroUso.pasta">
						<TextoPx tamanho={24} linha={32} familia="display" peso={600} alinhar="center">Onde está o template de vídeos?</TextoPx>
						<TextoPx tamanho={14} linha={22} cor="textMuted" alinhar="center">A pasta com src/videos, o kit e os guias. Os vídeos nascem dentro dela.</TextoPx>
						<CampoDePasta valor={pasta} onMudar={setPasta} onEnviar={concluir} largura={560} erro={erroDaPasta} rotuloDoSeletor="Escolher esta pasta" testId="uso-pasta" />
						{pastaValida && (
							<Linha e={{alignItems: 'center', gap: espaco[2], width: 560}} testId="uso-confere-ok">
								<Icone nome="check" tamanho={14} cor="accentText" />
								<TextoPx tamanho={12} linha={16} cor="textMuted">É um template: tem remotion.config.ts, src/videos/, o script novo e a extensão do pi.</TextoPx>
							</Linha>
						)}
						<Linha e={{gap: espaco[2]}}>
							<Botao familia="semBorda" onClick={() => setPasso(2)} testId="uso-voltar-pasta">Voltar</Botao>
							<Botao familia="principal" icone="check" desabilitado={!pastaValida} carregando={concluindo} onClick={concluir} testId="uso-concluir">Concluir</Botao>
						</Linha>
					</Coluna>
				)}
				{passo === 1 && achados.length === 0 && situacao !== 'naoEncontrado' && (
					<TextoPx tamanho={12} linha={16} cor="textPlaceholder" alinhar="center">Já usa o pi no terminal? Rode /login lá e volte: o Estúdio encontra sozinho.</TextoPx>
				)}
			</Coluna>
		</Coluna>
	);
}

/** A linha do desenho a que um provedor do `auth.json` pertence (`openai-codex` é a linha da OpenAI). */
const linhaDoProvedor = (id: string): string => (id.startsWith('openai') ? 'openai' : id.startsWith('google') || id.startsWith('gemini') ? 'google' : id);

function PassoConectar({situacao, achados, onUsar, onProcurar}: {situacao: SituacaoDoPrimeiroUso; achados: readonly ProvedorDoPi[]; onUsar: (provedor: string) => void; onProcurar: () => void}) {
	const [explicando, setExplicando] = useState<string | undefined>();
	if (situacao === 'naoEncontrado') {
		return (
			<Coluna e={{alignItems: 'center', gap: espaco[4], width: 560}} nome="PrimeiroUso.naoEncontrado">
				<TextoPx tamanho={24} linha={32} familia="display" peso={600} alinhar="center">Não achei o pi nesta máquina</TextoPx>
				<TextoPx tamanho={14} linha={22} cor="textMuted" alinhar="center">O Estúdio fala com o pi pelo adaptador pi-acp. Instale o pi, rode /login no terminal e volte aqui.</TextoPx>
				<Linha e={{gap: espaco[2]}}>
					<Botao familia="principal" icone="rotate-ccw" onClick={onProcurar} testId="uso-procurar">Procurar de novo</Botao>
					<Botao familia="comBorda" icone="book-open">Como instalar o pi</Botao>
				</Linha>
			</Coluna>
		);
	}
	const encontrado = achados.length > 0;
	const nomes = [...new Set(achados.map((p) => nomeDoProvedor(p.id)))];
	const padrao = PROVEDORES.filter((p) => p.id !== 'outro');
	const extras = [...new Set(achados.map((p) => linhaDoProvedor(p.id)).filter((id) => !padrao.some((p) => p.id === id)))].map((id) => ({id, inicial: nomeDoProvedor(id).slice(0, 1).toUpperCase(), nome: nomeDoProvedor(id), descricao: 'Login do pi', recomendado: false}));
	const linhas = [...padrao, ...extras, PROVEDORES.find((p) => p.id === 'outro')!];
	const primeiroAchado = achados[0] ? linhaDoProvedor(achados.find((p) => p.id === 'anthropic')?.id ?? achados[0].id) : undefined;
	return (
		<Coluna e={{alignItems: 'center', gap: espaco[4], width: 560}} nome="PrimeiroUso.conectar">
			<Coluna e={{alignItems: 'center', gap: espaco[2]}}>
				<TextoPx tamanho={24} linha={32} familia="display" peso={600} alinhar="center">{encontrado ? 'Encontrei o login do pi' : 'O pi precisa de um modelo para trabalhar'}</TextoPx>
				<TextoPx tamanho={14} linha={22} cor="textMuted" alinhar="center">{encontrado ? `Achei ${nomes.join(', ')} no auth.json do pi. O Estúdio usa o mesmo login e não guarda senha nem chave.` : 'Conecte um provedor. O login fica no pi, como no terminal; o Estúdio não guarda senha nem chave.'}</TextoPx>
			</Coluna>
			<Coluna e={{gap: espaco[2], width: 560}}>
				{linhas.map((p) => {
					const doPi = achados.find((a) => linhaDoProvedor(a.id) === p.id);
					const achado = doPi !== undefined;
					return (
						<Linha key={p.id} e={{alignItems: 'center', gap: espaco[3], height: 58, paddingLeft: 14, paddingRight: 14, backgroundColor: cor.surface, borderWidth: 1, borderColor: achado ? cor.accentBorder : cor.border, borderRadius: raio.lg}} nome="PrimeiroUso.provedor">
							<Caixa e={{width: 32, height: 32, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: cor.fill1, borderRadius: raio.md}}>
								<TextoPx tamanho={13} linha={16} peso={600} fixo>{p.inicial}</TextoPx>
							</Caixa>
							<Coluna e={{flexGrow: 1, minWidth: 0, gap: 2}}>
								<Linha e={{alignItems: 'center', gap: espaco[2]}}>
									<TextoPx tamanho={14} linha={17} peso={500} fixo>{p.nome}</TextoPx>
									{p.recomendado && !encontrado && <Tag tom="acento" mono>recomendado · padrão Opus 5.5</Tag>}
									{achado && <Tag tom="sucesso" icone="check">conectado no pi</Tag>}
								</Linha>
								<TextoPx tamanho={12} linha={14} cor="textMuted" truncar>{achado ? `${doPi.login === 'oauth' ? 'Login da conta' : 'Chave de API'} · auth.json encontrado` : p.descricao}</TextoPx>
							</Coluna>
							{achado ? (
								<Botao familia={p.id === primeiroAchado ? 'principal' : 'comBorda'} onClick={() => onUsar(doPi.id)} testId={p.id === primeiroAchado ? 'uso-usar' : `uso-usar-${p.id}`}>Usar esta conta</Botao>
							) : (
								<Botao familia="comBorda" tamanho="sm" onClick={() => setExplicando(p.id)} testId={`uso-conectar-${p.id}`}>Conectar</Botao>
							)}
						</Linha>
					);
				})}
			</Coluna>
			{explicando && (
				<Linha e={{alignItems: 'center', gap: espaco[3], width: 560, padding: espaco[3], backgroundColor: cor.fill1, borderRadius: raio.md}} testId="uso-como-conectar">
					<Caixa e={{flexGrow: 1, minWidth: 0}}>
						<TextoPx tamanho={13} linha={19} cor="textMuted">O login é do pi: rode /login no terminal, escolha o provedor e volte. O Estúdio não pede nem guarda senha.</TextoPx>
					</Caixa>
					<Botao familia="comBorda" tamanho="sm" icone="rotate-ccw" onClick={onProcurar} testId="uso-procurar-login">Procurar de novo</Botao>
				</Linha>
			)}
		</Coluna>
	);
}
