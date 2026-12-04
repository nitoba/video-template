# Template de vídeos com IA

Repositório-modelo para criar vídeos de features (demo, lançamento, apresentação) com IA, em
[Remotion](https://www.remotion.dev): história tirada dos dados reais, telas reais do produto, câmera em
plano-sequência, legendas cinéticas, animações de apoio em Lottie, sequências com GSAP, efeitos 2D com Skia,
trilha sintetizada e narração.

Nasceu dos vídeos do Agrotrace/PecTrace (Jornada, Central de Inconsistências, Validação de atendimentos).
O que funcionou e o que foi rejeitado está em [`docs/guia-de-producao.md`](docs/guia-de-producao.md).

## Começar um vídeo novo

1. Crie um repositório a partir deste (copie a pasta ou use o template no Git) e instale:

   ```bash
   bun install
   ```

2. Abra o agente (Claude Code, Codex...) na pasta do repositório e descreva o vídeo numa frase:

   > Quero um vídeo novo sobre a validação de atendimentos (card 1234, branch `feat/validacao`, repositório
   > `~/repos/agrotrace-v3-2`). Marca Agrotrace, com narração, para os gestores da JBS.

   Não precisa lembrar de comando nenhum. A skill [`novo-video`](.claude/skills/novo-video/SKILL.md) conduz o
   resto e para em quatro pontos para você decidir:

   | Parada | O que você recebe | O que você responde |
   |---|---|---|
   | 1. Tratamento | A ideia, três estruturas e o storyboard por plano | Aprovo, ou o que mudar |
   | 2. Prova | 15 a 20 s do momento central | Aprovo, ou o que mudar |
   | 3. Narração | O roteiro falado e o custo estimado | Ok para gerar |
   | 4. Entrega | O MP4, a folha de contato e o relatório do `conferir` | Pedidos por plano, ou entregue |

   Antes das capturas o agente pede para você subir os servidores do produto. Faltando algo essencial no pedido
   (feature, repositório, marca, narração), ele pergunta tudo numa mensagem só.

   **Para retomar** noutra sessão: *"continua o vídeo validacao-atendimentos"*. O agente lê
   `src/videos/<slug>/ANDAMENTO.md`, que registra a fase atual, as aprovações e as decisões.

3. Ou crie o esqueleto à mão:

   ```bash
   bun run novo meu-video --marca pectrace --titulo "Meu vídeo"
   bun run dev
   ```

## Comandos

| Comando | O que faz |
|---|---|
| `bun run dev` | Remotion Studio com todos os vídeos |
| `bun run novo <slug> --marca <id> --titulo "..."` | Cria `src/videos/<slug>/` a partir do modelo e registra a composição |
| `bun run trilha <slug>` | Gera `public/<slug>/trilha.wav` |
| `bun run folha <slug> <tempos...>` | Folha de quadros parados (tempos da música) em `out/folha-<slug>.jpg`; `REBUNDLE=1` após mudar o código |
| `bun run conferir <slug>` | Conferência medida do MP4: trechos parados, quadros vazios, saltos, pops, silêncios, LUFS e pico real |
| `bun run audio <slug>` | Curva de energia e som atrasado em relação aos marcos (librosa, pelo `uv`); `--musica faixa.wav` acha a grade de batidas de uma faixa externa |
| `bun run render <slug>` | Render em blocos paralelos + trilha → `out/<slug>.mp4` |
| `bun run narrar <slug>` | Mistura a narração → `out/<slug>-narrado.mp4` (`PLAN_ONLY=1`, `TAKES="7:b"`, `STEMS=1`) |
| `bun run lottie-limpar <json>` | Corrige Lottie exportado com texto (glifos que quebram o lottie-web) |
| `bun run tipos` | Checagem de tipos |

## Estrutura

```
src/
  core/        shaders, partículas, câmera 3D, fontes, grão
  brands/      marcas: cores, céus de fundo, fontes, logo (agrotrace, pectrace; crie a sua copiando uma)
  kit/         linguagem visual: timeline em tempos de música, fundos, legendas, odômetro, janela do app,
               cursor, foco, Lottie, telas reais, fecho com o logo, câmera 2D sobre a captura (plano.tsx),
               grãos com significado (grains.tsx), sistema de movimento: interface em camadas 3D, transições,
               peça, contornos, odômetro, legendas (motion.tsx), líquido 2D com Skia (skia.tsx)
  videos/
    _modelo/             esqueleto copiado por `bun run novo`
    exemplo-validacao/   vídeo completo de referência (telas reais, Lottie, narração)
    prova-direcao/       prova de 19 s da direção atual (PecTrace): tratamento.md, papel, plano, grãos
    exemplo-skia-gsap/   9:16 de 5 s: entrada em stagger com @remotion/gsap e gotas líquidas com @remotion/skia
    index.ts             registro das composições
scripts/       novo vídeo, render, trilha (lib/synth.mjs, lib/mix.mjs), narração, folha, Lottie
public/<slug>/ telas/, lottie/, voz/raw/ e a trilha gerada
docs/          guia de produção
.claude/skills novo-video, capturar-telas, animacao-lottie, narracao
```

Cada vídeo: `timeline.json` (bpm, quadros por tempo e marcos em tempos, lidos pela imagem, pela trilha e
pela narração), `story.ts` (marca, timeline, telas, câmera), `Video.tsx` (cenas), `trilha.mjs`,
`narracao.json` e `roteiro.md`.

## Ferramentas externas

- **Chrome DevTools MCP** (`.mcp.json`): captura das telas reais no Chrome já logado. O usuário sobe só a API
  e o frontend necessário.
- **LottieFiles Creator MCP** (`.mcp.json`): animações de apoio. Precisa de login (`/mcp` no Claude Code).
- **Gemini 3.8 Flash TTS** (Gemini API do Google AI Studio): narração em dueto com as vozes `pt-br-training-12` e
  `pt-br-podcaster-7` (`bun run voz`). A chave fica em `~/.config/video-harness/gemini.key`.
- Bun 1.4+, Node 24, ffmpeg e GPU (o render usa ANGLE).

## Marca nova

Copie `src/brands/agrotrace.tsx`, troque cores, céus, fontes, logo (componente e caminhos SVG para as
partículas) e registre em `src/brands/index.ts`. Depois `bun run novo <slug> --marca <id>`.
