# Harness de vídeos · desenho

> Esboço de tipos e fronteiras, antes de código. Status: **proposta**; as decisões aceitas estão no registro
> abaixo. Mudanças aceitas depois entram ali com data e quem aceitou; divergências ficam em "Em aberto".

## Registro de decisões

| Data | Decisão | Quem aceitou |
|---|---|---|
| 26/11/2026 | O Estúdio é feito em GPUIX (React sobre GPUI, em Bun), não em Electron | dono do projeto |
| 26/11/2026 | Não fazer fork do raea; trazer as ideias dele (seção "Ideias do raea") | dono do projeto |
| 26/11/2026 | O pi é o único harness de agente. Ele chama os modelos direto; o Estúdio não chama Claude Code, Codex nem outro cliente | dono do projeto |
| 26/11/2026 | O chat padrão é o pi. O modelo é escolha de quem usa; o padrão é Claude Opus 5.5 (`claude-opus-5-5`) | dono do projeto |
| 26/11/2026 | O Estúdio fala com o pi pelo ACP, com o adaptador `pi-acp` da comunidade que rodar em Bun | dono do projeto |
| 26/11/2026 | Adaptador: `pi-acp@0.0.35` (svkozak), um processo por sessão de vídeo; `@geohar/pi-acp` é o plano B. Os comandos de extensão (`/video`, `/aprovar`) não passam pelo ACP: o Estúdio chama o core direto (teste em `harness/experimentos/pi-acp/`) | escolhido pelo teste, dentro da decisão do dono |
| 26/11/2026 | Depois de um veto da auditoria, sempre perguntar antes de desfazer | dono do projeto |
| 26/11/2026 | Captura de telas com `Bun.WebView` (backend Chrome) transmitido para o app; o teste diz se dá certo | dono do projeto |
| 26/11/2026 | Vídeos que já existem ficam como legado: aparecem no Estúdio só para leitura e não ganham histórico | dono do projeto |
| 26/11/2026 | Aprovação vencida só avisa: nada é bloqueado quando um artefato muda depois de aprovado | dono do projeto |
| 26/11/2026 | Depois de você aprovar, o agente segue sozinho | dono do projeto |
| 26/11/2026 | Termos das assinaturas não são preocupação do desenho | dono do projeto |

Substituída em 26/11/2026: "os agentes rodam pelo ACP, com Claude Code e Codex no chat e o pi onde for
conveniente". Com o pi como único harness, saem o MCP e as camadas que só valiam para outros agentes ACP.

### Ajustes da implementação do core (26/11/2026)

O código em `harness/core/` corrigiu lacunas deste texto. Onde divergem, vale o código:

- `reduzir(eventos, slug)`: nenhum evento traz o slug.
- `Estado.concluidas`: a fase atual é a primeira não concluída. Uma aprovação conclui a fase e um pedido novo não a
  faz voltar.
- `fase_concluir` fecha toda fase sem portão de **aprovação**: pedido, pasta, material, telas (depois da confirmação) e
  narração (depois do custo aprovado).
- `chaveGeracao` inclui a tomada (a e b da mesma fala têm chaves diferentes), e a estimativa recebe voz, modelo e
  ajustes, porque a chave depende deles.
- `Legado = {legado: true; slug}`: vídeo sem `historico.jsonl`. Toda regra o recusa.
- `Veredito` ganhou `aviso`: aprovação vencida e arquivos compartilhados passam com aviso.
- `anexar` reduz o histórico mais o evento novo antes de gravar. Um evento impossível (referência inexistente, geração
  repetida) nunca entra.

### Ajustes da implementação das ferramentas, da CLI e da extensão (26/11/2026)

O código de `harness/core` (acoes, ferramentas, narracao, contexto, andamento, auditoria, videos), `harness/cli` e `harness/pi`
corrigiu mais lacunas. Onde divergem deste texto, vale o código:

- `Ctx.estado()` e `Ctx.eventos()` são funções que leem o disco a cada chamada (depois de um `anexar` o estado já é o novo),
  e o `Ctx` traz `deps` (raiz, executor, fetch, arquivo da chave) e `anexar` (que grava e regenera o `ANDAMENTO.md`).
- A disponibilidade por fase não está na definição da ferramenta: vem só de `FERRAMENTAS_FASES` (`fases.ts`), via `podeUsar`.
- `fase_concluir` de `telas` e de `narracao` agora exige o portão aprovado (o texto antigo dizia "depois da confirmação" e
  "depois do custo aprovado", mas `podeUsar` não conferia).
- Toda recusa de um agente (por `podeUsar` ou por regra de gasto dentro da ferramenta) vira um evento `veto`: camada `ferramenta`,
  `extensao_pi` ou `auditoria`. Um humano recusado não deixa veto.
- `portao_pedir('narracao')` calcula o custo da estimativa (o agente não informa valor); o custo vai no pedido e quem
  aprova é você. Não há orçamento por vídeo (decisão de 26/11/2026): a aprovação de cada geração é o limite. Só um histórico
  antigo, que ainda guarda `briefing.orcamento`, continua recusando o que passa dele. `narracao_gerar` refaz a estimativa e recusa se o total mudou desde o custo aprovado, e se gerar o que falta passa do
  aprovado menos o gasto. Chave já gerada nunca gera de novo. A chave da Gemini API é lida de
  `~/.config/video-harness/gemini.key` só na hora de gerar; `podeLer` e `podeRodar` recusam esse caminho.
- `render('completo')` é `bun run render` seguido de `bun run narrar` (o arquivo é `out/<slug>-narrado.mp4`) e só existe na fase
  `completo`. `conferir` mede o MP4 do render vigente (`conferir --mp4`), junto com `audio`, e o `conferencia_feita` aponta o
  `seq` desse render.
- A auditoria deixa de fora `historico.jsonl`, `ANDAMENTO.md` e `.trava` (o core os escreve a cada evento); quem tenta editá-los pelo
  `write`/`edit` já foi barrado no gancho. O snapshot é `git status` mais o hash de cada arquivo; um turno que começa sem vídeo
  na sessão não é auditado.
- Sem vídeo na sessão do pi, `write` e `edit` ficam barrados (a leitura da chave e o `podeRodar` valem sempre). A sessão guarda o
  vídeo atual com `pi.appendEntry('video-harness', {slug})` e o recupera em `session_start`.
- A linha de comando chama as ferramentas como um agente da sessão `cli` (para as regras valerem como no pi); `aprovar` é humano
  e confere que o arquivo do pedido não mudou desde o pedido.
- `bun run novo` agora roda no bun e abre o `historico.jsonl` (autor humano: `$USER`, nunca e-mail); o `ANDAMENTO.md` do vídeo
  nasce gerado, não copiado do molde.
- `harness/pi/tipos.ts` descreve à mão a parte usada da API de extensões do pi: o pacote `@earendil-works/pi-coding-agent` não
  está nas dependências do repositório, então o `bun run tipos` não o enxerga (em tempo de execução o pi o entrega à extensão).
- Aprovar pelo bash está fechado (achado na revisão): `podeRodar` recusa `harness ... aprovar` e qualquer comando que cite
  `historico.jsonl`, `ANDAMENTO.md` ou `.trava`. E a auditoria do fim do turno aponta (veto e aviso) toda aprovação que entrou
  no histórico durante o turno sem passar pelo `/aprovar` daquela sessão.
- Vídeo sem voz (`briefing.narracao` falso): a fase `narracao` conclui sem custo a aprovar, o `render('completo')` não roda o
  `narrar` e o artefato do portão `completo` é `out/<slug>.mp4`.

### Ajustes da implementação do primeiro papel, o revisor (26/11/2026)

Passo 3 da ordem de construção. O código de `harness/core` (papeis, papel, ferramentas), `harness/papeis/` e `harness/pi` corrigiu
mais lacunas. Onde divergem deste texto, vale o código:

- **Papéis são dados.** `harness/papeis/<nome>.md` traz o frontmatter (`nome`, `descricao`, `fases`, `ferramentas`, `guia`, `modelo`) e,
  no corpo, as instruções. `carregarPapeis` valida com TypeBox e o nome tem de ser o do arquivo. Acrescentar um papel é acrescentar um
  arquivo: por isso `Papel` deixou de ser a união fechada de seis nomes e é o nome do arquivo. Só existe o `revisor`.
- **Um papel roda como outro processo do pi**, não pelo ACP: `rodarPapel({papel, slug, modelo?}, deps)` chama
  `pi -p --mode json --no-session -e <repo>/harness/pi/index.ts --model <m> --tools <lista> --append-system-prompt <instruções>
  --append-system-prompt <contexto> <tarefa>`, mais `--no-extensions --no-skills --no-prompt-templates --no-context-files --no-mcp`
  para o contexto ser limpo. O executor é o mesmo `Executor` das ações (ganhou `env`), então os testes passam um falso. O vídeo e o
  papel vão pelo ambiente (`HARNESS_SLUG`, `HARNESS_PAPEL`); a extensão os lê, grava o autor dos eventos como
  `{sessao: {papel}}` e barra tudo o que não está na lista do papel (e a leitura de `historico.jsonl`, `ANDAMENTO.md` e do README
  do vídeo). Sem `HARNESS_PAPEL`, a sessão é a de quem constrói, como antes.
- **Contexto limpo é estrutura, não pedido de boa vontade.** O revisor não tem `video_estado` (o `ANDAMENTO.md` traz as decisões e as
  respostas aos achados, que são justificativas). Ele recebe, no prompt, o render vigente, os arquivos do vídeo, os achados do
  `conferir` sem as respostas e as seções 1 e 10 do guia (`contextoDoPapel`). Para ver quadros ele tem a ferramenta `folha`, que
  escreve só `out/folha-<slug>.jpg`.
- **O feed carrega a revisão.** `render` agora publica um item por render (`prova-<seq>` ou `render-<seq>`, com o seq do
  `render_feito`), da sessão que o fez. `revisao_registrar({veredito: 'entregar' | 'refazer', achados})`, só do papel `revisor`,
  anexa um `comentario` por achado no item do render e depois um `item_publicado` do tipo novo `revisao`, com
  `revisao: {render, veredito}`; `pendentesDa` os entrega à sessão que publicou o render. `Estado.renders.<alcance>.revisao` guarda o
  veredito e um render novo começa sem ela. O achado é `{quadro | em, marco?, texto, gravidade}`, com gravidade `alta`, `media`,
  `baixa` ou `nao_verificavel` (o "não verificável" do guia). O comentário vai sem `alvo` (não há ponto x, y): o lugar vai no texto.
- **Quem pede:** `revisao_pedir({modelo?})` (fases prova e completo, não numa sessão de papel), `bun run harness revisar <slug>
  [--modelo p/id]` e `/revisar [p/id]` na extensão. A sessão que publicou o render recebe os achados no retorno da ferramenta e já
  os marca como lidos; vinda da linha de comando ou do `/revisar`, eles ficam no feed para ela.
- **Regra do portão:** `portao_pedir('completo')` é recusado até haver uma `revisao` do render completo vigente. Um veredito
  `refazer` não o fecha (a aprovação continua do humano), mas o pedido sai com aviso.

## O que o harness é

Um núcleo TypeScript (`harness/core`) que sabe as fases, os portões, os custos e as ações de um vídeo, e o pi como
o único harness de agente, com uma extensão (`harness/pi`) que registra as ferramentas e os ganchos do core. O pi
chama os modelos direto, com o modelo que você escolher (padrão: Claude Opus 5.5). O Estúdio é um app GPUIX que
fala com o pi pelo ACP, por um adaptador `pi-acp`.

```
Estúdio (GPUIX, Bun) ── ACP (pi-acp) ──► pi + extensão harness/pi ──► modelos (padrão claude-opus-5-5)
   │  feed · player · revisão                     │ ferramentas e ganchos do core
   │  painel do produto (Bun.WebView)             │
   └──────────── chama direto ──► core ◄──────────┘
                                   └──► scripts de hoje (render, folha, conferir, audio, narrar)
terminal: o mesmo pi com a mesma extensão, sem o Estúdio
```

## Duas formas consideradas

**A. Um `video.spec.json` dono de tudo** (briefing, marcos, falas, planos), gerando `timeline.json` e
`narracao.json`. Rejeitada: o Remotion, a trilha e o `narrar` já leem esses arquivos; o spec viraria um segundo
dono dos mesmos dados, com um passo de geração que pode ficar para trás. E o agente continuaria editando TSX.

**B. Cada arquivo de hoje continua dono do que já é; o core só acrescenta o que falta.** Escolhida.

| Dado | Dono | Quem lê |
|---|---|---|
| Marcos, bpm, cenas | `timeline.json` | Remotion, trilha, narrar, conferir, core |
| Falas e janelas | `narracao.json` | narrar, core (estimativa de custo) |
| Direção e storyboard | `tratamento.md` | humano, agente; o core só guarda o hash aprovado |
| Cenas | `*.tsx` | Remotion |
| Fases, portões, decisões, comentários, custos, gerações | **`historico.jsonl`** (novo) | core, app |
| Andamento legível | `ANDAMENTO.md`, **gerado** do histórico | humano, git |

Isso corrige a sugestão anterior de "spec único": não há spec novo, há um histórico de eventos.

## Módulos do core

```
harness/core/
  esquemas.ts     TypeBox: Timeline, Narracao, Briefing, Evento (uma biblioteca de schema só; o pi já usa TypeBox)
  fases.ts        FASES: a tabela de fases e portões (dados, não código)
  historico.ts    ler(slug) / anexar(slug, evento) em src/videos/<slug>/historico.jsonl, com trava por vídeo
  estado.ts       reduzir(eventos) → Estado        (puro; o app usa a mesma função)
  artefatos.ts    hash de arquivo; verificar(estado) → avisos de aprovação vencida   (lê disco)
  regras.ts       podeUsar(estado, ferramenta) · podeEditar(estado, caminho) · podeRodar(estado, comando)  (puro)
  custos.ts       estimarNarracao(narracao, preco) · chaveGeracao(...)   (puro)
  marcos.ts       marcoDoQuadro(timeline, quadro) → {marco, de, ate}      (puro)
  contexto.ts     contextoDaFase(estado) → texto (as seções do guia que a fase pede)
  ferramentas.ts  FERRAMENTAS: definição única que os adaptadores registram
  acoes.ts        chama os scripts e devolve relatórios tipados
  andamento.ts    gerarAndamento(estado) → markdown
  auditoria.ts    auditar(estado, mudancas) → vetos   (o que mudou no disco contra podeEditar)
  itens.ts        pendentesDa(estado, sessao) · elementoNoPonto(...)  (o feed e os comentários)
harness/cli/      bun harness <ferramenta> --json
harness/pi/       extensão do pi
harness/estudio/  app GPUIX: cliente ACP do pi (pi-acp), feed, player, painel do produto
```

## Tipos

### Fases e portões

```ts
type Fase = 'pedido' | 'pasta' | 'material' | 'tratamento' | 'telas' | 'prova' | 'narracao' | 'completo';

/** O que fecha a fase. `null` = a fase se conclui sozinha (o agente chama fase_concluir). */
type Portao =
	| {tipo: 'aprovacao'; artefato: (slug: string) => string} // aprovação vale para o hash do que foi visto
	| {tipo: 'confirmacao'; pergunta: string}                 // "os servidores do produto estão no ar?"
	| {tipo: 'custo'};                                        // aprovação de uma estimativa

const FASES: readonly {id: Fase; portao: Portao | null; guia: string[]}[] = [
	{id: 'pedido',     portao: null, guia: ['Direção antes de efeito']},
	{id: 'pasta',      portao: null, guia: []},
	{id: 'material',   portao: null, guia: ['1. O que nos diferencia']},
	{id: 'tratamento', portao: {tipo: 'aprovacao', artefato: (s) => `src/videos/${s}/tratamento.md`}, guia: ['2. Roteiro', 'Direção antes de efeito']},
	{id: 'telas',      portao: {tipo: 'confirmacao', pergunta: 'Os servidores do produto estão no ar e você está logado?'}, guia: ['4. Telas: reais primeiro']},
	{id: 'prova',      portao: {tipo: 'aprovacao', artefato: (s) => `out/${s}.mp4`}, guia: ['3. Edição e motion', '8. Receita técnica (reaproveite)']},
	{id: 'narracao',   portao: {tipo: 'custo'}, guia: ['6. Narração']},
	{id: 'completo',   portao: {tipo: 'aprovacao', artefato: (s) => `out/${s}-narrado.mp4`}, guia: ['9. Checklist de um vídeo novo', '10. Conferência medida']},
];
```

O portão de `confirmacao` da fase `telas` abre a fase em vez de fechá-la: o agente pede, você confirma, ele
captura. Ver "Em aberto".

### Eventos (o histórico)

```ts
type Autor = {tipo: 'humano'; nome: string} | {tipo: 'agente'; sessao: Sessao};
/** Uma sessão do pi: o modelo que ela usa e, opcionalmente, o papel (um modelo de instruções por cima). */
type Sessao = {id: string; modelo: Modelo; papel?: Papel; origem: 'estudio' | 'terminal'};
/** Provedor e modelo como o pi os nomeia. Padrão: {provedor: 'anthropic', id: 'claude-opus-5-5'}. */
type Modelo = {provedor: string; id: string};
type Papel = 'roteirista' | 'diretor' | 'capturador' | 'editor' | 'narrador' | 'revisor';
type Artefato = {caminho: string; hash: string};
/** Onde, na imagem, um comentário foi preso; `elemento` diz qual JSX desenhou aquele ponto. */
type Alvo = {quadro: number; x: number; y: number; marco: string; elemento?: {arquivo: string; linha: number; coluna: number; componente: string}};
type TipoItem = 'tratamento' | 'storyboard' | 'tela' | 'folha' | 'prova' | 'render' | 'conferencia';
/** A voz é cobrada em dólares (tokens de áudio e de texto do Gemini); o Lottie, em créditos. */
type Custo = {servico: 'gemini'; dolares: number} | {servico: 'lottie'; creditos: number};

type Evento = {seq: number; em: string /* ISO */; por: Autor} & (
	| {tipo: 'video_criado'; briefing: Briefing}
	| {tipo: 'briefing_atualizado'; campos: Partial<Briefing>}
	| {tipo: 'fase_concluida'; fase: Fase}
	| {tipo: 'portao_pedido'; fase: Fase; resumo: string; artefato?: Artefato; custo?: Custo}
	| {tipo: 'portao_aprovado'; pedido: number /* seq do portao_pedido */}
	| {tipo: 'mudanca_pedida'; pedido: number; texto: string}
	| {tipo: 'item_publicado'; item: string; tipoItem: TipoItem; titulo: string; artefatos: Artefato[]; sessao: string}
	| {tipo: 'comentario'; item: string; alvo?: Alvo; texto: string; respondeA?: number} // vai para a sessão que publicou o item; respondeA: o seq de um comentário aberto do mesmo item
	| {tipo: 'comentario_entregue'; comentario: number; sessao: string}      // a sessão leu (vivo ou na volta)
	| {tipo: 'comentario_resolvido'; comentario: number; como: string; item?: string /* item novo, o "depois" */}
	| {tipo: 'meta_definida'; sessao: string; condicao: CondicaoMeta}        // o /meta do raea (seção "Ideias")
	| {tipo: 'meta_encerrada'; sessao: string; motivo: 'cancelada' | 'cumprida' | 'desistiu'}  // tira a meta da sessão (26/11/2026)
	| {tipo: 'veto'; sessao: string; ferramenta: string; motivo: string; camada: CamadaVeto}
	| {tipo: 'decisao'; texto: string; onde?: string}
	| {tipo: 'geracao_feita'; chave: string; arquivo: string; custo: Custo}
	| {tipo: 'render_feito'; alcance: 'prova' | 'completo'; artefato: Artefato}
	| {tipo: 'conferencia_feita'; render: number; achados: Achado[]}
	| {tipo: 'achado_respondido'; conferencia: number; achado: string; resposta: string}
);

type Achado = {id: string; origem: 'conferir' | 'audio'; tipo: string; em: number /* s */; marco?: string; texto: string};
/** Até quando o agente segue sem parar para conversar. Nunca atravessa um portão. */
type CondicaoMeta =
	| {tipo: 'proximo_portao'}                       // segue até pedir a próxima aprovação
	| {tipo: 'conferencia_limpa'}                    // render → conferir → corrigir, até não sobrar achado sem resposta
	| {tipo: 'comentarios_resolvidos'; item: string};
type CamadaVeto = 'ferramenta' | 'extensao_pi' | 'auditoria';

type Briefing = {
	pedido: string; feature: string; repositorio: string;
	marca: string; titulo: string; narracao: boolean;
	publico: string; duracao: number; formato: 'horizontal' | 'vertical';
	siglas: {escrita: string; falada: string}[];
	obrigatorio: string[];
	orcamento?: Custo | null;   // legado: sem orçamento por vídeo (26/11/2026). Históricos antigos o têm; nada novo o preenche
	padroesAplicados: string[];
};
```

Regras do histórico:
- Só o core escreve, e só anexa. Cada linha é um evento com `seq` crescente.
- **Aprovar é anexar `portao_aprovado`**, vindo do app ou do terminal, nunca do agente (`regras.ts` recusa
  `portao_aprovado` com `por.tipo === 'agente'`).
- Uma trava por vídeo (`src/videos/<slug>/.trava` com o pid): o Estúdio e o terminal não escrevem no mesmo vídeo ao
  mesmo tempo; o segundo recebe "o vídeo está aberto no Estúdio".

### Estado (derivado)

```ts
type Estado = {
	slug: string; seq: number; briefing: Briefing;
	fase: Fase; // a primeira fase não concluída
	portoes: Partial<Record<Fase, PortaoEstado>>;
	custos: {orcamento: Custo | null /* só de um histórico antigo */; aprovado: number; gasto: number};
	geracoes: Record<string /* chave */, string /* arquivo */>;
	renders: {prova?: RenderEstado; completo?: RenderEstado};
	itens: Record<string, {seq: number; tipoItem: TipoItem; titulo: string; artefatos: Artefato[]; sessao: string}>;
	comentarios: {seq: number; item: string; alvo?: Alvo; texto: string; entregue: boolean; respondeA?: number}[]; // abertos
	metas: Record<string /* sessão */, CondicaoMeta>;
	decisoes: {seq: number; texto: string; onde?: string}[];
};

/** O que uma sessão ainda não leu: comentários nos itens que ela publicou. `video_estado` devolve isso a qualquer
 *  sessão, dentro ou fora do Estúdio, para nenhum comentário ficar parado num arquivo. */
function pendentesDa(e: Estado, sessao: string): Estado['comentarios'];

type PortaoEstado =
	| {situacao: 'pendente'; pedido: number; resumo: string; artefato?: Artefato; custo?: Custo}
	| {situacao: 'mudanca'; pedido: number; texto: string}
	| {situacao: 'aprovado'; pedido: number; artefato?: Artefato}
	| {situacao: 'vencido'; pedido: number; aprovado: Artefato; atual: string}; // só artefatos.verificar produz

type RenderEstado = {seq: number; artefato: Artefato; conferencia?: {seq: number; pendentes: Achado[]}};

function reduzir(eventos: Evento[]): Estado;                      // puro
function verificar(estado: Estado, hash: (p: string) => string): Estado; // marca 'vencido' se o arquivo mudou
```

`vencido` existe porque a aprovação vale para o que foi visto: se o `tratamento.md` mudou depois de aprovado, o
Estúdio **avisa** ("o tratamento mudou desde que você aprovou", com o antes e o depois) e oferece pedir uma nova
aprovação. Nada é bloqueado: as ferramentas da fase seguinte continuam liberadas (decisão de 26/11/2026).

### Regras (o que o gancho `tool_call` consulta)

```ts
type Veredito = {ok: true} | {ok: false; motivo: string}; // o motivo diz o que fazer, não só o que falhou

function podeUsar(e: Estado, ferramenta: NomeFerramenta, args: unknown): Veredito;
function podeEditar(e: Estado, caminho: string): Veredito;
//  - nunca: src/videos/_modelo/**, historico.jsonl, ANDAMENTO.md
//  - src/videos/<slug>/*.tsx só depois do tratamento aprovado (vencido não bloqueia, só avisa)
//  - vídeo legado (sem historico.jsonl): nada; o Estúdio só o mostra
//  - src/kit, src/brands, src/core: permitido, com aviso para rodar tipos + folha do exemplo
function podeRodar(e: Estado, comando: string): Veredito;
//  - recusa render, narrar, conferir, audio e chamadas à Gemini API pelo bash: há ferramenta para cada um
```

`podeRodar` casa prefixos de comando. É uma rede, não uma prova: quem quiser contornar pelo bash consegue. O que
custa dinheiro não depende dela, porque a chave da Gemini API só existe dentro de `acoes.ts` (ver "Em aberto").

### Custos

```ts
// em config (CONFIG_DA_NARRACAO), não no código: modelo, vozes do dueto por letra, estilo padrão e os preços do Gemini TTS
// (25 tokens de áudio por segundo a US$ 9 por 1M até 31/12/2026 e US$ 18 depois; texto a US$ 0,50 por 1M, 4 caracteres por token)
type PrecoNarracao = {modeloId: string; vozes: Record<string, string>; vozPadrao: string; estiloPadrao: string; precos: PrecosDoGemini};

// Cada fala custa pela duração da janela dela (`fim - ini`, no mínimo 1 s) e pelo texto enviado, vezes as tomadas.
function estimarNarracao(n: Narracao, p: PrecoNarracao, tomadas: number): {servico: 'gemini'; dolares: number; falas: {n: number; tomada: number; voz: string; chave: string; dolares: number}[]};
// A chave é o pedido que importa: o texto já com as marcações traduzidas, a voz, o modelo, o estilo e a tomada.
function chaveGeracao(g: {servico: 'gemini'; texto: string; vozId: string; modeloId: string; estilo: string; tomada: number}): string; // sha256
```

`narracao_gerar` só roda com um portão de custo aprovado, e só para as chaves que estavam na estimativa
aprovada. Chave que já está em `estado.geracoes` não gera de novo: devolve o arquivo. "Nunca repita uma geração"
passa a ser impossível, não só proibido.

### Ferramentas (definição única)

```ts
type DefFerramenta<P extends TSchema, R> = {
	nome: NomeFerramenta; descricao: string; parametros: P;
	fases: Fase[] | 'todas';
	executar(ctx: Ctx, p: Static<P>): Promise<R>;
};
type Ctx = {slug: string; estado: Estado; autor: Autor; sinal: AbortSignal; progresso(texto: string): void};
```

| Ferramenta | Fases | Faz |
|---|---|---|
| `video_estado` | todas | estado, contexto da fase e `pendentesDa(sessão)`: os comentários ainda não lidos |
| `item_publicar(tipoItem, titulo, artefatos)` | todas | anexa `item_publicado`; quem publica passa a receber os comentários do item |
| `meta_definir(condicao)` | todas | anexa `meta_definida`; o Estúdio continua mandando a sessão seguir até a condição valer |
| `elemento_no_ponto(quadro, x, y)` | prova, completo | qual JSX desenhou aquele ponto (seção "Ideias do raea", item 3) |
| `video_criar(slug, marca, titulo, vertical?)` | pedido | roda `novo`, anexa `video_criado` |
| `briefing_atualizar(campos)` | pedido… | anexa `briefing_atualizado` |
| `fase_concluir(fase)` | sem portão | anexa `fase_concluida` |
| `portao_pedir(fase, resumo)` | com portão | calcula o hash do artefato, anexa `portao_pedido`; o turno termina |
| `decisao_registrar(texto, onde?)` | todas | anexa `decisao` |
| `comentario_resolver(seq, como)` | todas | anexa `comentario_resolvido` |
| `tela_capturar(nome, abreviar[], alvos[])` | telas | `Bun.WebView` em escala 2, com o bloqueio de escrita ligado; publica um item `tela`. Se a página pede login e há login do produto cadastrado, entra sozinha (uma vez); ver "Login do produto" |
| `folha(tempos \| marcos)` | prova, completo | `bun run folha`; devolve caminhos das imagens |
| `render(alcance)` | prova, completo | `bun run render`; anexa `render_feito` |
| `conferir()` | prova, completo | `conferir` + `audio` em JSON; anexa `conferencia_feita` |
| `achado_responder(id, resposta)` | prova, completo | anexa `achado_respondido` |
| `narracao_estimar()` | narracao | estimativa; não gasta |
| `narracao_gerar()` | narracao | só com custo aprovado; anexa `geracao_feita` por fala |

As ferramentas são escritas uma vez e chegam ao pi pela extensão (`harness/pi`, com `pi.registerTool`), junto com os
ganchos de dentro do loop. Uma linha de comando (`bun harness <ferramenta> --json`) expõe as mesmas ferramentas para
scripts e testes. Não há MCP: o pi é o único agente.

## Agentes: o pi

O pi é o único harness. Ele chama os modelos direto, pelos provedores que você conectar (`/login` ou chave), e o
modelo de cada sessão é escolha sua; o padrão é Claude Opus 5.5 (`claude-opus-5-5`).

| Uso | Como o pi roda | Por quê |
|---|---|---|
| Chat com você, escrever e corrigir cenas | pelo ACP, com o adaptador `pi-acp`, num processo filho do Estúdio | um travamento do agente não derruba a interface; o Estúdio fala um protocolo padrão |
| Papéis automáticos: revisor de contexto limpo, leitura do material, conferência, capturador | outra sessão do pi, pelo mesmo adaptador, com o papel e o modelo do papel | contexto limpo, modelo barato onde der, roda sem chat aberto |
| Terminal | `pi` com a extensão | o mesmo core, sem o Estúdio |

**Papel é um modelo, não um agente** (ideia do raea). Um papel é um conjunto de instruções, skills, ferramentas
permitidas, fases e modelo sugerido, posto em cima de uma sessão do pi. Nenhum papel vem de fábrica como "diretor"
obrigatório; o chat funciona só com o pi e o modelo escolhido.

**Qual `pi-acp`:** o que rodar em Bun (decisão de 26/11/2026). Há dois jeitos entre os adaptadores da comunidade: um
roda o pi pelo SDK dentro do adaptador, com uma sessão do pi por sessão ACP; o outro abre `pi --mode rpc` e traduz.
O teste começa pelo que usa o SDK, porque carrega a extensão no mesmo processo do agente; se ele não rodar em Bun (a
documentação pede Node 24+), vai o que abre `pi --mode rpc`, que só precisa do `pi` instalado.

### Camadas de proteção

As regras moram no core. Com o pi como único agente, três camadas bastam:

| Camada | Como |
|---|---|
| `ferramenta` | a própria ferramenta do core recusa (`podeUsar`) e diz o que fazer |
| `extensao_pi` | o gancho `tool_call` barra `write`, `edit` e `bash` antes de executar (`podeEditar`, `podeRodar`) |
| `auditoria` | no fim de cada turno, o core compara o que mudou no disco com `podeEditar`; violação vira evento `veto`, o Estúdio avisa e **sempre pergunta** antes de desfazer; nenhum portão é reaberto |

Os adaptadores `pi-acp` não pedem permissão ao cliente antes de executar uma ferramenta, então a barreira de
antes fica no gancho da extensão, e a auditoria pega o que escapar. A chave da Gemini API mora num arquivo fora do
repositório (`~/.config/video-harness/gemini.key`) e só `narracao_gerar` a lê, depois do custo aprovado; as regras
barram o agente de ler, listar ou citar esse caminho, e o pi nasce com um ambiente sem variáveis da Gemini API (`GEMINI_*`, `GOOGLE_API_KEY`).

### Login do produto (27/11/2026)

Até aqui a captura parava quando o produto pedia login e a pessoa entrava pela aba Produto. Agora o harness entra sozinho, sem
que o agente veja a senha, do mesmo jeito que a chave da Gemini API: o segredo mora num arquivo fora do repositório e só o código do
harness o lê.

- **Arquivo:** `~/.config/video-harness/produto.json`, modo 600, na mesma pasta de `gemini.key`:
  `{"produtos": {"agrotrace": {"url": "http://localhost:4200", "login": "/#/login/agro", "email": "...", "senha": "...", "certificadora": "PROGRAMA DEMONSTRAÇÃO", "mailpit": "http://localhost:8025"}}}`.
  O produto é escolhido pela origem da URL pedida (`url` do `tela_capturar`) ou, sem ela, da página aberta. `certificadora` (a padrão,
  quando a captura não pede outra), `login` e `mailpit` são opcionais; `mailpit` é de onde sai o código da verificação por e-mail.
- **Operação `entrar`** do `NavegadorDeCaptura` (`harness/navegador`: protocolo, fonte, servidor e cliente; vale para o navegador do
  Estúdio e para o próprio do terminal). Roda dentro do processo do navegador: lê o arquivo (`credenciais.ts`), abre o login, aceita
  o banner de cookies, preenche e-mail e senha, envia **uma vez** e escolhe a certificadora na lista. Espera até 60 s o produto concluir
  (senha, escolha e código). Devolve só `{entrou, url, motivo?, certificadora?, semCredencial?}`: nenhum segredo, e o `motivo` é uma
  frase fixa ("não há login do produto cadastrado", "o produto pede um código que não vem por e-mail"...).
- **Certificadora por captura (27/11/2026):** `entrar(url, certificadora)` e o campo `certificadora` de `tela_capturar` (nome exato ou
  slug; sem ele, a padrão do `produto.json`). O sistema tem dezenas de certificadoras, o usuário de captura está ligado a quase todas
  e cada tela só existe na que a tem, então o plano de captura diz a de cada tela. `tela_capturar` chama `entrar` em toda captura
  (barato quando a sessão já está certa: lê o `localStorage` do web, chave `IBS_AGROTRACE_certificadora`, só leitura). Três casos:
  sessão na certificadora pedida, nada muda; sessão em outra, **troca de contexto do próprio produto** (clique no nome da certificadora
  na barra, que faz `POST /auth/request-partial-token` e abre a lista); sem sessão, senha e lista. Escolhida a troca de contexto, e não
  sair e entrar de novo, porque não reenvia a senha, é o caminho que o produto desenhou (e que ele mesmo trata, inclusive o código) e
  só toca em `/auth/`. A lista é um `p-select` com filtro e rolagem virtual: o script rola por ela lendo o `aria-label` de cada linha,
  casa o pedido com **um** nome (igual sem acento nem caixa, ou o slug, que é o nome sem acento com o resto virado `-`; nunca parte
  do nome), escreve o nome no filtro e clica. Sem casamento ou com mais de um, `entrar` para e a mensagem lista nomes de
  certificadoras (nunca dado pessoal). Uma troca que falha deixa o produto na lista de escolha (a sessão sem certificadora); a
  próxima captura recomeça dali.
- **Código por e-mail (2FA):** o diálogo do código (envelope e seis campos) é reconhecido na tela. Com `mailpit` cadastrado, o processo do
  navegador tira os ids que já estão na caixa antes de clicar o botão que dispara o envio, espera uma mensagem nova (id fora desse
  conjunto e criada depois do clique, com folga de 5 s) para o e-mail de captura (`GET /api/v1/search?query=to:<email>`, `GET
  /api/v1/message/<id>`), pega os seis dígitos, digita um por campo e valida. Uma tentativa só; não reenvia. **Só localhost e
  127.0.0.1** (`mailpit` com outro endereço é recusado sem consulta). O código nunca vai a resultado, log nem erro (`semSegredos`
  também o tira). O app autenticador (TOTP) e a escolha do método param com o motivo "não vem por e-mail". O envio e a validação do código
  usam `POST /auth/mfa-email-handler` e `POST /auth/mfa-verify`, sob `/auth/`: nenhuma rota nova foi liberada.
- **Aviso do app autenticador:** o cartão "Proteja sua conta com um app autenticador" cobriria a captura. Ao fim de `entrar` (sessão já
  certa, troca ou login), dentro da janela em que `/auth/` está liberado, se o cartão (`section[aria-labelledby=totp-reminder-title]`)
  aparecer (ele nasce ~1,5 s depois de o painel montar; a espera é de até 3,5 s desde que o painel apareceu), `entrar` clica "Lembrar em
  7 dias" (pt, en ou es), que manda `POST /auth/me/mfa/totp/reminder/snooze {duration:'7d'}` (só um adiamento na conta de captura),
  espera o cartão sumir e deixa o POST sair. Se não sumir, tenta o X ("Fechar aviso"); se nada fechar, segue sem erro. Nunca clica
  "Configurar agora".
- **Idioma:** a preferência do web mora só no `localStorage` (`IBS_AGROTRACE_lang`, valores `PT`/`EN`/`ES`; o seletor de idioma não chama a
  API). `entrar` grava `PT` e recarrega a página uma vez, depois de abrir o login e ao fim de uma sessão que já estava certa.
- **Bloqueio de escrita:** `entrar` exige o modo captura ligado e abre uma única exceção, `LiberacaoDeEscrita`: só `POST` para
  `/auth/` e `/api/auth/` no mesmo servidor do produto (a API pode estar em outra porta), enquanto roda, e a restaura no `finally`.
  Os únicos controles tocados são o aceite de cookies, os campos e o botão do login, o nome da certificadora na barra, a lista de
  certificadoras e o diálogo do código.
- **`tela_capturar`:** chama `entrar` uma vez (com a `certificadora` pedida), volta para a `url` pedida e segue. Sem login cadastrado,
  com login recusado ou com o app autenticador, mantém a mensagem de pedir à pessoa (e diz também que ela pode cadastrar
  `produto.json`); só uma sessão aberta à mão, sem `certificadora` pedida e sem login cadastrado, segue como está. Não tenta de
  novo, para não bloquear a conta por senha errada.
- **Por que a senha não chega ao agente:** (1) o arquivo está na pasta que `podeLer` recusa inteira (read, grep, find, ls) e
  `podeRodar` recusa qualquer comando que cite `produto.json` ou `video-harness`; `write` e `edit` só alcançam o repositório; (2) quem
  lê é o processo do navegador (o do Estúdio, ou o `processo-proprio` do terminal), nunca o do pi; (3) o resultado e os erros de
  `entrar` não carregam e-mail nem senha, e `semSegredos` tira os dois de qualquer frase antes de ela sair, inclusive de erro de
  navegação; um JSON quebrado vira "não pôde ser lido", sem o trecho que o `JSON.parse` citaria; (4) a senha vai à página num script
  que só devolve booleanos, e depois do login o campo de senha nem existe mais no DOM; (5) a tela de configurações do Estúdio mostra
  só o caminho e se o arquivo existe, como faz com a chave. É uma rede, não uma prova: quem contornar o `bash` (um glob, por exemplo)
  alcança o arquivo, como já era com a chave.
- **Duas correções que o teste real pediu em `abrir`:** uma mudança só do `#` (as rotas do web) travava o `navigate` do
  `Bun.WebView`, que espera um carregamento que não vem e prende a fila; agora troca o `location.href` na página. E o estado logo
  depois de navegar ainda era o da rota pedida, porque o Angular só redireciona para o login depois de subir; `abrir` espera a URL e o
  "pede login" ficarem iguais por um instante (até 4 s) antes de responder.

## Contrato Estúdio ↔ core

O Estúdio, o core e o navegador de captura rodam no mesmo processo Bun. O contrato são os mesmos tipos de antes,
trocados por chamada de função e `EventTarget`; um WebSocket só entra se um dia houver uma interface remota.
Arquivos (MP4, folhas, telas) são lidos direto do disco, restritos a `out/` e `public/`.

### Estúdio → core

```ts
type Acao = {id: string} & (
	| {tipo: 'listar'}
	| {tipo: 'assinar'; slug: string; desde?: number}             // snapshot, depois eventos após `desde`
	| {tipo: 'video_novo'; pedido: string; titulo: string; modelo?: Modelo; marca?: string; slug?: string; estilo?: 'papel' | 'luz'; vertical?: boolean; narracao?: boolean} // o pedido vira o primeiro prompt; sem modelo, o padrão; as escolhas viram flags do `bun run novo`
	| {tipo: 'sessao_nova'; slug: string; modelo?: Modelo; papel?: Papel}
	| {tipo: 'trocar_modelo'; sessao: string; modelo: Modelo}
	| {tipo: 'mensagem'; sessao: string; texto: string; quando: 'agora' | 'depois'}
	| {tipo: 'comentar'; slug: string; item: string; alvo?: Alvo; texto: string; respondeA?: number} // vai para a sessão que publicou o item; o slug vem da tela, a ponte não adivinha o vídeo
	| {tipo: 'aprovar'; slug: string; pedido: number}
	| {tipo: 'pedir_mudanca'; slug: string; pedido: number; texto: string}
	| {tipo: 'meta'; sessao: string; condicao: CondicaoMeta}
	| {tipo: 'meta_cancelar'; sessao: string}                     // grava meta_encerrada ('cancelada'); sem meta, não faz nada
	| {tipo: 'parar'; sessao: string}                             // também encerra a meta
	| {tipo: 'desfazer_veto'; slug: string; veto: number}         // restaura os arquivos que a auditoria apontou
	| {tipo: 'config_ler'} | {tipo: 'config_gravar'; config: Partial<ConfiguracoesDoEstudio>}  // ~/.config/video-harness/estudio.json, sem chaves
	| {tipo: 'pasta_validar'; pasta: string}                      // é um template? não grava nada
);
// Acrescentados em 26/11/2026, retrocompatíveis: `video_novo.marca` (o `--marca` do `bun run novo`) e `mensagem.eco`
// (`false` não ecoa a mensagem, como o "Siga de onde parou"); `meta_cancelar` e `pasta_validar`. Acrescentados em 04/12/2026:
// `video_novo.slug` (um slug escolhido que já existe é recusado, não renomeado), `estilo` (`--estilo`), `vertical` (`--vertical`, 1080×1920)
// e `narracao: false` (`--sem-narracao`: o briefing nasce sem voz e os padrões aplicados dizem "narração: não"). O diálogo de novo vídeo
// as manda tipadas; o texto do pedido só as repete para o pi.
// O "antes" de um veto da auditoria (o que `desfazer_veto` precisa) vai para `<configuração>/desfazer/<raiz>/<slug>.json`, fora do
// repositório, e sobrevive a um reinício do Estúdio. Cada entrada guarda como voltar o arquivo e o hash que o turno o deixou: se o
// arquivo mudou de novo depois do turno, desfazer recusa (voltar ao "antes" apagaria o que veio depois). Guarda os 50 vetos mais recentes
// de cada vídeo; um veto de antes disto, ou sem entrada, recusa com o `git diff`/`git checkout` à mão.
// `ConfiguracoesDoEstudio` (sem orçamento): modelo, raciocinio, modeloDoRevisor, pastaDoTemplate?, movimento, mostrarBroto,
// larguraDoPainel?, primeiroUso. `config_gravar` com `pastaDoTemplate` valida a pasta (remotion.config.ts, src/videos/, o
// script `novo` do package.json e harness/pi/index.ts); se não for um template, nada é gravado e a resposta traz o erro.
```

### Core → Estúdio

```ts
type Mensagem =
	| {tipo: 'resposta'; id: string; ok: true}
	| {tipo: 'resposta'; id: string; ok: false; erro: string}
	| {tipo: 'lista'; videos: ({slug: string; titulo: string; legado: false; fase: Fase; esperando: boolean; gasto: number}
	                         | {slug: string; titulo: string; legado: true})[]}   // legado: só leitura, sem estado
	| {tipo: 'snapshot'; slug: string; estado: Estado}
	| {tipo: 'evento'; slug: string; evento: Evento}              // persistido; o Estúdio aplica com o mesmo reduzir()
	| {tipo: 'agente'; sessao: string; ev: EventoAgente}          // efêmero
	| {tipo: 'config'; config; provedores; chaves; piEncontrado; arquivo;
	           arquivoExiste; raiz; navegador; sobre};            // só nomes e caminhos: nunca token nem chave
// `snapshot` ganhou `historico?: Evento[]` (a hora e o autor dos itens, as paradas e os achados).
// `config` ganhou, em 26/11/2026: `arquivoExiste` (sem `estudio.json` é o primeiro uso), `raiz` (a pasta do template que a ponte usa
// agora; quando muda, tudo o que a tela sabia dos vídeos é do passado), `navegador` (o Chrome da captura e o perfil do produto:
// caminhos) e `sobre` (nome e versão do que o Estúdio usa).

/** O `session/update` do ACP, vindo do pi-acp, normalizado. */
type EventoAgente =
	| {tipo: 'usuario'; texto: string; quando: 'agora' | 'depois'}   // o eco da mensagem do usuário
	| {tipo: 'turno_inicio'; modelo: Modelo; papel?: Papel}
	| {tipo: 'texto'; delta: string}
	| {tipo: 'plano'; passos: {texto: string; feito: boolean}[]}
	| {tipo: 'ferramenta_inicio'; chamada: string; nome: string; args: unknown}
	| {tipo: 'ferramenta_progresso'; chamada: string; texto: string}
	| {tipo: 'ferramenta_fim'; chamada: string; ok: boolean; resumo: string; vetada?: {camada: CamadaVeto; motivo: string}}
	| {tipo: 'turno_fim'}
	| {tipo: 'erro'; texto: string};
```

### Fluxos

- **O que a aprovação viu:** ao aprovar, o core guarda o texto aprovado em `src/videos/<slug>/.aprovados/<hash>` (só texto
  de até 2 MB; MP4 e imagem ficam só com o hash). É do core como o `historico.jsonl`: `podeEditar`, `podeRodar` e a
  auditoria o protegem. "Ver diferença" mostra esse antes contra o arquivo de agora.
- **Achado do revisor:** o `comentario` traz `revisao: {gravidade, quadro?, em?, marco?}` em campos; o prefixo
  `[revisão · alta · ...]` só é montado (`textoDoComentario`) para o que o pi lê.

- **Aprovar:** `aprovar` anexa `portao_aprovado` direto no core, sem o agente. O Estúdio manda à sessão que pediu o
  portão: "Portão <fase> aprovado, siga." O agente segue sozinho até o próximo portão (decisão de 26/11/2026).
- **Aprovação vencida:** `verificar` acha um artefato aprovado que mudou; o Estúdio mostra um aviso com o antes e o
  depois e um botão "Pedir nova aprovação". O agente não é parado.
- **Pedir mudança:** igual, com `mudanca_pedida`; o texto vai como próxima mensagem da sessão.
- **Comentar:** o core resolve o marco e, se der, o elemento (`elemento_no_ponto`), anexa `comentario` e entrega à
  sessão que publicou o item. Sessão viva recebe na hora; sessão encerrada, ou de fora do Estúdio, recebe na próxima
  `video_estado` (`pendentesDa`). Quando ela lê, o core anexa `comentario_entregue`. A sessão responde com
  `comentario_resolver`, de preferência publicando um item novo com o "depois". Responder a um ponto do player anexa um
  `comentario` com `respondeA` (o seq do comentário aberto, no mesmo item): ele entra na conversa daquele ponto, não vira um
  ponto novo, e o pi o lê como `[resposta ao #N]`. Só o render que é um item do feed (`prova-N`, `render-N`) guarda
  comentários; o player de um render que só o portão aponta (sem `render` rodado) abre para ver, sem o botão Comentar.
- **Meta:** `meta` grava a condição. Ao fim de cada turno, o Estúdio confere a condição; se ainda não vale e não
  há portão pendente, manda "segue". Uma meta nunca atravessa um portão. A meta que o próprio agente define
  (`meta_definir`) vale do mesmo jeito: o histórico é quem diz. Ela acaba com `meta_encerrada` (`cancelada` por você ou por
  `parar`, `cumprida` quando a condição vale, `desistiu` quando o agente dá voltas sem registrar nada ou a sessão cai), e
  `estado.metas` só guarda as que estão valendo. O Estúdio mostra a meta da sessão ativa num chip acima do composer
  ("Meta: até o próximo portão") com "Cancelar meta".
  Você a define pelo botão "Meta" do composer (menu com as condições do core; a que já vale ou não cabe agora fica
  desabilitada com o motivo) ou por `/meta` (até o próximo portão). Os dois mandam a ação `meta`, nunca texto ao pi.
- **Pasta do template:** `config_gravar` com `pastaDoTemplate` valida a pasta; se for outra, a ponte fecha as sessões
  vivas (e os papéis em andamento), os vigias e o Chrome dos quadros, reabre o adaptador do pi na raiz nova e manda
  `config` (com a `raiz` nova) e `lista`. A tela esquece o que sabia da raiz antiga. Avisar antes, quando o pi está
  trabalhando, é da tela. Na partida, a pasta gravada vale se ainda for um template.
- **Modelo e raciocínio:** a sessão nova lê `estudio.json` na hora de abrir: o modelo (`provedor/id`, ou o id da
  Anthropic; `padrao-do-pi` deixa o do pi) e o raciocínio, que o pi-acp recebe como a opção de configuração
  `thought_level` (`baixo`, `medio` e `alto` são `low`, `medium` e `high`) depois do modelo, porque os níveis que existem
  dependem dele. Um modelo sem aquele nível fica como está. Quem já está aberta não muda.
- **Reconectar:** `assinar` com o último `seq` visto. O estado é sempre `reduzir(histórico)`; só a conversa em curso
  é efêmera.
- **Uma sessão por vez em cada vídeo** escreve cenas. Papéis automáticos (revisor, conferência) leem em paralelo,
  mas só publicam itens e achados; não editam arquivos.

## Ideias do raea

O raea ([raea.io](https://raea.io), lido em 26/11/2026, versão 0.1.6) não serve de base: o app não está no
repositório público, o motor não roda o nosso kit do Remotion e ele não captura telas reais. Estas ideias dele
entram no desenho:

1. **Chat em cima de um modelo, papel opcional.** Seção "Agentes".
2. **Feed de itens, e quem publica recebe os comentários.** Todo artefato (tratamento, folha, tela, prova, render,
   conferência) é um item publicado por uma sessão. Os comentários voltam para ela, mesmo que tenha começado fora do
   Estúdio. No raea, os comentários de uma sessão externa ficaram parados num JSON; aqui, `pendentesDa` faz qualquer
   sessão recebê-los na próxima `video_estado`.
3. **Comentário preso no ponto, com a chave do JSX.** O raea grava qual JSX desenhou cada pixel. Com o Remotion,
   temos o DOM, o que torna isso mais simples:
   - um plugin de Babel, via `overrideWebpackConfig` do Remotion e só em desenvolvimento, põe
     `data-src="arquivo:linha:coluna"` e o nome do componente em cada elemento JSX;
   - `elemento_no_ponto(quadro, x, y)` abre a composição naquele quadro no `Bun.WebView` e chama
     `document.elementFromPoint(x, y)`, subindo até o primeiro `data-src`;
   - conteúdo de canvas (Skia, three, Lottie) aponta para o componente que segura o canvas, o que já basta para
     o agente achar onde mexer.
   O comentário chega como "Video.tsx:142, `<CardValidacao>`, quadro 126", não só "quadro 126".
4. **Meta** (o `/goal` do raea): o agente segue até uma condição valer (próximo portão, conferência limpa,
   comentários de um item resolvidos), sem você mandar "continua" a cada turno.
5. **Conferência ampliada** (o `raea check`): no mesmo DOM da ideia 3, nos quadros de cada marco, medir texto
   cortado (`scrollWidth > clientWidth`), contraste baixo (cor do texto contra o fundo calculado) e elementos fora da
   área segura. Os achados entram no `conferir` ao lado dos que ele já mede no MP4.
6. **O loop do agente escrito, não lembrado:** escrever → `tipos` → folha dos marcos → olhar → corrigir → render →
   conferir. Vai no `contextoDaFase` das fases prova e completo, e a meta `conferencia_limpa` o repete sozinha.

Não entram: o motor próprio, a timeline no estilo CapCut (nossa timeline é código e `timeline.json`; um editor de
marcos vem depois) e o índice de fotos.

## Mudanças nos scripts de hoje

- `conferir.mjs` e `audio.py` ganham `--json` (a saída de texto continua para o terminal).
- `conferir.mjs` ganha as checagens de DOM da ideia 5.
- `novo-video.mjs` cria `historico.jsonl` com `video_criado`; o `ANDAMENTO.md` do molde passa a ser gerado.
- `render.sh`: nada; o core lê `out/<slug>.mp4` depois que o script termina.

## Em aberto

Nenhuma decisão pendente com você. Pendências técnicas, que o teste resolve:

- `Bun.WebView`: transmissão fluida, acentos, `shmem`, `Fetch`, reaproveitar o `chrome-headless-shell` do Remotion.
- Abrir uma composição num quadro dentro do `Bun.WebView` para `elemento_no_ponto`.
- Qual `pi-acp` roda em Bun com a extensão, e se ele retoma uma sessão (`session/load`), com o histórico e
  `pendentesDa` como plano B.

## Ordem de construção

1. Core puro (`esquemas`, `fases`, `historico`, `estado`, `regras`, `custos`, `marcos`) com testes Vitest, sem LLM.
2. `ferramentas` + `acoes` + a extensão do pi, com os `--json` dos scripts. Primeiro uso real: o pi no terminal,
   com Claude Opus 5.5, num vídeo de teste. Já protege portões e gastos sem nenhuma interface.
3. O primeiro papel automático (o revisor de contexto limpo) como segunda sessão do pi.
4. Teste do GPUIX, do `Bun.WebView` e do `pi-acp`: transmissão do painel, player com `ffmpeg`, rolagem do chat,
   adaptador rodando em Bun com a extensão.
5. Estúdio: cliente ACP do pi, feed de itens, chat, player com comentário preso no ponto, aprovação, auditoria.
6. `elemento_no_ponto`, conferência ampliada, metas. Painel de custos: não por enquanto (decisão de 26/11/2026); o total de
   dólares gastos na voz aparece só como informação, no cabeçalho do vídeo e no rodapé da lateral.
