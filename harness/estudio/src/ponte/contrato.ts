/**
 * O contrato entre as telas do Estúdio e o core (docs/harness/desenho.md, "Contrato Estúdio ↔ core").
 * Tudo roda no mesmo processo Bun: as telas chamam `enviar` e escutam `assinar`. A ponte real fala com o core e com o
 * pi (pelo pi-acp); a ponte de roteiro toca uma sequência fixa de mensagens, para a galeria e os testes.
 */
import type {Alvo, CamadaVeto, CondicaoMeta, Estado, EstiloDoVideo, Evento, Fase, Modelo, Papel} from '../../../core';

/**
 * As preferências do Estúdio, gravadas em `~/.config/video-harness/estudio.json`. Nenhuma chave mora aqui: chaves e logins
 * ficam onde sempre ficaram (`gemini.key`, o `auth.json` do pi) e o Estúdio só diz onde estão (`ChaveGuardada`).
 */
export type ConfiguracoesDoEstudio = {
	/**
	 * O modelo com que as sessões novas nascem: o id (`claude-opus-5-5`, da Anthropic) ou `provedor/id` para outro provedor do pi.
	 * `padrao-do-pi` deixa o modelo que o próprio pi escolheu. Sessões que já existem seguem com o delas.
	 */
	modelo: string;
	/** O raciocínio das sessões novas: baixo, médio e alto são os níveis `low`, `medium` e `high` do pi. */
	raciocinio: 'baixo' | 'medio' | 'alto';
	/** O modelo da sessão do revisor (o papel `revisor` de `harness/papeis/`), ou `do-papel` para o que o arquivo do papel diz. */
	modeloDoRevisor: string;
	/** A raiz do repositório do template (onde ficam `remotion.config.ts` e `src/videos/`). Sem ela, a do repositório do Estúdio. */
	pastaDoTemplate?: string;
	/** `sistema` segue a preferência do sistema; `reduzido` e `normal` mandam por cima dela. */
	movimento: 'sistema' | 'reduzido' | 'normal';
	mostrarBroto: boolean;
	/** A largura do painel do vídeo, que o arrastar deixa gravada. */
	larguraDoPainel?: number;
	primeiroUso: {concluido: boolean; modelo?: string; provedor?: string};
};

/** O `modeloDoRevisor` que não troca nada: vale o modelo do arquivo do papel (`harness/papeis/revisor.md`). */
export const MODELO_DO_PAPEL = 'do-papel';

/** O `modelo` que não escolhe nada: a sessão nasce com o modelo que o pi tem como padrão. */
export const MODELO_PADRAO_DO_PI = 'padrao-do-pi';

/** O nível de raciocínio do Estúdio e o nome dele no pi. */
export const NIVEL_DO_PI = {baixo: 'low', medio: 'medium', alto: 'high'} as const;

/** O que a aba Navegador mostra: o Chrome que o painel do produto e a captura usam, e onde fica o login do produto. Só caminhos. */
export type NavegadorDeCaptura = {chrome: string | null; perfil: string; perfilExiste: boolean};

/** Um provedor com login no pi (`~/.pi/agent/auth.json`): só o nome e o tipo de login, nunca o token. */
export type ProvedorDoPi = {id: string; login: 'oauth' | 'chave'};

/** Onde uma chave está guardada, e se está lá. O valor nunca sai do core. */
export type ChaveGuardada = {id: string; rotulo: string; onde: string; existe: boolean};

export type Acao =
	| {tipo: 'listar'}
	| {tipo: 'assinar'; slug: string; desde?: number}
	/**
	 * As escolhas do diálogo de novo vídeo vão tipadas até o `bun run novo`, não só no texto do pedido. Tudo opcional, e o que falta
	 * fica no padrão do template: `marca` é o id de `src/brands/` (`--marca`); `slug` é o nome da pasta (sem ele, vem do título; com ele, um
	 * que já existe é recusado, não renomeado); `estilo` é `--estilo` (papel); `vertical` é `--vertical` (1080×1920); `narracao: false` é
	 * `--sem-narracao` (o briefing nasce sem voz).
	 */
	| {tipo: 'video_novo'; pedido: string; titulo: string; modelo?: Modelo; marca?: string; slug?: string; estilo?: EstiloDoVideo; vertical?: boolean; narracao?: boolean}
	| {tipo: 'sessao_nova'; slug: string; modelo?: Modelo; papel?: Papel}
	| {tipo: 'trocar_modelo'; sessao: string; modelo: Modelo}
	/** A ponte devolve o eco (`EventoAgente` `usuario`) da mensagem. `eco: false` manda sem ecoar (o "Siga de onde parou" do Continuar). */
	| {tipo: 'mensagem'; sessao: string; texto: string; quando: 'agora' | 'depois'; eco?: boolean}
	/**
	 * Comenta um item do vídeo `slug` (o vídeo vem sempre da tela: a ponte não adivinha). `respondeA` é o seq do comentário que este
	 * responde (aberto, no mesmo item): a conversa do player. Sem ele, é um comentário novo.
	 */
	| {tipo: 'comentar'; slug: string; item: string; alvo?: Alvo; texto: string; respondeA?: number}
	| {tipo: 'aprovar'; slug: string; pedido: number}
	| {tipo: 'pedir_mudanca'; slug: string; pedido: number; texto: string}
	| {tipo: 'meta'; sessao: string; condicao: CondicaoMeta}
	/** Cancela a meta da sessão (grava `meta_encerrada`): o pi não segue mais sozinho e a sessão volta a esperar você. Sem meta, não faz nada. */
	| {tipo: 'meta_cancelar'; sessao: string}
	/**
	 * Lista os arquivos do vídeo `slug` que a pessoa pode apontar ao pi com "@": o que está em `src/videos/<slug>/` e em `public/<slug>/`
	 * (as capturas), como caminhos relativos à raiz do template, na ordem do menu. A resposta leva a lista em `arquivos`.
	 */
	| {tipo: 'arquivos_listar'; slug: string}
	| {tipo: 'parar'; sessao: string}
	| {tipo: 'desfazer_veto'; slug: string; veto: number}
	/** A pessoa escolheu manter a mudança do veto: a ponte esquece o "antes" dele, e o botão de desfazer não volta depois de reiniciar. */
	| {tipo: 'veto_manter'; slug: string; veto: number}
	/** Pede as preferências (a ponte responde com a mensagem `config`). */
	| {tipo: 'config_ler'}
	/** Diz se uma pasta é um template, sem gravar nada (a tela confere enquanto se digita). */
	| {tipo: 'pasta_validar'; pasta: string}
	/**
	 * Grava só os campos enviados e responde com a mensagem `config`. Com `pastaDoTemplate` a ponte valida a pasta (`remotion.config.ts`,
	 * `src/videos/` e o script `novo` do `package.json`); se não for um template, nada é gravado e a resposta traz o erro. Se for, ela fecha
	 * as sessões vivas e reabre na nova raiz, e a mensagem `config` leva a `raiz` nova.
	 */
	| {tipo: 'config_gravar'; config: Partial<ConfiguracoesDoEstudio>};

/** `erro` é a frase da ponte para a pessoa: o Estúdio a mostra como veio. `arquivos` só vem de `arquivos_listar`. */
export type Resposta = {ok: true; sessao?: string; slug?: string; arquivos?: string[]} | {ok: false; erro: string};

export type ResumoNaLista =
	| {slug: string; titulo: string; legado: false; fase: Fase; esperando: boolean; gasto: number}
	| {slug: string; titulo: string; legado: true}
	/** O histórico existe mas não se lê: `erro` traz o arquivo e a linha. Os outros vídeos seguem na lista. */
	| {slug: string; titulo: string; legado: false; ilegivel: true; erro: string};

/** O `session/update` do ACP, vindo do pi-acp, normalizado. Efêmero: não vai para o histórico. */
export type EventoAgente =
	/** O eco da mensagem do usuário (o Estúdio não a inventa): `depois` espera o turno em curso acabar. */
	| {tipo: 'usuario'; texto: string; quando: 'agora' | 'depois'}
	| {tipo: 'turno_inicio'; modelo: Modelo; papel?: Papel}
	| {tipo: 'texto'; delta: string}
	| {tipo: 'raciocinio'; delta: string}
	| {tipo: 'plano'; passos: {texto: string; feito: boolean}[]}
	| {tipo: 'ferramenta_inicio'; chamada: string; nome: string; args: unknown}
	| {tipo: 'ferramenta_progresso'; chamada: string; texto: string}
	| {tipo: 'ferramenta_fim'; chamada: string; ok: boolean; resumo: string; vetada?: {camada: CamadaVeto; motivo: string}}
	| {tipo: 'contexto'; usado: number; janela: number}
	| {tipo: 'turno_fim'}
	| {tipo: 'erro'; texto: string};

export type Mensagem =
	| {tipo: 'lista'; videos: ResumoNaLista[]}
	/** `historico`: os eventos que o `estado` já dobrou, para o Estúdio ter a hora e o autor de cada item, as paradas e os achados. */
	/** `desfaziveis`: os seqs dos vetos da auditoria que ainda se desfazem (o "antes" está guardado e o arquivo é o que o turno deixou). */
	| {tipo: 'snapshot'; slug: string; estado: Estado | {legado: true; slug: string}; historico?: Evento[]; desfaziveis?: number[]}
	| {tipo: 'evento'; slug: string; evento: Evento}
	| {tipo: 'agente'; slug: string; sessao: string; ev: EventoAgente}
	| {tipo: 'sessao'; slug: string; sessao: string; modelo: Modelo; papel?: Papel; viva: boolean}
	/**
	 * As preferências, o que o pi tem de login e onde as chaves estão guardadas. `piEncontrado`: há pi (no PATH ou em `~/.pi/agent`).
	 * `raiz` é a pasta do template que a ponte usa agora; quando ela muda, tudo o que a tela sabia dos vídeos é do passado.
	 * `arquivoExiste`: o `estudio.json` existe (sem ele, é o primeiro uso). `sobre`: nome e versão do que o Estúdio usa.
	 */
	| {
			tipo: 'config';
			config: ConfiguracoesDoEstudio;
			provedores: ProvedorDoPi[];
			chaves: ChaveGuardada[];
			piEncontrado: boolean;
			arquivo: string;
			arquivoExiste: boolean;
			raiz: string;
			navegador: NavegadorDeCaptura;
			sobre: {nome: string; valor: string}[];
	  };

export interface Ponte {
	enviar(acao: Acao): Promise<Resposta>;
	/** Devolve a função que cancela a assinatura. */
	assinar(ouvinte: (m: Mensagem) => void): () => void;
	fechar(): Promise<void>;
}
