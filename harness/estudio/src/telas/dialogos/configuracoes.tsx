// As configurações (docs/harness/referencias/configuracoes.png, estados 7.2): sete seções numa janela de 1000×720. Salvam
// sozinhas, com "Salvo" por 2 s; chaves só aparecem como o lugar onde estão guardadas, nunca o valor. Tudo o que está aqui vale
// de verdade (decisão de 26/11/2026): quem grava em ~/.config/video-harness/estudio.json e age sobre o resto é a ponte.
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {Button} from '@gpuix/react/button';
import {cor, espaco, raio, sombra} from '../../tema/tokens';
import {anelDeFoco} from '../../tema/derivados';
import {estilo} from '../../tema/estilo';
import {Botao, Broto, Caixa, Coluna, Icone, Interruptor, Linha, Segmentado, Select, Tag} from '../../componentes/base';
import {CampoDePasta} from '../../componentes/formulario/campo-de-pasta';
import {TextoPx} from '../../componentes/moldura/pecas';
import {CamadaDeDialogo} from './moldura-de-dialogo';
import type {SecaoDeConfiguracoes} from '../ui';
import type {ConfigNoModelo} from '../../estado/modelo';
import type {ConfiguracoesDoEstudio} from '../../ponte/contrato';
import {nomeDoProvedor} from '../../estado/formatos';
import {ITENS_DE_MODELO} from '../../estado/modelos';
import {MODELO_DO_PAPEL, MODELO_PADRAO_DO_PI} from '../../ponte/contrato';
import type {Resposta} from '../../ponte/contrato';

const SECOES: {id: SecaoDeConfiguracoes; rotulo: string; icone: string}[] = [
	{id: 'modelos', rotulo: 'Modelos', icone: 'cpu'},
	{id: 'provedores', rotulo: 'Provedores', icone: 'plug'},
	{id: 'narracao', rotulo: 'Narração', icone: 'mic'},
	{id: 'navegador', rotulo: 'Navegador de captura', icone: 'globe'},
	{id: 'pasta', rotulo: 'Pasta do template', icone: 'folder'},
	{id: 'aparencia', rotulo: 'Aparência', icone: 'palette'},
	{id: 'sobre', rotulo: 'Sobre', icone: 'info'},
];

const anel = {outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento} as const;

export interface ConfiguracoesProps {
	aberta: boolean;
	secao: SecaoDeConfiguracoes;
	onSecao: (s: SecaoDeConfiguracoes) => void;
	onFechar: () => void;
	mostrarBroto: boolean;
	onMostrarBroto: (v: boolean) => void;
	estatico?: boolean;
	/** O "Salvo" já aceso, para a galeria. */
	salvoInicial?: boolean;
	/** O que a ponte disse (preferências, logins do pi, onde estão as chaves); sem ela, os valores de exemplo. */
	config?: ConfigNoModelo;
	/** Grava só os campos que mudaram (a ponte real os põe em `~/.config/video-harness/estudio.json`). A resposta diz se a ponte recusou. */
	onGravar?: (parcial: Partial<ConfiguracoesDoEstudio>) => Promise<Resposta> | void;
	/** A pasta é um template? Sem a ponte, toda pasta vale (a galeria). */
	onValidarPasta?: (pasta: string) => Promise<Resposta>;
	/** O que a pasta do template fecha ao trocar: as sessões vivas e, entre elas, os vídeos em que o pi está trabalhando. */
	sessoes?: {vivas: number; trabalhando: readonly string[]};
}

/** O que a galeria mostra quando ninguém disse nada: um Estúdio já usado, com Anthropic e OpenAI no pi e a chave da Gemini API no lugar. */
const CONFIG_DE_EXEMPLO: ConfigNoModelo = {
	config: {modelo: 'claude-opus-5-5', raciocinio: 'medio', modeloDoRevisor: MODELO_DO_PAPEL, movimento: 'sistema', mostrarBroto: true, primeiroUso: {concluido: true}},
	provedores: [{id: 'anthropic', login: 'oauth'}, {id: 'openai-codex', login: 'oauth'}],
	chaves: [
		{id: 'gemini', rotulo: 'Chave da Gemini API', onde: '~/.config/video-harness/gemini.key', existe: true},
		{id: 'produto', rotulo: 'Login do produto', onde: '~/.config/video-harness/produto.json', existe: true},
		{id: 'pi', rotulo: 'Login do pi', onde: '~/.pi/agent/auth.json', existe: true},
	],
	piEncontrado: true,
	arquivo: '~/.config/video-harness/estudio.json',
	arquivoExiste: true,
	raiz: '/home/dono/repos/video-template',
	navegador: {chrome: '/home/dono/repos/video-template/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell', perfil: '~/.local/share/estudio/navegador', perfilExiste: true},
	sobre: [{nome: 'pi', valor: '1.6.1'}, {nome: 'pi-acp', valor: '0.0.35'}, {nome: 'GPUIX', valor: '0.11.0'}, {nome: 'Remotion', valor: '4.0.539'}],
};

export function Configuracoes({aberta, secao, onSecao, onFechar, mostrarBroto, onMostrarBroto, estatico, salvoInicial = false, config = CONFIG_DE_EXEMPLO, onGravar, onValidarPasta, sessoes = {vivas: 0, trabalhando: []}}: ConfiguracoesProps) {
	const [salvo, setSalvo] = useState(salvoInicial);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useEffect(() => () => clearTimeout(timer.current), []);
	const salvar = () => {
		setSalvo(true);
		clearTimeout(timer.current);
		if (!estatico) timer.current = setTimeout(() => setSalvo(false), 2000);
	};
	const atual = SECOES.find((s) => s.id === secao)!;
	return (
		<CamadaDeDialogo estatico={estatico} aberto={aberta} onFechar={onFechar} titulo="Configurações">
			<div testId="configuracoes" style={estilo({display: 'flex', flexDirection: 'row', width: 1000, height: 720, backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderRadius: raio.xl, boxShadow: sombra.shadowStrong}, 'Configuracoes.cartao')}>
				<Coluna e={{width: 220, flexShrink: 0, gap: espaco[1], padding: espaco[2], paddingTop: espaco[5], backgroundColor: cor.surface, borderRightWidth: 1, borderColor: cor.border, borderTopLeftRadius: raio.xl, borderBottomLeftRadius: raio.xl}} nome="Configuracoes.nav">
					<Caixa e={{paddingLeft: espaco[2], paddingBottom: espaco[4]}}>
						<TextoPx tamanho={17} linha={24} familia="display" peso={600} fixo>Configurações</TextoPx>
					</Caixa>
					{SECOES.map((s) => (
						<Button
							key={s.id}
							onClick={() => onSecao(s.id)}
							testId={`config-secao-${s.id}`}
							aria-selected={s.id === secao}
							style={estilo({display: 'flex', flexDirection: 'row', alignItems: 'center', gap: espaco[3], height: 36, paddingLeft: espaco[3], borderRadius: raio.md, backgroundColor: s.id === secao ? cor.tintSelected : 'transparent', cursor: 'pointer', hover: {backgroundColor: s.id === secao ? cor.tintSelected : cor.tintHover}, focusVisible: anel}, 'Configuracoes.item')}
						>
							<Icone nome={s.icone} tamanho={16} cor={s.id === secao ? 'text' : 'textMuted'} />
							<TextoPx tamanho={13} linha={16} peso={s.id === secao ? 500 : 400} cor={s.id === secao ? 'text' : 'textMuted'} fixo>{s.rotulo}</TextoPx>
						</Button>
					))}
				</Coluna>
				<Coluna e={{flexGrow: 1, minWidth: 0, padding: espaco[6], gap: espaco[5]}} nome="Configuracoes.conteudo">
					<Linha e={{alignItems: 'center', justifyContent: 'space-between', height: 32}}>
						<TextoPx tamanho={20} linha={28} familia="display" peso={600} fixo>{atual.rotulo}</TextoPx>
						<Linha e={{alignItems: 'center', gap: espaco[3]}}>
							{salvo && secao !== 'sobre' && (
								<Linha e={{alignItems: 'center', gap: espaco[1]}} testId="config-salvo">
									<Icone nome="check" tamanho={14} cor="accentText" />
									<TextoPx tamanho={12} linha={14} cor="accentText" fixo>Salvo</TextoPx>
								</Linha>
							)}
							<Botao familia="semBorda" tamanho="sm" somenteIcone icone="x" rotuloAcessivel="Fechar" onClick={onFechar} testId="config-fechar" />
						</Linha>
					</Linha>
					<Conteudo secao={secao} salvar={salvar} mostrarBroto={mostrarBroto} onMostrarBroto={onMostrarBroto} dados={config} gravar={onGravar} validarPasta={onValidarPasta} sessoes={sessoes} />
				</Coluna>
			</div>
		</CamadaDeDialogo>
	);
}

function Linha2({titulo, descricao, children, apagado}: {titulo: string; descricao?: string; children?: ReactNode; apagado?: boolean}) {
	return (
		<Linha e={{alignItems: 'center', gap: espaco[4], padding: espaco[3], backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg, ...(apagado && {opacity: 0.6})}} nome="Configuracoes.linha">
			<Coluna e={{flexGrow: 1, minWidth: 0, gap: 2}}>
				<TextoPx tamanho={13} linha={16} peso={500} fixo>{titulo}</TextoPx>
				{descricao && <TextoPx tamanho={12} linha={16} cor="textMuted">{descricao}</TextoPx>}
			</Coluna>
			{children}
		</Linha>
	);
}

function Campo({rotulo, descricao, children}: {rotulo: string; descricao?: string; children: ReactNode}) {
	return (
		<Coluna e={{gap: espaco[2]}}>
			<Coluna e={{gap: 2}}>
				<TextoPx tamanho={13} linha={16} peso={500} fixo>{rotulo}</TextoPx>
				{descricao && <TextoPx tamanho={12} linha={16} cor="textMuted">{descricao}</TextoPx>}
			</Coluna>
			{children}
		</Coluna>
	);
}

const ITENS_DO_CHAT = [{valor: MODELO_PADRAO_DO_PI, rotulo: 'O modelo padrão do pi'}, ...ITENS_DE_MODELO];
const ITENS_DO_REVISOR = [{valor: MODELO_DO_PAPEL, rotulo: 'O do papel (harness/papeis/revisor.md)'}, ...ITENS_DE_MODELO];
const RACIOCINIOS = [
	{valor: 'baixo', rotulo: 'Baixo'},
	{valor: 'medio', rotulo: 'Médio'},
	{valor: 'alto', rotulo: 'Alto'},
];
const MOVIMENTOS = [
	{valor: 'sistema', rotulo: 'Do sistema'},
	{valor: 'reduzido', rotulo: 'Reduzido'},
	{valor: 'normal', rotulo: 'Normal'},
];

/** Um valor gravado que a lista não conhece (um modelo que alguém pôs à mão no `estudio.json`) continua aparecendo no seletor. */
const comAtual = (itens: readonly {valor: string; rotulo: string}[], atual: string) => (itens.some((i) => i.valor === atual) ? itens : [...itens, {valor: atual, rotulo: atual}]);

interface ConteudoProps {
	secao: SecaoDeConfiguracoes;
	salvar: () => void;
	mostrarBroto: boolean;
	onMostrarBroto: (v: boolean) => void;
	dados: ConfigNoModelo;
	gravar?: (parcial: Partial<ConfiguracoesDoEstudio>) => Promise<Resposta> | void;
	validarPasta?: (pasta: string) => Promise<Resposta>;
	sessoes: {vivas: number; trabalhando: readonly string[]};
}

function Conteudo({secao, salvar, mostrarBroto, onMostrarBroto, dados, gravar, validarPasta, sessoes}: ConteudoProps) {
	const c = dados.config;
	// Cada mudança vira o campo certo da ponte e, se ela aceitou, acende o "Salvo". O valor que a tela mostra é sempre o da ponte.
	const grava = (parcial: Partial<ConfiguracoesDoEstudio>): Promise<Resposta> =>
		Promise.resolve(gravar?.(parcial)).then((r) => {
			if (!r || r.ok) salvar();
			return r ?? {ok: true as const};
		});
	const chave = dados.chaves.find((x) => x.id === 'gemini');
	switch (secao) {
		case 'modelos':
			return (
				<Coluna e={{gap: espaco[5]}} nome="Config.modelos">
					<Campo rotulo="Modelo padrão" descricao="Com o que as sessões novas nascem. A sessão que já está aberta continua com o modelo dela; dá para trocar por sessão no composer.">
						<Select itens={comAtual(ITENS_DO_CHAT, c.modelo)} valor={c.modelo} onMudar={(modelo) => void grava({modelo})} largura={420} testId="config-modelo" />
					</Campo>
					<Campo rotulo="Raciocínio" descricao="Baixo, médio e alto são os níveis low, medium e high do pi, aplicados quando a sessão abre. Um modelo que não raciocina fica como está.">
						<Select itens={RACIOCINIOS} valor={c.raciocinio} onMudar={(r) => void grava({raciocinio: r as ConfiguracoesDoEstudio['raciocinio']})} largura={420} testId="config-raciocinio" />
					</Campo>
					<Campo rotulo="Modelo por papel" descricao="Cada papel em harness/papeis/*.md traz um modelo sugerido; aqui você troca o do revisor sem editar o arquivo. Vale na próxima revisão.">
						<Linha2 titulo="revisor" descricao="revisão de contexto limpo · só leitura">
							<Select itens={comAtual(ITENS_DO_REVISOR, c.modeloDoRevisor)} valor={c.modeloDoRevisor} onMudar={(modeloDoRevisor) => void grava({modeloDoRevisor})} largura={300} testId="config-revisor" />
						</Linha2>
					</Campo>
				</Coluna>
			);
		case 'provedores':
			return (
				<Coluna e={{gap: espaco[3]}} nome="Config.provedores">
					{dados.provedores.length === 0 ? (
						<Linha2 titulo="Nenhum login no pi" descricao={dados.piEncontrado ? 'Rode /login no pi, no terminal, e volte: o Estúdio lê o auth.json de novo.' : 'O pi não foi encontrado nesta máquina.'} />
					) : (
						dados.provedores.map((p) => (
							<Linha2 key={p.id} titulo={nomeDoProvedor(p.id)} descricao={`${p.login === 'oauth' ? 'Login da conta' : 'Chave de API'} · guardado no pi, em ${dados.chaves.find((x) => x.id === 'pi')?.onde ?? '~/.pi/agent/auth.json'}`}>
								<Tag tom="sucesso" icone="check">conectado no pi</Tag>
							</Linha2>
						))
					)}
					<TextoPx tamanho={12} linha={18} cor="textMuted">O login é do pi: para conectar ou desconectar um provedor, use /login e /logout no terminal. O Estúdio só mostra quem já está conectado e nunca lê nem guarda o token.</TextoPx>
				</Coluna>
			);
		case 'narracao':
			return (
				<Coluna e={{gap: espaco[3]}} nome="Config.narracao">
					<Linha2 titulo="Chave da Gemini API" descricao={chave?.existe ? `Guardada em ${chave.onde}. O Estúdio não a lê: só o core, na hora de gerar a voz.` : `Não encontrada. Guarde-a em ${chave?.onde ?? '~/.config/video-harness/gemini.key'}.`}>
						<Tag tom={chave?.existe ? 'sucesso' : 'aviso'} icone={chave?.existe ? 'check' : 'triangle-alert'}>{chave?.existe ? 'guardada' : 'ausente'}</Tag>
					</Linha2>
					<Linha2 titulo="Aprovação de cada geração" descricao="A voz só é gerada depois que você aprova o custo estimado em dólares, no cartão de parada da narração. Não há orçamento por vídeo: o que você aprova é o limite." />
					<Linha2 titulo="Voz e modelo" descricao="Gemini 3.8 Flash TTS, com as vozes R e M do dueto (cada fala escolhe a sua em narracao.json): duas tomadas por fala. Mudam na skill de narração, não aqui." />
				</Coluna>
			);
		case 'navegador': {
			const n = dados.navegador;
			const produto = dados.chaves.find((x) => x.id === 'produto');
			return (
				<Coluna e={{gap: espaco[3]}} nome="Config.navegador">
					<Linha2 titulo="Chrome de captura" descricao={n.chrome ?? 'Não encontrado. Rode bunx remotion browser ensure na pasta do Estúdio para baixá-lo.'}>
						<Tag tom={n.chrome ? 'sucesso' : 'aviso'} icone={n.chrome ? 'check' : 'triangle-alert'}>{n.chrome ? 'encontrado' : 'ausente'}</Tag>
					</Linha2>
					<Linha2 titulo="Perfil do produto" descricao={`${n.perfil} · onde ficam o login e os cookies do produto, usados por todos os vídeos. Para sair da conta, apague a pasta.`}>
						<Tag tom={n.perfilExiste ? 'sucesso' : 'neutro'}>{n.perfilExiste ? 'criado' : 'ainda não criado'}</Tag>
					</Linha2>
					<Linha2
						titulo="Login do produto"
						descricao={
							produto?.existe
								? `Guardado em ${produto.onde}. Quando a página pede login, a captura entra sozinha com ele; o agente nunca vê a senha, e o Estúdio não a lê. Não resolve código de verificação (2FA).`
								: `Não cadastrado. Crie ${produto?.onde ?? '~/.config/video-harness/produto.json'} (modo 600) para a captura entrar sozinha; sem ele, o agente pede que você entre aqui na aba Produto.`
						}>
						<Tag tom={produto?.existe ? 'sucesso' : 'neutro'}>{produto?.existe ? 'cadastrado' : 'não cadastrado'}</Tag>
					</Linha2>
					<Linha2 titulo="Bloqueio de escrita na captura" descricao="Sempre ligado: toda requisição que grava dados (POST, PUT, PATCH e DELETE) é barrada no modo captura. A única exceção é o login do produto, que libera só os POST de /auth/ enquanto a captura entra, e volta a bloquear. Não dá para desligar." />
				</Coluna>
			);
		}
		case 'pasta':
			return <SecaoDaPasta raiz={dados.raiz} gravada={c.pastaDoTemplate} grava={grava} validarPasta={validarPasta} sessoes={sessoes} />;
		case 'aparencia':
			return (
				<Coluna e={{gap: espaco[3]}} nome="Config.aparencia">
					<Linha e={{alignItems: 'center', gap: espaco[3], padding: espaco[3], backgroundColor: cor.surface, borderWidth: 1, borderColor: cor.border, borderRadius: raio.lg}}>
						<Broto pose="ocioso" tamanho={32} animar={false} />
						<Coluna e={{flexGrow: 1, minWidth: 0, gap: 2}}>
							<TextoPx tamanho={13} linha={16} peso={500} fixo>Mostrar o Broto</TextoPx>
							<TextoPx tamanho={12} linha={16} cor="textMuted">O rosto do pi nas mensagens, no cabeçalho, nas paradas e nos estados vazios. Desligado, volta o π.</TextoPx>
						</Coluna>
						<Interruptor ligado={mostrarBroto} onMudar={(v) => (onMostrarBroto(v), salvar())} rotuloAcessivel="Mostrar o Broto" testId="config-broto" />
					</Linha>
					<Linha2 titulo="Movimento" descricao="Reduzido para o Broto, o indicador de trabalho e o deslize do interruptor: viram corte seco. Do sistema segue a preferência de animações do GNOME.">
						<Segmentado tamanho="sm" opcoes={MOVIMENTOS} valor={c.movimento} onMudar={(movimento) => void grava({movimento: movimento as ConfiguracoesDoEstudio['movimento']})} testId="config-movimento" />
					</Linha2>
				</Coluna>
			);
		case 'sobre':
			return (
				<Coluna e={{gap: 0}} nome="Config.sobre">
					{dados.sobre.map(({nome, valor}) => (
						<Linha key={nome} e={{alignItems: 'center', height: 42, borderBottomWidth: 1, borderColor: cor.divider}}>
							<Caixa e={{width: 200}}>
								<TextoPx tamanho={13} linha={16} fixo>{nome}</TextoPx>
							</Caixa>
							<TextoPx tamanho={12} linha={16} familia="mono" cor="textMuted" fixo>{valor}</TextoPx>
						</Linha>
					))}
					<Linha e={{alignItems: 'center', height: 42, borderBottomWidth: 1, borderColor: cor.divider}}>
						<Caixa e={{width: 200}}>
							<TextoPx tamanho={13} linha={16} fixo>Preferências</TextoPx>
						</Caixa>
						<TextoPx tamanho={12} linha={16} familia="mono" cor="textMuted" truncar>{dados.arquivo}</TextoPx>
					</Linha>
				</Coluna>
			);
	}
}

/**
 * A pasta do template (a raiz do repositório): o campo confere o que se digita na ponte, e "Usar esta pasta" a troca. Trocar fecha as sessões
 * vivas e reabre tudo na pasta nova; se o pi está trabalhando, pede uma segunda confirmação antes.
 */
function SecaoDaPasta({raiz, gravada, grava, validarPasta, sessoes}: {raiz: string; gravada?: string; grava: (p: Partial<ConfiguracoesDoEstudio>) => Promise<Resposta>; validarPasta?: (pasta: string) => Promise<Resposta>; sessoes: {vivas: number; trabalhando: readonly string[]}}) {
	const [texto, setTexto] = useState(raiz);
	const [erro, setErro] = useState<string | undefined>();
	const [confirmando, setConfirmando] = useState(false);
	const [aplicando, setAplicando] = useState(false);
	// A raiz em uso é o que a ponte diz; quando ela muda (aqui ou noutro lugar), o campo acompanha.
	useEffect(() => {
		setTexto(raiz);
		setErro(undefined);
		setConfirmando(false);
	}, [raiz]);
	// Confere enquanto digita: a ponte olha o disco (remotion.config.ts, src/videos/, o script novo, a extensão do pi).
	const [conferido, setConferido] = useState<string | undefined>(raiz);
	useEffect(() => {
		let vivo = true;
		setConfirmando(false);
		if (texto.trim() === '' || texto === raiz) {
			setErro(undefined);
			setConferido(texto);
			return;
		}
		void (validarPasta?.(texto) ?? Promise.resolve({ok: true as const})).then((r) => {
			if (!vivo) return;
			setErro(r.ok ? undefined : r.erro);
			setConferido(texto);
		});
		return () => {
			vivo = false;
		};
	}, [texto, raiz, validarPasta]);

	const mudou = texto.trim() !== '' && texto !== raiz;
	const valida = mudou && conferido === texto && erro === undefined;
	const aplicar = () => {
		if (!valida || aplicando) return;
		if (sessoes.trabalhando.length > 0 && !confirmando) return setConfirmando(true);
		setAplicando(true);
		void grava({pastaDoTemplate: texto}).then((r) => {
			setAplicando(false);
			setConfirmando(false);
			if (!r.ok) setErro(r.erro);
		});
	};
	return (
		<Coluna e={{gap: espaco[4]}} nome="Config.pasta">
			<Campo rotulo="Pasta do template" descricao="A raiz do repositório: onde estão remotion.config.ts, src/videos/ e o harness. É nela que os vídeos nascem e que o pi trabalha.">
				<Linha e={{alignItems: 'start', gap: espaco[2]}}>
					<CampoDePasta valor={texto} onMudar={setTexto} onEnviar={aplicar} erro={erro} largura={560} rotuloDoSeletor="Escolher esta pasta" testId="config-pasta" ajuda={mudou && valida ? 'É um template. Falta só usar esta pasta.' : undefined} />
					<Botao familia="principal" desabilitado={!valida} carregando={aplicando} onClick={aplicar} testId="config-pasta-usar">{confirmando ? 'Interromper e trocar' : 'Usar esta pasta'}</Botao>
				</Linha>
			</Campo>
			<Linha2 titulo="Em uso agora" descricao={raiz}>
				<Tag tom="sucesso" icone="check">{gravada && gravada === raiz ? 'a que você escolheu' : 'a do repositório do Estúdio'}</Tag>
			</Linha2>
			{confirmando && sessoes.trabalhando.length > 0 && (
				<Linha e={{alignItems: 'start', gap: espaco[2], padding: espaco[3], backgroundColor: cor.warnBg, borderRadius: raio.md}} testId="config-pasta-aviso">
					<Icone nome="triangle-alert" tamanho={16} cor="warnStrong" />
					<Caixa e={{flexGrow: 1, minWidth: 0}}>
						<TextoPx tamanho={13} linha={19} cor="warnText">{`O pi está trabalhando em ${sessoes.trabalhando.join(', ')}. Trocar a pasta fecha a sessão e interrompe o turno. Clique de novo em "Interromper e trocar" para seguir.`}</TextoPx>
					</Caixa>
					<Botao familia="semBorda" tamanho="sm" onClick={() => setConfirmando(false)} testId="config-pasta-voltar">Voltar</Botao>
				</Linha>
			)}
			<TextoPx tamanho={12} linha={18} cor="textMuted">{sessoes.vivas > 0 ? `Trocar a pasta fecha as ${sessoes.vivas === 1 ? 'sessão aberta' : `${sessoes.vivas} sessões abertas`} e reabre a lista de vídeos na pasta nova.` : 'Trocar a pasta reabre a lista de vídeos na pasta nova. Nenhuma sessão está aberta.'}</TextoPx>
		</Coluna>
	);
}
