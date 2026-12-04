---
name: novo-video
description: Conduz a criação de um vídeo novo de feature neste template, do pedido ao MP4 conferido, e retoma um vídeo em andamento. Use sempre que pedirem um vídeo, demo, vídeo de lançamento ou apresentação de uma funcionalidade ("cria um vídeo da feature X", "quero um vídeo sobre...", "monta um vídeo do card...", "aqui está um vídeo novo"), mesmo sem citar o template, e quando pedirem para continuar um vídeo ("continua o vídeo X", "onde paramos?").
---

# Novo vídeo

Leia `docs/guia-de-producao.md` inteiro antes de começar; esta skill é o roteiro de execução, o guia é o
porquê. A referência de linguagem é a prova `src/videos/prova-direcao/` (com `tratamento.md`); o
`exemplo-validacao` continua como molde técnico de narração e capturas.

Aja como roteirista, diretor e editor: história e direção vêm antes de qualquer efeito, e a identidade
visual sai da marca e do nicho do vídeo, nunca da estética de outra marca.

## Mapa

O pedido pode ser uma frase ("quero um vídeo sobre X, do card Y"). Daí em diante o caminho é sempre este. Cada
**PARADA** termina o turno com uma pergunta; nunca decida por quem pediu.

| Fase | O que o agente faz | Termina em |
|---|---|---|
| 0. Pedido | Lê o guia; extrai do pedido o que já veio; pergunta só o que falta (briefing abaixo). | **PARADA** se faltar algo da lista obrigatória |
| 1. Pasta | `bun run novo <slug> ...`; preenche `ANDAMENTO.md`. | segue |
| 2. Material real | Commits e docs da feature, dados reais (só leitura), o conflito. | segue |
| 3. Tratamento | `tratamento.md` com três estruturas, a escolhida e o storyboard por plano (Pencil quando ajudar). | **PARADA 1:** aprovação do tratamento |
| 4. Telas | Skill `capturar-telas`. Pede antes para a pessoa subir os servidores do produto. | **PARADA** até os servidores estarem no ar |
| 5. Prova | 15 a 20 s do momento central, renderizada e conferida. | **PARADA 2:** aprovação da prova |
| 6. Narração | Roteiro falado; estima o custo da voz (`bun run voz <slug> --so-custo`). | **PARADA 3:** ok do custo antes de gerar |
| 7. Vídeo completo | Constrói, folha por marcos, render, `conferir`, `audio`, revisão de contexto limpo. | **PARADA 4:** entrega com o relatório |

**Diário.** `src/videos/<slug>/ANDAMENTO.md` diz em que fase o vídeo está, o que foi aprovado, decidido e o que
falta. Atualize ao fim de cada fase e a cada aprovação. **Para retomar** ("continua o vídeo X"), leia o
`ANDAMENTO.md` e o `tratamento.md` desse vídeo e siga da fase registrada, sem refazer o que já foi aprovado.

Não pule fases: sem tratamento aprovado não há capturas, sem prova aprovada não há vídeo completo. Gastos
(voz no Gemini TTS, créditos de IA) sempre com estimativa e ok antes; nunca repita uma geração para "tentar de novo".

## 0. Pedido e briefing

Tire do pedido o que já veio e pergunte, numa mensagem só, o que faltar desta lista:

- **Obrigatório:** a feature (card, branch ou descrição) e o repositório do produto; a marca (`src/brands/`:
  agrotrace, pectrace ou nova); narração sim ou não.
- **Com padrão, se não disserem:** estilo (`papel`; `luz` para assunto sem tela de produto ou história de tempo e
  estado, guia, "Estilos"), público (cliente final), duração (cerca de 60 s; prova de 15 a 20 s), formato
  (horizontal 1920×1080, com recortes vertical e quadrado depois), onde estão os dados (banco local de leitura).
- **Quando houver:** siglas da feature e como se falam (a voz soletra maiúsculas: RAT → "ráti"); o que a pessoa
  quer que apareça de qualquer jeito.

Diga quais padrões você aplicou.

## 1. Criar a pasta

```bash
bun install
bun run novo <slug> --marca <agrotrace|pectrace|checkwork> --titulo "Título" [--estilo papel|luz] [--vertical] [--sem-narracao]
```

Isso copia o molde do estilo (`src/videos/_modelo/` ou `_modelo-luz/`) para `src/videos/<slug>/`, registra a composição e gera a trilha inicial. O
modelo traz só a direção visual ligada (papel da marca, tema de movimento, legendas) e uma cena-exemplo: **não há
estrutura pronta**. As cenas saem do tratamento aprovado, montadas com o kit e as receitas do catálogo do guia.
Preencha o briefing no `ANDAMENTO.md`.

## 2. Material real

1. Leia a documentação e os **commits recentes** da branch da feature (`git log`, READMEs): mudanças de
   última hora costumam ser o que a pessoa quer ver.
2. Ache o conflito nos dados reais (consultas só de leitura). Números do vídeo vêm do banco, com data.

## 3. Tratamento e storyboard (PARADA 1)

1. Preencha `tratamento.md`: para quem, o problema, a ideia em uma frase, **a estrutura desenhada para esta
   história** (três candidatas e a escolhida, abertura, receitas e o porquê; diferente do vídeo anterior em pelo
   menos 4 de 6 itens), o que o vídeo não é, a direção de arte derivada da marca com o significado de cada cor, e
   o princípio tirado de cada referência.
2. **Storyboard por plano**, na tabela do `tratamento.md` (guia, "Tratamento e prova"): plano, o que mostra, texto
   na tela (até 6 palavras por linha), entrada, hold pela regra de leitura, duração, saída e por quê. Soma a ±10%
   da duração combinada.
3. Quando a escolha for visual, desenhe no Pencil: um quadro por plano com a captura real de fundo, peças do design
   system só nas anotações, e as três estruturas lado a lado (guia, seção 12, "Storyboard no Pencil"). Rode
   `craft-critique` nos quadros antes de mostrar.
4. Mostre a ideia, a estrutura escolhida e o storyboard e peça aprovação.

## 4. Telas reais

Peça para a pessoa subir os servidores do produto que a cena precisa (ela alterna web e CMS; não suba os três) e
espere. Depois siga a skill `capturar-telas`: capturas em `public/<slug>/telas/`, pontos de clique medidos e
guardados em `story.ts`, dados pessoais abreviados antes de cada captura.

## 5. Prova (PARADA 2)

Construa 15 a 20 s do momento central com as telas reais, trilha e foley (regras de construção na fase 7),
renderize e confira com `bun run folha <slug> --marcos`. Mostre e peça aprovação antes do vídeo completo.

## 6. Narração antes dos marcos (PARADA 3)

Detalhe `roteiro.md` com as falas. Se houver narração, estime os caracteres e o custo, peça o ok e siga a skill
`narracao`: grave, rode `PLAN_ONLY=1 bun run narrar <slug>` e ajuste `timeline.json` (beat e marcos) até nenhuma
fala passar muito da janela. Só então construa as cenas.

## 7. Vídeo completo (PARADA 4)

### Construir

- Cenas em `Video.tsx` como funções do quadro, usando o kit (`src/kit/`). Marcos sempre por nome (`M.x`),
  nunca quadros soltos.
- Captura real com câmera contínua: `Plano`, `planoToScreen` e `viewMatching` (`src/kit/plano.tsx`).
  Fundo da marca: `Paper` com `cores.papel`. Partículas só com origem e destino que signifiquem algo:
  `GrainCanvas` e `sampleShapePoints` (`src/kit/grains.tsx`).
- Movimento (obrigatório; tela parada com zoom e contorno lê como amador): `src/kit/motion.tsx`. Cada captura
  entra num `Stage` com `orbit` e vira camadas (`Layers`); os trechos citados ganham `Spot` com o `z` da camada e,
  quando são o assunto, uma `Peca`. Transições direcionais entre cenas (`enter`/`exit`). Paleta do vídeo no
  `MotionProvider`. Legendas com `Legendas`.
- Chaves de câmera, cursor e rolagem em **tempo crescente** (confira depois de mexer em marcos).
- Animações de apoio: skill `animacao-lottie`.
- Trilha: edite `trilha.mjs` (tema, curva de energia, um silêncio, cliques nos marcos).

### Conferir e entregar

1. `bun run tipos`.
2. Três quadros por plano (`REBUNDLE=1 bun run folha <slug> --marcos`), olhando de perto: texto sobre texto, foco
   desalinhado, corte nas bordas, texto ilegível, fonte substituta, salto entre o fim de um plano e o começo do
   seguinte, nome completo ou dado pessoal visível. Autocrítica com `craft-critique` sobre a folha antes de
   mostrar; no máximo duas rodadas por plano.
   Revise como editor, com quadros a cada 0,5 s do MP4. Pergunte: o ritmo de leitura está certo? Todo
   quadro tem um centro claro? A câmera está viva? Há dois movimentos competindo? O fecho segura demais?
3. `bun run render <slug>` (em segundo plano; leva minutos) e, se narrado, `bun run narrar <slug>`. Veja o
   primeiro render sem som: a história precisa se entender só com imagem e legenda.
4. `bun run conferir <slug>` e `bun run audio <slug>` (guia, seção 10): trechos parados, quadros vazios, saltos,
   pops, legendas curtas ou longas demais, silêncios, LUFS (alvo −14), pico real e som atrasado. Responda a cada
   linha do relatório: "planejado, porque..." ou corrija. Use os tempos do relatório em `bun run folha` para olhar
   cada achado.
5. Revisão final por um subagente de contexto limpo (guia, seção 10): MP4, quadros a cada 0,5 s, tratamento,
   roteiro, relatório do `conferir` e as regras, sem o histórico. Corrija o que ele marcar com ✗. No harness, é `revisao_pedir`.
6. Folha de contato do MP4 final, entrega dos arquivos e um resumo do que é real e do que é ilustrativo.
7. Registre no `ANDAMENTO.md` as decisões, os dados usados e as rodadas de correção; marque a fase como entregue.
8. Acrescente o vídeo à tabela "Estruturas já usadas" do guia (forma, abertura e fecho).
