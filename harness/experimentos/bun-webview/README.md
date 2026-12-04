# Teste: `Bun.WebView` como navegador de captura do harness

Pergunta: o `Bun.WebView` (backend Chrome, via CDP) serve de navegador de captura de telas e de transmissão ao vivo
para o painel, sem o usuário instalar navegador? Contexto em `docs/harness/desenho.md` (captura de telas, "Em aberto").

Veredito: **viável com ressalvas**. As sete perguntas passam. As ressalvas são três comportamentos que a documentação
não avisa e que o harness precisa tratar (seção "Surpresas").

## Como rodar

```sh
bun harness/experimentos/bun-webview/spike.ts [--json=<arquivo>]
```

- Só built-ins do Bun 1.4.4. Não instala nada e não baixa navegador.
- Usa o `chrome-headless-shell` que o Remotion já baixou em
  `node_modules/.remotion/chrome-headless-shell/linux64/.../chrome-headless-shell`. Outro caminho: `SPIKE_CHROME=<caminho>`.
- Sobe o próprio site de teste com `Bun.serve` numa porta livre (animação com `requestAnimationFrame`, campo de texto,
  lista rolável, botões que fazem POST, PUT e `sendBeacon` em `/api/*`, escrita em `localStorage` e cookie). O servidor
  conta as requisições que chegam.
- Cada checagem é independente: tem tempo limite, abre e fecha a própria view, e uma falha não derruba as outras.
  Termina com código 0 se todas passaram, fecha as views, para o servidor e não deixa Chrome nem segmento em `/dev/shm`.
- `SPIKE_ORDEM=21` inverte a ordem das duas transmissões (dpr 2 antes de dpr 1). Nas 6 rodadas abaixo alternei a ordem.
- A checagem 6 roda o próprio script como processo filho (`--filho escrever|escrever-limpo|ler`).

## Ambiente das medições

- 26/11/2026. Kernel `7.2.11-200.fc44.x86_64`. CPU AMD Ryzen 7 6800H (16 threads), 27 GB de RAM.
- Bun 1.4.4. Chrome: `HeadlessChrome/157.0.8080.0` (o do Remotion). Flags padrão do Bun, entre elas `--disable-gpu`:
  tudo renderiza por software.
- A máquina não estava ociosa (load average 2 a 3 nas rodadas, 12 GB de RAM em uso). Não foi possível esvaziar o cache
  de disco (sem root), então a partida mede o binário já em cache.
- 6 rodadas completas do script, todas com 9 de 9 checagens passando. Números: mediana das 6 rodadas, com a faixa
  mínimo-máximo entre colchetes. Dentro de cada rodada, as latências de captura são a mediana de 15 (ou 10) repetições.

## Resultados

| # | Checagem | Resultado | Números (mediana das 6 rodadas [faixa]) | O que limita o número |
|---|---|---|---|---|
| 1 | Partida com o shell do Remotion (`backend.path`) | PASS | 1ª navegação, com o spawn do Chrome: **91 ms** [89-96]. 2ª aba no mesmo Chrome: 44 ms [39-46] | Spawn do processo e handshake CDP, com o binário (241 MB) já em cache de disco. A frio de verdade (sem cache) pode ser maior, não medi |
| 2 | Captura 2x | PASS | `setDeviceMetricsOverride` 1440x900 dpr 2 + `Page.captureScreenshot`: PNG **2880x1800** (~195 KB), **171 ms** [165-172]. `view.screenshot({encoding:'shmem'})`: também **2880x1800** (~150 KB), **163 ms** [162-168]. Sem override: 1440x900 | Renderização por software (`--disable-gpu`) e codificação. Variantes (2x): PNG `optimizeForSpeed` 102 ms (345 KB), JPEG q90 116 ms, PNG 1x 83 ms. O tempo cresce menos que os pixels (4x os pixels, 2x o tempo), então ajustando uma reta aos pontos 1x e 2x, sobra um custo fixo de ~50 ms por captura. Não fiz perfil mais fundo |
| 3a | Transmissão `Page.startScreencast`, jpeg q70, máx. 1280x800, dpr 1, 5 s | PASS | **299 quadros = 59,8 fps** [59,8-59,8], 32 KB por quadro (15,7 Mbit/s), JPEG de até 1280x800, 299-300 quadros distintos (hash), ack 100%, 0 erros de ack. CPU: Chrome 135% de um núcleo [131-144], Bun 5% | O teto é o vsync de 60 Hz da página (o `rAF` rodou a 60,6/s). O cliente acompanhou: 299 de 299 quadros com ack |
| 3b | O mesmo com dpr 2 | PASS | 59,8 fps [59,6-60,0], 32 KB por quadro, Chrome 133% de um núcleo, Bun 5% | Idem. O dpr não muda nada aqui porque `maxWidth/maxHeight` reduzem os dois casos ao mesmo 1280x800 |
| 3c | `cdp()` simultâneo e fila serial | PASS | Duas `view.cdp()` sem esperar a primeira: **lança `ERR_INVALID_STATE` na hora** (6 de 6). Com fila serial: 50 chamadas disparadas juntas, **0 falhas** | Regra do Bun: um `cdp()` em voo por view. O `Page.screencastFrameAck` usa o mesmo espaço, então tudo que usa `cdp()` na view tem de passar pela mesma fila |
| 4 | Acentos | PASS | `Input.insertText`, `view.type` e `click`+`view.type` de `"ação, coração, Ãé ü"`: `input.value` **idêntico** (19 pontos de código) nos três, 6 de 6 | n/a (resultado exato) |
| 5 | Bloqueio de escrita com `Fetch` | PASS | Captura ligada: **0 POST no servidor**, 0 requisições não-GET no total (fetch POST, XHR PUT, `sendBeacon`), o GET passou (1). A página viu `Failed to fetch`. Captura desligada: o POST chegou (1). 6 de 6 | `Fetch.requestPaused` por padrão `*/api/*`. Cobre `fetch`, XHR e beacon. Não testei POST de formulário com navegação, WebSocket nem service worker |
| 6 | Persistência (`dataStore.directory`) | **PASS com ressalva** | Ver abaixo | Ver abaixo |
| 7 | Custo de memória | PASS | 7 processos Chrome. Parado: **380 MB RSS / 187 MB PSS**. Transmitindo: **406 MB RSS [404-413] / 210 MB PSS [209-216]**; dpr 2: 409 MB RSS | RSS conta páginas compartilhadas entre processos duas vezes, PSS não. É uma página sintética leve; uma tela real do produto custa mais |

### Checagem 6, detalhe

| Variante | Resultado (6 de 6 rodadas) |
|---|---|
| (a) fechar a view e abrir outra, mesmo Chrome | localStorage e cookie voltam |
| (e) `view.cdp("Browser.close")`, esperar o Chrome sair (~37 ms), novo Chrome, mesmo diretório | voltam |
| (f) outro processo Bun que faz `Browser.close` e espera o Chrome sair antes de terminar | voltam |
| (b) `Bun.WebView.closeAll()` (SIGKILL), novo Chrome, mesmo diretório | **perdem** localStorage e cookie escritos agora há pouco (só o que a página gravou no `load`, tempo antes, sobrou) |
| (c) outro processo Bun que só termina (o Bun faz `closeAll`, SIGKILL, na saída) | **perde**, igual a (b) |
| (d) duas views com diretórios diferentes no mesmo processo | usam o **mesmo** armazenamento: o primeiro diretório vence, como a doc diz |

O Chrome só grava no disco depois de um atraso. Teste avulso (não está no script), escrita seguida de SIGKILL após uma
espera: 0 s, 1 s e 3 s perdem tudo; 6 s guarda o localStorage e perde o cookie; 31 s guarda os dois. Ou seja, a escrita
leva ~5 s no localStorage e ~30 s no cookie. A saída é `Browser.close` e esperar o processo sumir.

## Surpresas em relação à documentação

1. **`closeAll()` seguido logo de um `new Bun.WebView()` falha.** O erro é `Chrome process closed the pipe` na primeira
   operação e, depois, `Failed to spawn Chrome` (`ERR_DLOPEN_FAILED`). A doc diz que as views seguintes "respawnam
   conforme preciso". O evento de morte do pipe velho chega depois do spawn novo. Com 0 ms de espera falhou 3 de 3;
   com 5 ms ou mais passou 3 de 3 em cada atraso testado (5, 20, 50, 100, 200 ms). O script usa 100 ms (`reiniciaChrome`).
2. **A saída normal do Bun perde dados de `dataStore`.** A doc diz que o Bun chama `closeAll` (SIGKILL) na saída, mas não
   que isso descarta o que o Chrome ainda não gravou. `view.close()` e a saída do processo não bastam. Funciona
   `await view.cdp("Browser.close")` (o `cdp()` aceita métodos de `Browser.*` pela sessão da aba) e esperar os processos
   do Chrome sumirem.
3. **`view.screenshot({encoding:'shmem'})` respeita o dpr** do `Emulation.setDeviceMetricsOverride` (2880x1800), o que a doc
   não diz. O segmento fica legível em `/dev/shm/bun-chrome-<pid>-<seq>` e quem pede tem de remover (o script faz
   `unlinkSync`; sem isso o segmento vaza até o fim do processo).
4. **Software puro é caro.** O padrão `--disable-gpu` faz a transmissão a 60 fps custar ~1,3 núcleo de Chrome. Dá para
   passar `argv` com outras flags (a doc permite), não testei.
5. Confirmado como a doc diz: `cdp()` só depois do primeiro `navigate`; um `cdp()` por vez, lançando
   `ERR_INVALID_STATE` na hora; eventos CDP chegam por `addEventListener(<método>)` com `event.data`; o primeiro
   `dataStore.directory` vale para o Chrome inteiro.

## Limites do teste

- Página sintética e leve. O tamanho do quadro (32 KB), a CPU e a memória dependem do conteúdo; telas reais do produto
  ficam por medir. O `screencast` só emite quadro quando a tela muda, então uma tela parada gera bem menos que 60 fps
  (não medi).
- Um Chrome por processo Bun e uma sessão por aba. Várias views em paralelo não foram medidas.
- Latências de captura a 2x ainda com a animação rodando na página.
- Fora do escopo: ligar os quadros num `<img>` do GPUIX por `setImage` (e o custo de decodificar o JPEG no app). O
  script entrega os quadros em JPEG base64 já decodificados em `Buffer`, que é o ponto de partida para isso.

## Próximos passos

1. No módulo de captura do harness, embrulhar `Bun.WebView` com: fila serial de `cdp()` por view; `reiniciaChrome()` (com
   a espera depois de `closeAll`); fechamento por `Browser.close` + espera do processo sumir; remoção do segmento `shmem`.
2. Bloqueio de escrita: usar `urlPattern: "*"` (não só `*/api/*`) e filtrar por método no handler, e testar POST de
   formulário com navegação, WebSocket e service worker antes de confiar no modo captura.
3. Medir com uma tela real do produto: tamanho do quadro, CPU, memória, e a transmissão de uma página parada.
4. Testar `argv` com flags de GPU/ANGLE para baixar o custo de CPU, e `--no-sandbox` só se algum ambiente exigir.
5. Ligar o fluxo de quadros ao `<img>` do GPUIX por `setImage` (fora deste teste), medindo o caminho até a tela.
6. Abrir uma composição do Remotion num quadro dentro da view para `elemento_no_ponto` (pendência do desenho).
