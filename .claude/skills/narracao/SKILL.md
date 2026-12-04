---
name: narracao
description: Grava e encaixa a narração de um vídeo deste template (Gemini 3.8 Flash TTS, vozes aprovadas em dueto), com siglas pronunciadas certo e a timeline ajustada ao ritmo da voz. Use quando o vídeo for narrado ou quando pedirem para trocar, regravar ou corrigir a pronúncia de falas.
---

# Narração

Regras e porquês: `docs/guia-de-producao.md`, seção 6.

1. Escreva as falas em `src/videos/<slug>/narracao.json` (`{"beatBase": <beat atual>, "vozes": {"R": "pt-br-training-12",
   "M": "pt-br-podcaster-7"}, "falas": [{n, voz, ini, fim, texto}]}`), com janelas em segundos. `voz` é a letra
   (R pergunta, M explica; sem `voz`, vale M). Uma marcação no começo da fala dá o tom (`[curious]`, `[serious]`,
   `[confidently]`); no meio, `[short pause]`. **Siglas como se falam** ("ráti", "cê eme ésse"); confirme a
   pronúncia com a pessoa.
2. A chave da Gemini API fica em `~/.config/video-harness/gemini.key` (ou no cofre do T3, pedida com
   `request_secret` e passada por `GEMINI_API_KEY_FILE`). Nunca a imprima nem a guarde no projeto.
3. Estime o custo com `bun run voz <slug> --so-custo` e avise o total antes de gerar.
4. Gere: `bun run voz <slug>` grava duas tomadas por fala em `public/<slug>/voz/raw/NN-a.wav` e `NN-b.wav`
   (`--tomadas a` gera uma só; `--falas 7,12` refaz só essas). Cada chamada cobra: nunca repita uma geração para
   "tentar de novo"; refaça só a fala que a pessoa reprovou. Para outras vozes, `bun run voz --listar-vozes`.
5. `PLAN_ONLY=1 bun run narrar <slug>`: falas que "PASSOU"/"ATRASOU" pedem tempo. Alongue a timeline toda
   (aumente `beat` em `timeline.json`, deixe `beatBase`) e abra tempos só onde o atraso é local, deslocando
   juntos os marcos e as janelas. Repita até sobrar no máximo ~0,5 s por fala.
6. Depois do render: `bun run narrar <slug>` (gera `out/<slug>-narrado.mp4`) usa a `tomada` de cada fala.
   `TAKES="7:b"` troca tomadas sem renderizar a imagem de novo; `STEMS=1` salva voz e trilha separadas.
7. Peça para a pessoa ouvir as falas com siglas; não há verificação automática de pronúncia. "RAT" é "RÁti", com
   a tônica no A e o T quase mudo: se sair "ratí", gere outra tomada só dessa fala.
