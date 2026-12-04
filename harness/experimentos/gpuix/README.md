# Teste: o GPUIX aguenta o Estúdio?

Pergunta: o GPUIX (React sobre o GPUI do Zed, em Bun) carrega o Estúdio descrito em `docs/harness/desenho.md`
(painel de navegador ao vivo, player de vídeo, chat com 500 mensagens, desenho premium), e o que os limites dele
significam para o desenho visual que vem a seguir? É um teste descartável: nada aqui é UI de produto.

Veredito: **viável com ressalvas**. A parte funcional passa com folga e com número. Os limites estão no visual
(sem blur, sem transform, sem rolagem aninhada, sem várias janelas), no ferramental de teste no Linux (sem
`app.screenshot`) e na fragilidade de um pré-1.0 (um estilo inválido derruba a tela inteira).

## Como rodar

```sh
cd harness/experimentos/gpuix && bun install            # versões exatas: @gpuix/react 0.11.0, @gpuix/native 0.11.0, react 19.3.1
bun painel.tsx                                          # painel ao vivo (PAINEL_MODO=bench para medir)
N=5 bun bench-painel.ts                                 # teste 1, alterna com-img / sem-img
N=5 bun bench-player.ts                                 # teste 2, alterna rgba / bgra
PLAYER_CENARIO=seek|audio PLAYER_MODO=bench PLAYER_FORMATO=bgra bun player.tsx
bun t1-interativo.ts                                    # clique e texto, pela automação do GPUIX (janela real)
bun t3-chat.ts                                          # layouts de chat (CHAT_N=5000 para estresse)
bun t4-terminal.ts && bun t4-estados.ts && bun t4-sondas.ts   # inventário visual (fotos e sondas)
```

Ambiente: Fedora, GNOME no Wayland, Ryzen 7 6800H (16 threads), Bun 1.4.4, ffmpeg do sistema, Chrome =
`chrome-headless-shell` do Remotion (flags padrão do Bun, `--disable-gpu`). Carga da máquina 0,5 a 2,5 durante as
rodadas. Cada número é a mediana de 5 rodadas alternadas, com a faixa entre colchetes. Tudo em `resultados/`.

## Achado de ferramental: `app.screenshot` não existe no Linux

`launch()` funciona (janela real no Wayland, `click`, `fill`, `press`, `wheel`, `textContent`), mas
`app.screenshot()` falha com `captureScreenshot needs a test-support build on macOS or Windows`. O GNOME também
nega captura por D-Bus (`org.gnome.Shell.Screenshot`: AccessDenied) e o portal fica esperando confirmação de uma pessoa.

Saída que funcionou: o modo terminal do GPUIX (`GPUIX_TERMINAL=1`) desenha o app fora da tela e manda cada quadro
RGBA ao terminal pelo protocolo gráfico do kitty. `captura.ts` faz o papel do terminal (pty do `Bun.spawn`, decodifica
os quadros, grava PNG, injeta mouse SGR e teclado kitty). Todas as fotos em `evidencias/` vêm dele. Limites desse
caminho: é o renderizador fora da tela, não a janela; a ~1 quadro/s com quadros grandes (transferência inline com
zlib), então não serve para medir fps nem para pegar o meio de uma animação.

## 1. Painel de navegador ao vivo (Bun.WebView para `<img>.setImage`)

Página de teste local com `requestAnimationFrame` (contador de quadros, barra animada, campo de texto). Screencast
JPEG q70, 1280x720, ack só depois do `setImage` (contrapressão). Janela real do GPUIX no Wayland. 10 s por rodada,
2,5 s de aquecimento, 5 rodadas alternando com a variante "sem `setImage`" (descarta o quadro).

| Medida | Resultado | O que limita |
|---|---|---|
| Quadros recebidos e aplicados (`setImage`) por s | **60,0** [59,99-60,00], 0 erros | Vsync de 60 Hz da página (rAF 60,1/s). O GPUIX acompanha 1:1 |
| Quadros pintados por s (overlay de depuração do GPUIX) | **76,7** [76,5-76,8]; tempo de desenho p99 1,9 ms, máx 2,0 ms | Pinta mais que aplica (inferência: um redesenho ao aplicar e outro ao terminar a decodificação). Sem `setImage` pinta 0,5/s (só o caret), então o contador mede pintura de verdade |
| Chamada `setImage` (JPEG 1280x720, 21,7 KB) | mediana **2,9 ms** [2,8-3,1], p95 3,7 ms | Decodificação síncrona na thread do JS: 17% do orçamento de 16,7 ms |
| Intervalo entre quadros | p95 17,6 ms, máx 19,6 ms [18,9-23,4] | Vsync |
| CPU do processo Bun (todas as threads, GPUIX incluído) | **0,33 núcleo** [0,32-0,34]. Sem `setImage`: 0,03. Custo do caminho GPUIX ≈ 0,30 núcleo | Decodificação do JPEG e upload |
| CPU do Chrome | 1,07 núcleo [1,04-1,09] (sem `setImage`: 1,01) | Renderização por software (`--disable-gpu` é o padrão do Bun; não testei flags de GPU). Não depende do GPUIX |
| Memória do Bun | 215 MB; +1,6 MB em 10 s | Sem vazamento visível |
| Clique GPUIX para a página (5 pontos, escala 1280/960) | página recebeu no ponto esperado: erro **0 a 0,75 px** (arredondamento do CDP), alvo certo (`BODY`, `grade`) | Mapeamento: `onLayout` da caixa dá (8,8 960x540); página = (janela - caixa) x 1280/960 |
| Foco no campo da página por clique | `foco=campo` | n/a |
| Texto `ação, coração, Ãé` do `<input>` do GPUIX por `Input.insertText` | **idêntico** no campo da página (17 pontos de código) | n/a |

Foto: `evidencias/t1-painel-depois.png` (campo da página com o texto, log do clique, contador da página 703 junto de
`setImage=695`, ou seja, o que o GPUIX mostra está em passo com a página).

Não medido: latência de ponta a ponta (o `timestamp` do Chrome e o `Date.now()` têm bases diferentes, deu negativo e
descartei), tela HiDPI (a doc manda subir 2x), página real do produto, GPU no Chrome.

## 2. Player de vídeo (ffmpeg para rawvideo para `setImagePixels`)

`out/prova-direcao.mp4` (1920x1080, 30 fps, 18,67 s, 560 quadros, AAC), só leitura. ffmpeg faz `scale=960:540` e
`-pix_fmt rgba|bgra` em pipe, 2.073.600 bytes por quadro. O relógio é o do processo. 5 rodadas alternando rgba e
bgra, 15 s cada.

| Medida | RGBA | BGRA (`{format:'bgra'}`) | O que limita |
|---|---|---|---|
| fps sustentado (pelo relógio) | **30,001** [30,001-30,001] | 30,001 [30,001-30,005] | O relógio de 30 fps, de propósito |
| Quadros exibidos em 15 s | 451 de 451 | 451 de 451 | n/a |
| Descartados / atrasados > 33 ms / sem quadro | **0 / 0 / 0** em 5 de 5 | 0 / 0 / 0 em 5 de 5 | n/a |
| Chamada `setImagePixels` | mediana 0,70 ms [0,69-0,72], p95 0,91, máx 2,7 | **0,42 ms** [0,41-0,44], p95 0,69, máx 2,3 | O swizzle RGBA para BGRA custa ~0,28 ms por quadro |
| Quadros pintados por s / desenho | 30,4; p99 1,2 ms | 30,4; p99 1,2 ms | Pinta 1:1 |
| CPU Bun | 0,177 núcleo [0,174-0,178] | 0,174 [0,173-0,177] | Cópia de 59 MB/s e laço do relógio |
| CPU ffmpeg | 0,295 núcleo | 0,297 | Decodificação H.264 1080p, escala e conversão |
| Atraso do laço de eventos (`sleep(5)` em paralelo) | p99 3,0 ms; 1 parada acima de 8 ms por rodada, máx 13-23 ms | idem | Coleta de lixo e trabalho do GPUIX na mesma thread. Não derrubou quadro |
| Memória do Bun | 236 MB | 241 MB | Pool de 8 buffers de 2 MB |

Folga (medido: o ffmpeg sozinho entrega os 560 quadros em 0,75 s, ~750 fps e 1,5 GB/s pelo pipe; o `setImagePixels`
gasta 1,3% a 2,1% do orçamento de 33 ms). A conclusão "60 fps cabe" e "1080p cabe" é estimativa por proporção (4x os
pixels, ~1,7 a 2,8 ms por quadro), não medi.

Surpresa do meu próprio código, para o harness não repetir: a primeira versão do laço de exibição perdia ~4% dos
quadros (28,4 fps) por um erro meu de agendamento (o `Bun.sleep` acorda até 0,4 ms antes, o laço pulava o quadro
seguinte). A conta era do relógio, não do GPUIX. Depois de acordar espera-se até a hora com `await Promise.resolve()`.
Alocar 2 MB novos por quadro (62 MB/s) também empurra o GC; reaproveitei buffers.

**Seek** (`-ss` antes de `-i`, mata e recria o ffmpeg). 3 rodadas x 4 posições = 12 seeks:

| Posição | Primeiro quadro pronto | Primeiro quadro exibido |
|---|---|---|
| 0,5 s | 106-118 ms | +0 a 1 ms |
| 2 s | 136-145 ms | +3 a 4 ms |
| 9 s | 191-204 ms | +0 a 1 ms |
| 15,5 s | 98-101 ms | +0 a 1 ms |

O quadro devolvido é **idêntico byte a byte** (diferença máxima 0) ao quadro exato n = round(s x 30) extraído com
`select=eq(n,N)`, em 12 de 12. A latência cresce com a distância até o keyframe anterior (9 s é o pior). Em vídeo
longo o seek ficará mais lento (estimativa, não medi).

**Áudio.** `ffplay -nodisp -vn -autoexit -volume 4` tocou o arquivo junto. O relógio do áudio é o que o ffplay imprime
(`M-A:` linhas de estado, ~33/s). Medido em 3 rodadas, vídeo começando sem olhar o áudio:

| | Rodada 1 | Rodada 2 | Rodada 3 |
|---|---|---|---|
| ffplay até o primeiro relógio | 399 ms | 140 ms | 111 ms |
| Offset inicial áudio menos vídeo | **-275 ms** | -25 ms | +12 ms |
| Deriva | -0,016 ms/s | -0,030 ms/s | -0,015 ms/s |

A partida varia entre rodadas (a 1ª, com o ffplay frio, foi a pior); a deriva é desprezível: 15 a 30 ppm, -0,3 a -0,6
ms em 18,7 s, com ruído de medição de 2,9 ms (jitter de leitura do stderr). Com o áudio mandando (espera a 1ª linha
de relógio do ffplay e agenda o vídeo 300 ms à frente dela), 3 rodadas: offset residual **+3,2, -0,1 e +0,4 ms**,
deriva -0,036, -0,021, -0,018 ms/s. Medido: o relógio do ffplay contra o do player. **Estimado**: em 5 min a deriva
seria ≤ 11 ms (extrapolação linear), o que se corrige relendo o relógio do ffplay a cada poucos segundos. **Não
medido**: o que se ouve de fato (latência do dispositivo de áudio), pausa e seek do ffplay (`-ss` reinicia o
processo e a partida custa 110-400 ms, a compensar como acima).

## 3. Layout de chat

Barra lateral (80 conversas) + conversa de 500 mensagens com altura variável + compositor (`<textarea>`).
`t3-chat.ts` roda a roda sobre cada área numa janela real (`dy` negativo desce) e lê as posições por `onScrollChange` e
`onVisibleRange`.

| Layout | Resultado |
|---|---|
| **Irmãos**: barra lateral `overflowY:scroll` e conversa `<virtual-list>` lado a lado, nenhuma dentro da outra | **Funciona.** Roda na lateral: só a lateral move (+-480 px); na conversa: só a faixa visível muda. Externo 0. `evidencias/t3-irmaos-1-rolado.png` |
| **Aninhado**: página inteira rola e a lateral e a lista rolam dentro dela | **Quebra.** Uma roda sobre a lateral move a lateral (-480) **e** a página (-480) ao mesmo tempo; sobre a conversa move a lista **e** a página. O conteúdo foge debaixo do mouse. `evidencias/t3-aninhado-1-rolado.png` |
| **Lista simples**: conversa como `div` com `overflow:scroll` e 500 filhos | Funciona como irmã. Em 5000 mensagens: partida **1279 ms**, 553 MB, e o app parou de responder à automação (tempo limite de 2 s). Com `<virtual-list>`: 545 ms, 297 MB, sem erro |

Em 500 mensagens a partida é 351-361 ms nos três (do `launch` ao primeiro texto), 217-235 MB.

A doc diz "uma árvore pode rolar". Na prática: **áreas de rolagem irmãs são independentes e funcionam; rolagem dentro de
rolagem não**. O inventário abaixo mostra que `overflow:hidden` não resolve o aninhado.

Compositor: `fill('ação, coração, Ãé')` e `press('enter')` pela automação do GPUIX **funcionam no Linux** (usam o
pipeline de entrada da janela real): mensagens 500 para 501, o texto aparece na árvore (1 ocorrência) e na foto
(`t3-irmaos-3-enviado.png`, digitado também por teclas kitty). Não testado: IME e teclas mortas (sem como emular aqui).
Cuidado: `onVisibleRange` chega com atraso de um passo; leia posições de rolagem, não só a faixa.

## 4. Inventário visual para um design system premium

Uma tela (`capacidades.tsx`, foto `evidencias/t4-capacidades-estaticas.png`), estados em `t4-estado-*.png`, sondas de
propriedade ignorada em `t4-visuais-sondas.png` e `resultados/t4-sondas.json`. As células usam a propriedade mesmo
quando a doc diz que não existe: se ficou igual ao controle, foi ignorada.

| Item | Veredito | Evidência |
|---|---|---|
| Raio de canto (uniforme, por canto, pílula, círculo) | **suportado** | A1 |
| Clipe de filho pelo raio do pai (`overflow:hidden` + raio) | **parcial**: recorta no retângulo, não na forma arredondada | A2 e sonda: o filho laranja sai quadrado |
| Bordas por lado (largura), tracejada, com raio | **suportado** | B1, B2 |
| Cor de borda por lado | **ausente** (`borderTopColor` ignorado, uma cor só) | B2, sonda |
| Outline com offset (segue o raio) | **suportado** | B3 |
| Sombras: suave, múltiplas, inset, brilho com blur grande | **suportado** (só objeto estruturado; string CSS **derruba o commit**) | C1, C2 |
| Gradiente linear 2 paradas, ângulo, oklab, com alfa | **suportado** (só se o elemento não tiver `backgroundColor`; se tiver, ele vence) | D1, D2 |
| Gradiente 3+ paradas, radial, cônico | **ausente** (objeto de 3 paradas ou radial **derruba o commit**); 3 paradas = dois `div`s de 2 paradas lado a lado | D2, sondas |
| `background` como string CSS | **ignorado** (fica transparente) | D2 |
| Opacidade, fundos translúcidos | **suportado** | E1 |
| Blur (`backdropFilter`, `filter`) | **ausente** (aceito, sem efeito). `windowBackground:'blurred'` é vibrancy do macOS na doc; não dá para ver no Linux | F1, sondas |
| Fonte própria (`registerFont`, TTF estático): Saira, Rubik 400/700, com acentos | **suportado** | G1 |
| Fonte variável (os arquivos `[wght]` do Google Fonts) | **parcial**: registra, mas o eixo de peso é ignorado, tudo sai na instância padrão (Saira variável sai Thin, Rubik Light). Usar um TTF estático por peso; peso pedido sem arquivo cai no mais próximo | `t4-capacidades-variaveis.png` |
| WOFF/WOFF2 | **ausente** (doc: converter para TTF) | doc, não testei |
| `letterSpacing`, `fontStyle: italic`, `textTransform`, `textShadow` | **ausente** (ignorados) | `t4-visuais-sondas.png` |
| `lineClamp`, reticências | **parcial**: `nowrap` + `textOverflow: ellipsis` põe `...` numa linha; `lineClamp` corta sem reticências | N1, sondas |
| SVG como ícone (`<svg source>`, tingido por `color`, traço e preenchimento) | **suportado** (monocromático; gradiente do SVG vira uma cor só) | H1 |
| SVG colorido | **suportado como imagem** (`<img src="data:image/svg+xml...">`) | H1 |
| Imagens: PNG, JPEG, https remota, `objectFit`, raio no próprio `<img>` | **suportado** (raio do pai com `overflow:hidden` não recorta o `<img>`, como a doc diz) | I1, sondas |
| `hover` e `active` (pressionado), cursor | **suportado**, nativo, aceita mudar o raio | J1, `t4-estado-hover/pressionado.png` |
| Transição no hover | **ausente** (`transition` ignorado; o hover é instantâneo) | sondas |
| Foco: `focusVisible` com outline (só por teclado) | **suportado**; por padrão os outros focáveis escurecem a 40% (desligável) | J2, `t4-estado-foco-tab*.png` |
| Animação: `motion.div` (largura, altura, top/left/right/bottom, opacidade, raio), curvas, atraso, `AnimatePresence` | **suportado, restrito**. Medido em janela real: 35 larguras pintadas distintas em 60 amostras, conclusão em 1587 ms para 1500 ms pedidos. Sem spring, keyframes, layout animations | K1 e `motion-janela.tsx` |
| `transform` (rotate, scale, translate), `zIndex`, `mixBlendMode`, `clipPath` | **ausente** (aceitos e ignorados) | K1, sondas |
| Barra de rolagem | **parcial**: `scrollbarColor` desenha o polegar, mas não é arrastável nem recebe ponteiro | L1 |
| Tooltip, Select, Dialog modal (backdrop translúcido, raio, sombra) | **suportado** (primitivas sem estilo; camada própria sobre a lista virtual) | `t4-estado-tooltip/select/dialogo.png` |
| Popover/menu como `<anchored deferred>` | **suportado** (é o que as primitivas usam). Um `div absolute` NÃO fica por cima da `<virtual-list>`; o preenchimento tem de ser opaco ou explícito | doc; Dialog testado |
| Markdown, código e diff nativos, seleção de texto entre elementos | **suportado** (markdown testado em N2) | N2 |
| Várias janelas | **ausente** (doc: não implementado; `render()` duas vezes substitui a árvore. Não consegui contar janelas: o GNOME nega a introspecção) | `janelas.tsx` |
| Elemento `canvas` | **ausente** (doc) | doc |

## Superfícies que a doc não avisa (surpresas)

1. **Valor de estilo com a forma errada derruba o commit inteiro** e a janela fica em branco, em vez de ser ignorado
   como a doc diz. Rejeitados: gradiente com 3 paradas, gradiente radial, `boxShadow` em string, `padding: "4px 8px"`
   (o erro é `setStyle parse error ... BackgroundValue`/`BoxShadowValues`/`expected f64`). Chaves desconhecidas e cor
   inválida passam sem aviso. Precisa de tipos estritos mais uma sonda de CI com um processo por estilo
   (`t4-sondas.ts`).
2. `app.screenshot` não existe no Linux (acima), e a doc só diz isso na tabela de testes.
3. Rolagem aninhada não é só "o de dentro rouba": a mesma roda move os dois.
4. Fonte variável aceita sem erro e ignora o peso.
5. O `setImage` decodifica o JPEG na thread do JS (2,9 ms para 1280x720); o painel pinta 77 quadros/s para 60
   aplicados.
6. No Linux `focus:false` é ignorado (a doc avisa); janela de teste rouba o foco.

## Restrições para quem for desenhar

1. **Uma só área de rolagem por árvore. Várias irmãs, nunca uma dentro da outra.** Feed do chat, lista de vídeos,
   painel de revisão e comentários são colunas irmãs, cada uma com a sua rolagem. Conteúdo longo dentro de um cartão
   vira "ver mais" (expansível), não um cartão que rola. Rolagem horizontal dentro de uma vertical é a exceção.
2. **Listas longas só com `<virtual-list>`** (mensagens, histórico, comentários). Um `div` rolável com milhares de filhos trava.
3. **Sem vidro.** Nada de desfoque de fundo nem de `filter`. Superfícies sólidas ou com alfa fixo; profundidade vem
   de sombras (múltiplas, inset, brilho), bordas de 1 px e degradês de 2 paradas.
4. **Sem rotação, escala nem translação por transform.** Movimento só em largura, altura, posição, opacidade e raio
   do `motion.div`, sem spring e sem transição no hover. Pense em entrada/saída por fade e em barras que crescem.
5. **Degradê: linear, 2 paradas.** 3 paradas se monta com dois blocos; radial não existe. O elemento não pode ter
   `backgroundColor` junto.
6. **Tipografia: TTFs estáticos por peso** (Saira e Rubik funcionam; um arquivo para cada peso usado). Sem itálico,
   sem espaçamento entre letras, sem caixa alta por estilo (escrever o texto já em maiúsculas), sem sombra de texto.
   Truncamento: uma linha com reticências; várias linhas cortam seco.
7. **Ícones: SVG monocromático tingido por `color`** (um ícone, uma cor); ilustração colorida entra como imagem.
   Raio em imagem vai no próprio `<img>`; recorte arredondado de conteúdo qualquer não existe.
8. **Borda: uma cor por elemento** (largura pode variar por lado). Linha de destaque de uma cor só num lado precisa de
   um `div` fino à parte.
9. **Camadas só por ordem da árvore e por overlay.** Sem `zIndex`. Menus, tooltips, selects e diálogos usam as
   primitivas (`Select`, `Tooltip`, `Dialog`, `<anchored deferred>`); um cartão `absolute` fica sob a lista virtual.
   Overlay com fundo opaco ou alfa explícito; backdrop translúcido sem desfoque. Sem barra de rolagem arrastável.
10. **Uma janela.** Tudo que seria segunda janela (inspetor, player destacado) vira painel ou diálogo.
11. **Foco por teclado desenhado à mão** (`focusVisible`), senão vale o padrão que escurece os vizinhos.
12. **Sem `<button>`**: use `Button` do pacote (tab stop e teclado) em vez de `div onClick`.
13. **O painel do navegador é uma imagem**: hover, cursor e seleção de texto do produto não existem nele; o
    app encaminha clique e texto (testado) e mais nada.

## O que ficou por medir

Janela real em tela HiDPI (escala do monitor desconhecida); Chrome com GPU; página real do produto; latência de ponta
a ponta do painel; hot reload; empacotamento (`bun build --compile`); IME e teclas mortas; várias janelas de verdade;
transição de saída do `AnimatePresence` (só a montagem foi vista); desenho do GPUIX em Wayland vs. o caminho fora da
tela das fotos (as fotos não provam que a janela pinta igual, as medições de pintura são da janela).

## Arquivos

`navegador.ts`, `painel.tsx` (1), `video.ts`, `player.tsx` (2), `chat.tsx` (3), `capacidades.tsx`, `visuais.tsx`,
`sonda.tsx`, `janelas.tsx`, `motion-janela.tsx` (4), `captura.ts` (fotos no Linux), `t*.ts` e `bench-*.ts` (rodadas),
`fontes/` (Saira e Rubik, estáticos e variáveis, do Google Fonts), `evidencias/` (fotos), `resultados/` (JSON e logs).
