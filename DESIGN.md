# DESIGN.md · Estúdio (harness de vídeos)

> Se este arquivo e o código discordarem, o código vale até o dono decidir. Anote o conflito em "Perguntas em aberto".

## Produto
O Estúdio é o app de desktop do harness de vídeos (`docs/harness/desenho.md`): o agente pi trabalha nas fases de um vídeo
(pedido, material, tratamento, telas, prova, narração, vídeo completo) e só o humano aprova cada parada. Roda no
computador de quem desenvolve, numa janela grande, feito em GPUIX (React desenhado na GPU, sem DOM).
**Tela mais usada: conversar com o pi e acompanhar o que ele está fazendo.** O chat fica no centro, com as chamadas de
ferramenta, o progresso e as paradas à vista; o vídeo, os itens publicados e a fase ficam ao lado.

## Público e voz
Só o dono e devs: gente técnica. Pode mostrar nomes de ferramentas, eventos, caminhos de arquivo, modelo e custo em
detalhe, sem esconder nada. Voz direta e curta, em português do Brasil. Datas 26/11, horas 14h30, tempos de vídeo em
segundos com vírgula (4,2 s) e quadros como número (quadro 126); créditos como número inteiro.

## Sensação
Palavras: **premium e calmo**, **ferramenta de cinema** (escuro, focado na imagem, com timecode, quadros e linha do
tempo onde fizer sentido).
Nunca parecer: dashboard SaaS genérico (cards iguais em grade, KPIs, sombra em tudo); chat genérico de IA (balões,
gradiente roxo, "como posso ajudar?"); neon ou gamer (brilho, gradiente saturado, borda luminosa, vidro); sistema
corporativo (a cara do Agrotrace web: barra verde, menus PrimeNG, formulários em tabela).

## Marca
Base: o design system da Agrotrace, no Pencil em
`/var/home/nitoba/Documents/repos/ibs/repos/agrotrace-v3-2/design-system.pen` (não há design system em código neste
repositório). Dele vêm:
- Neutros slate e zinc, e os tokens semânticos com valores claros e escuros (`bg-*`, `text-*`, `border-*`, `success-*`,
  `warning-*`, `danger-*`, `info-*`).
- Verde da marca (`primary-50` a `primary-950`, `brand`, `brand-text`, `brand-subtle`, `brand-border`) **só como acento**:
  a ação principal, a fase atual e o que foi aprovado. O resto é neutro.
- Tipografia: Saira (títulos e números) e Rubik (texto de interface). Monoespaçada para timecode, caminhos e ids (a fonte
  não está definida: ver Perguntas em aberto).
- Raio de 4 a 8 px (`radius-sm` a `radius-lg`), espaçamento `space-*`.
- Logo: wordmark da Agrotrace, discreto (o mesmo de `docs/harness/agrotrace-wordmark.png`).
Ícones: Lucide (traço fino), não os PrimeIcons do design system.

**Mascote: Broto** (opção A da exploração, discreta). Uma semente redonda branco-gelo com uma folha verde-lima, o rosto
do pi. Regras:
- Só mostra estados reais do pi, nunca decora: ocioso, pensando, trabalhando, espera você, comemorando, falhou,
  dormindo (sem sessão). Uma pose por estado.
- Não fala por conta própria; quem fala é o pi, no chat.
- Aparece em quatro lugares: o avatar das mensagens do pi, o status do pi no cabeçalho do vídeo, o cartão de parada
  (mão levantada) e os estados vazios (tamanho grande). A lateral continua com os pontos de estado: em 18 px a pose
  não se lê.
- É opcional (Configurações → Aparência → Mostrar o Broto, ao vivo); desligado, volta o π no círculo verde.
- Arte em PNG por pose (o GPUIX não anima vetor nem Lottie), em `docs/harness/amostras/mascote/`.

## Referências
São bibliotecas de React para web: o código delas não roda no GPUIX. Entram como referência de anatomia, estados e
comportamento, e as peças são reimplementadas.
- **shadcn/ui**. Pegar: a anatomia dos componentes (botão, input, select, dialog, tabs, tooltip, dropdown, com tamanhos,
  estados e variantes); a sobriedade (neutros, borda de 1 px, raio pequeno, nada decorativo); os tokens semânticos
  (background, foreground, muted, accent, destructive) mapeados aos tokens Agrotrace; a sidebar recolhível e a paleta de
  comandos (Ctrl+K). Evitar: a cara de template shadcn, o cinza-zinc padrão que todo app shadcn tem.
- **assistant-ui**. Pegar: thread e composer (streaming, editar, reenviar, anexos); chamada de ferramenta recolhível, linha do
  tempo de ferramentas e cartão de aprovação; bloco de raciocínio e indicador de "pensando" discretos; comandos com `/` e
  menções (`/aprovar`, `@tratamento.md`). Evitar: mensagens em balões (preferir texto corrido com o autor marcado) e o
  texto que chega em azul e assenta em preto.
- **uiarc**. Pegar: plano e timeline do agente; janela de contexto e estatísticas (tokens, custo por resposta); player de
  mídia e thread de comentários para a revisão; microanimações curtas (press, entrada de itens, streaming).

## Restrições
- Desktop, uma janela grande. Tamanho mínimo de 1280×800 (assumido).
- **Escuro primeiro.** O claro vem depois, pelos mesmos tokens.
- Contraste WCAG AA para texto. Foco visível em tudo que é clicável, e tudo operável pelo teclado.
- Movimento curto e com propósito, e redução de movimento respeitada.
- **Limites do GPUIX 0.11**, medidos em `harness/experimentos/gpuix/README.md` (26/11/2026). O design não usa o que não
  existe:
  - áreas de rolagem só lado a lado, nunca uma dentro da outra; conteúdo longo dentro de um cartão vira "ver mais";
    listas longas são virtualizadas;
  - sem vidro nem desfoque; profundidade só por superfície sólida (ou com alfa fixo), borda de 1 px, sombra e
    degradê de no máximo 2 paradas, linear;
  - sem rotação, escala ou translação; movimento só em tamanho, posição, opacidade e raio, sem spring e sem transição
    no hover (o hover muda na hora);
  - texto: um TTF estático por peso, sem itálico, sem espaçamento entre letras e sem caixa alta por estilo (quem
    quiser caixa alta escreve em caixa alta);
  - uma cor de borda por elemento; ícones monocromáticos pela cor;
  - sem camadas por z-index: sobreposição só por menu, tooltip, select e diálogo;
  - o clipe não acompanha o raio do pai: imagem com canto arredondado leva o raio na própria imagem;
  - uma janela só: inspetor e player destacado viram painel ou diálogo.
- Os quadros do vídeo e do painel do produto chegam como imagem (`<img>`), não como vídeo nativo. O painel do produto
  aceita só clique e texto.

## Registro de decisões
- 26/11/2026 · Tela principal é o chat com o pi, com o acompanhamento ao lado · é onde o dono passa o tempo.
- 26/11/2026 · Público técnico, sem esconder detalhes · só o dono e devs usam.
- 26/11/2026 · Verde só como acento · premium e calmo; a marca é base, não protagonista.
- 26/11/2026 · Escuro primeiro · ferramenta de cinema; o vídeo ganha destaque.
- 26/11/2026 · Ícones Lucide · traço fino combina com premium e calmo.
- 26/11/2026 · Referências web usadas como anatomia, não como código · o GPUIX não roda DOM.
- 26/11/2026 · DESIGN.md aprovado pelo dono · base para as fundações e as telas.
- 26/11/2026 · Fundações aprovadas (`docs/harness/estudio.pen`): neutros verde-noite no lugar do zinc, verde Agrotrace só
  como acento, Saira/Rubik/JetBrains Mono, regras de interação em quatro famílias · o zinc é a cara de template shadcn
  que o brief proíbe.
- 26/11/2026 · Painel do vídeo com o player fixo em cima, o feed embaixo e o Produto como aba · o feed fica à vista
  enquanto você assiste.
- 26/11/2026 · Cabeçalho do vídeo sem o botão "Painel do produto" · repetia a aba Produto do painel.
- 26/11/2026 · Problema do app inteiro vai numa faixa no topo; problema de um item fica no próprio item · regra do
  craft-states, aplicada em 1.6.
- 26/11/2026 · Painel do produto abre largo (560 px) na aba Produto e mostra as capturas como 4 miniaturas e "Ver
  todas" · uma faixa rolando para o lado seria uma rolagem dentro de outra.
- 26/11/2026 · O conteúdo do produto nos desenhos vem de capturas reais (`docs/harness/amostras/`); onde não há
  captura do estado (a página de login), fica um espaço neutro com legenda · regra do projeto: telas do produto não se
  redesenham.
- 26/11/2026 · A paleta Ctrl K traz só comandos do humano; ações do agente (render, conferir) se pedem ao pi · o
  agente é quem roda ferramentas.
- 26/11/2026 · No diálogo de novo vídeo só o título é obrigatório; o resto nasce com os padrões do template ·
  combina com `bun run novo`.
- 26/11/2026 · Mascote Broto, na opção A (discreta): rosto e status do pi, sem fala própria · o dono quis a
  aproximação dos apps de agente (Dots, Codex Pets, Claude Duet) sem perder o "premium e calmo"; a opção B (que fala
  primeiro) e a C (elenco por papel) ficaram de fora.
- 26/11/2026 · Detalhe de item do feed substitui só a lista do feed e mantém o player em cima (painel de 420 px) ·
  clicar num achado leva o vídeo ao quadro sem trocar de tela; texto e diff abrem grandes num diálogo.
- 26/11/2026 · Configurações salvam sozinhas, com "Salvo" por 2 s; chaves só aparecem como onde estão guardadas ·
  menos um botão e nenhum segredo na tela.
- 26/11/2026 · Estilo de texto `rotulo` (Rubik 13/16 · 500) entra nas fundações e nos tokens · é o texto de botões,
  chips, abas e segmentados, que o código já usava fora da escala.
- 26/11/2026 · Primeiro uso reaproveita o login do pi (auth.json) quando ele existe · quem já usa o pi no terminal não
  refaz o login.
- 26/11/2026 · Painel do vídeo se arrasta pela borda esquerda (360 px a min(720, janela - lateral - 560)); a largura da aba
  Vídeo fica em `estudio.json` · mínimo de 1280×800 sem espremer o chat.
- 26/11/2026 · Atalhos só com Ctrl (o GPUIX não entrega Shift): K paleta, N novo, B lateral, \\ painel, Enter aprovar, R revisar,
  M modelo, vírgula configurações, 1 e 2 abas, ponto parar; Esc fecha o detalhe do item.

- 26/11/2026 · Sem orçamento · nenhum limite de créditos por vídeo, nas telas, nas configurações nem no primeiro uso. A parada de custo da
  narração fica (você aprova os créditos de cada geração: é um portão do core, não um orçamento). O total de créditos gastos aparece
  só como informação, sem limite: no cabeçalho do vídeo ("1.240 créditos gastos", só quando há gasto) e no rodapé da lateral. No core,
  `briefing.orcamento` segue aceito só para históricos antigos.
- 26/11/2026 · Sem painel de custos por enquanto · o número do cabeçalho e o cartão de parada bastam; um painel volta quando o dono pedir.
- 26/11/2026 · As Configurações só mostram o que vale · cada controle age de verdade, ao vivo, ou sai da tela. Valem: modelo padrão e
  raciocínio (as sessões novas nascem com eles), modelo do revisor, pasta do template (troca a raiz da ponte e fecha as sessões vivas,
  avisando antes se o pi está trabalhando), Broto (desligado, volta o π no círculo verde) e movimento (do sistema, reduzido ou normal).
  Saíram: orçamento por vídeo, "bloquear escritas" (o bloqueio da captura é sempre ligado e não se desliga), o papel "capturador"
  (não existe), "Verificar" o Chrome e "Limpar login" (não faziam nada: viraram os caminhos do Chrome e do perfil, só leitura), o
  tema (só há o escuro) e as versões do "Sobre" escritas à mão (agora lidas dos pacotes e do `pi --version`).
- 26/11/2026 · O primeiro uso grava as mesmas preferências das Configurações e só abre quando não há `estudio.json` · a pasta do
  template é validada pela ponte (remotion.config.ts, src/videos/, o script `novo` e a extensão do pi), não pela tela.
- 26/11/2026 · A meta da sessão aparece num chip acima do composer ("Meta: até o próximo portão") com "Cancelar meta" · discreto, e fica
  onde o dono já olha para falar com o pi; `parar` também a cancela.

## Perguntas em aberto
- Fonte monoespaçada para timecode e caminhos (JetBrains Mono? Geist Mono?) (assumido: JetBrains Mono).
- Tamanho mínimo da janela (assumido: 1280×800).
