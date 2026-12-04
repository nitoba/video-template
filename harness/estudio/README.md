# Estúdio

O app de desktop do harness de vídeos (`docs/harness/desenho.md`, `DESIGN.md`): React sobre o GPUI do Zed
([GPUIX](https://gpuix.dev) 0.11), em Bun. Este pacote tem a base: tema, fontes, camada de estilo segura, as primitivas
e a galeria de componentes. As telas (lateral, chat, painel do vídeo, feed) são compostos que entram em cima dela.

## Instalar para usar

```sh
cd harness/estudio && bun run instalar   # confere ferramentas, login do pi e chaves; instala as dependências e o atalho no menu
bun run instalar --verificar             # só diz o que falta
bun run instalar --remover               # tira o atalho e o lançador (não toca no repositório nem nas chaves)
```

O atalho "Estúdio de vídeos" abre o app com a ponte real (`ESTUDIO_PONTE=real`) a partir deste repositório, pelo lançador
`~/.local/bin/estudio-de-videos`, que guarda o PATH achado na instalação (o menu não herda o do terminal). O log de cada
abertura fica em `~/.local/state/video-harness/estudio.log`. Mudou o repositório de lugar ou trocou de Node: rode de novo.

## Como rodar

```sh
cd harness/estudio && bun install   # versões exatas: @gpuix/react 0.11.0, @gpuix/native 0.11.0, react 19.3.1, lucide-static 1.81.0
bun run dev        # a janela do Estúdio (1440x900, mínimo 1280x800)
bun run galeria    # a galeria de componentes numa janela
bun run captura    # uma foto PNG por seção da galeria, fora da tela, em capturas/ (bun run captura botao cor: só essas)
bun run janela     # abre a galeria numa janela de verdade, clica, digita, confere e fecha (rouba o foco por uns segundos)
bun run janela-telas  # o app inteiro (ponte de roteiro) numa janela: fluxo do vídeo, meta, Configurações (pasta, modelo, Broto, movimento) e primeiro uso
bun run tokens     # regenera src/tema/tokens.ts a partir de docs/harness/tokens.json
bun run tipos      # tsc --noEmit
bun run teste      # vitest
```

Linux (Wayland ou X11) e macOS. `app.screenshot` do GPUIX não existe no Linux, então `captura` usa o modo terminal do
GPUIX (`scripts/terminal.ts`, adaptado de `harness/experimentos/gpuix/captura.ts`): é o renderizador fora da tela, não a
janela, e não mostra animação nem o meio de uma transição. `janela` é a prova na janela real.

## Pastas

```
harness/estudio/
  scripts/            tokens.ts, captura.ts, terminal.ts (o "terminal" das fotos), janela.ts
  capturas/           PNGs da galeria (gerados, fora do git)
  src/
    tema/             tokens.ts (GERADO), derivados.ts, estilo.ts (camada segura), index.ts
    fontes/           TTFs estáticos (OFL) e as licenças
    gpuix/            raiz.tsx (iniciar, Raiz), fontes.tsx, configuracao.tsx (movimento reduzido), relogio.ts
    componentes/
      base/           as primitivas (e o index.ts que as exporta)
      <area>/         os compostos: chat/, video/, feed/... Importam de "../base"
    galeria/          app.tsx, descoberta.ts, secao.ts, kit.tsx, grupos-de-cor.ts
      secoes/*.tsx    uma seção por arquivo: é onde se acrescenta
    app/              main.tsx (bun run dev) e App.tsx
```

Imports são **relativos** (sem alias `@/`), de propósito: o `tsc` e o `vitest` da raiz do repositório enxergam esta pasta e
não conhecem o alias. De um composto: `import { Botao, Texto } from "../base"` e `import { cor, espaco } from "../../tema"`.

## Tema

`src/tema/tokens.ts` é **gerado** de `docs/harness/tokens.json` (`bun run tokens`) e nunca se edita: o teste falha se o
arquivo em disco difere do que o script gera. Os nomes do Pencil viram camelCase: `text-muted` é `cor.textMuted`,
`fill-1` é `cor.fill1`. `espaco[4]` é 16 (a chave é o número do token, o valor são os pixels). Também saem `raio`,
`tipo` (os oito estilos, com a família já resolvida), `sombra` (pronta para `boxShadow`), `movimento` (ms) e `layout`.

`src/tema/derivados.ts` guarda o que o desenho usa e não é um token: o rótulo de controle (Rubik 13/16, peso 500, medido
no quadro de interação), o anel de foco (2 px, afastado 2) e as alturas de controle (36 e 28).

Componentes usam só tokens. Um teste (`src/estrutura.test.ts`) barra hex fora de `src/tema`.

## A camada de estilo segura

O GPUIX parece CSS e não é. `estilo()` (`src/tema/estilo.ts`) aceita só o que ele desenha e, fora de produção, lança um
`ErroDeEstilo` que **nomeia a propriedade** em vez de deixar a janela em branco:

```
Estilo inválido para o GPUIX 0.11 (Botao(principal)): "letterSpacing": o GPUIX ignora espaçamento entre letras. Uma janela com estilo assim ficaria em branco.
```

**Todo `style` passa por `estilo({...}, "NomeDoComponente")`** (ou `<Caixa e={...}>`, `<Linha>`, `<Coluna>`, que fazem isso).
`style={{` solto é barrado pelo teste de estrutura. O que a camada impõe (medido em
`harness/experimentos/gpuix/README.md`):

- Valores de espaço, tamanho, raio e fonte são **números** (nunca `"4px 8px"`, `"1px solid"`, `calc()`): texto CSS derruba a janela.
  Largura e altura aceitam também `"100%"`.
- Cor é hex (`#rgb`, `#rrggbb`, `#rrggbbaa`) ou `transparent`; os valores vêm de `cor`.
- `boxShadow` é objeto ou lista de objetos, nunca string. `background` só aceita degradê **linear de 2 paradas** e não pode
  vir junto de `backgroundColor` (ele vence). Três paradas se montam com dois blocos lado a lado.
- **Uma cor de borda por elemento** (`borderColor`); sem `borderTopColor` e afins. Linha de destaque de um lado é um `div` fino à parte.
- Sem `transform`, `zIndex`, `backdropFilter`, `filter`, `mixBlendMode`, `clipPath`, `transition`, `animation`,
  `letterSpacing`, `fontStyle` (itálico), `textTransform`, `textShadow`: o GPUIX aceita e ignora sem avisar. Cada um tem na mensagem o que fazer no lugar.
- `hover`, `active` e `focusVisible` são um nível só (sem estado dentro de estado). O `<virtual-list>` rejeita `hover` e
  `active` (`estiloLista()`): ponha o estado num `div` que embrulha a linha.
- `div` é bloco: `flexDirection`, `gap` e `alignItems` só valem com `display: "flex"`. Um filho flex que precisa encolher quer `minWidth: 0`.

Outras regras do GPUIX que o desenho já segue (não há como o `estilo()` pegar):

- Rolagem só **irmã** (lateral e conteúdo lado a lado), nunca uma dentro da outra; lista longa é `<virtual-list>`.
- Sobreposição só por `Select`, `Tooltip`, `Dialogo`, `Menu` (`<anchored>`) ou `DismissableLayer`. Um `div absolute` fica **sob** a lista virtual. Overlay com fundo opaco ou alfa fixo.
- Ícone é SVG tingido por `color` (um ícone, uma cor). O SVG **não herda** a cor do pai (o texto herda): o ícone leva `cor` própria.
- Sem rotação: o que gira (Indicador) regenera o caminho do SVG por quadro.
- Fonte variável é ignorada: um TTF estático por peso. Peso sem arquivo cai no vizinho (teste confere que todo estilo de `tipo` tem o seu).
- `<input>` não tem padding próprio e não tem `disabled` (use `readOnly` e estilo).
- Raio num `<img>` vai no próprio `<img>`.
- `Tooltip` com `align="center"` posiciona errado no GPUIX 0.11 (a borda direita da dica fica no centro do gatilho): o `Tooltip` do Estúdio corrige medindo a camada.

## Componentes base (`src/componentes/base/`)

`Texto`, `Icone`, `Botao`, `CampoTexto`, `AreaTexto`, `Select`, `Interruptor`, `Segmentado`, `Dialogo` (`CartaoDeDialogo`),
`Menu`, `Tooltip`, `Faixa`, `Tag`, `Chip`, `Indicador`, `EstadoVazio`, `Broto`, mais `Caixa`, `Linha` e `Coluna`.

- `Botao` `familia`: `principal` (primary), `comBorda` (bordered), `semBorda` (borderless), `perigo` (danger). Estados: normal,
  hover, pressionado, foco por teclado, `desabilitado`, `carregando` (mantém a largura), `selecionado`. Rótulo com verbo.
  Fica dentro de uma linha, então não estica num pai em coluna; `bloco` pede a largura toda. Rótulo herda a cor do botão.
- Props `forcar` (`"hover"`, `"pressionado"`, `"foco"`) desenham um estado sem mouse nem teclado: é o que a galeria e os testes usam.
- `Broto` toca a sequência de `docs/harness/amostras/mascote/frames/<pose>/` (30 quadros/s) trocando o `src`; parado
  (PNG `broto-<pose>.png`) com movimento reduzido, `animar={false}` ou sem os quadros. Sem o Broto nas Configurações vira o π no círculo.
- Movimento reduzido: Configurações → Aparência → Movimento (Do sistema, Reduzido ou Normal; vale na hora). "Do sistema" lê `ESTUDIO_MOVIMENTO_REDUZIDO=1|0` ou, no GNOME, a chave `enable-animations`. Chega pelo `useConfiguracao()`.

## Como acrescentar um componente

1. Primitiva nova: `src/componentes/base/<nome>.tsx` e uma linha em `base/index.ts` (o teste confere). Composto (chat, feed, player):
   `src/componentes/<area>/<nome>.tsx`, importando de `../base`. Nunca coloque composto em `base/`.
2. Estilo só via `estilo()`/`Caixa`, cor só de `cor`, espaço de `espaco`, texto por `Texto`, ícone por `Icone`.
3. Estados nativos (`hover`, `active`, `focusVisible`) no estilo; o anel de foco é `anelDeFoco` de `src/tema`.
4. Acrescente uma seção na galeria (abaixo). Sem seção, o componente não existe para a revisão.

## Como acrescentar uma seção na galeria

Crie `src/galeria/secoes/<NN>-<nome>.tsx`. A galeria descobre o arquivo na partida (`descoberta.ts`): **nenhum arquivo
compartilhado muda**. Faixas de `ordem`: 10 a 24 são as fundações e primitivas deste pacote; use 50 em diante, com `grupo`
próprio ("Chat", "Vídeo"...).

```tsx
import { definirSecao } from "../secao";
import { Bloco, Celula, Matriz, Pagina } from "../kit";

export default definirSecao({
  id: "mensagem-do-pi",            // kebab-case, único; é o nome do PNG
  titulo: "Mensagem do pi",
  grupo: "Chat",
  ordem: 50,
  largura: 1200, altura: 800,      // tamanho da captura (px)
  Conteudo: () => (
    <Pagina titulo="Mensagem do pi" descricao="...">
      <Bloco titulo="Estados">...</Bloco>
    </Pagina>
  ),
});
```

Um arquivo pode exportar uma lista de seções. Arquivos que começam com `_` não entram (auxiliares). Mostre os estados por
`forcar` e por props, em matriz (`Matriz`, `Celula`, `Legenda` do `kit`) como nos quadros de `docs/harness/referencias/`.
Dê `testId` ao que `bun run janela` precisar tocar. Depois: `bun run captura <id>` e olhe o PNG.

## O que o GPUIX 0.11 não deu e o desenho pede

- **Sem rotação nem keyframes**: o Indicador gira regenerando o caminho do SVG a 24 quadros por segundo (24 posições, para o GPUIX reaproveitar a rasterização).
- **Sem transição no hover**: o hover muda na hora (o desenho já prevê). O Interruptor anima a bolinha com `motion` (posição, 120 ms).
- **O SVG não herda a cor do pai**: o hover que muda a cor do ícone (botão sem borda) passa por estado de React (`onMouseEnter`), enquanto o texto herda pelo `hover` nativo.
- **Tooltip centrado** precisa de correção por medida (bug de alinhamento do GPUIX); a dica prende o hover e o foco do filho, que deve ser um `Button` do GPUIX (use `Botao dica=...`); o foco por teclado não foi verificado.
- **Fonte**: o texto não tem `letterSpacing`, itálico nem caixa alta; um TTF por peso.
- **Foto**: `bun run captura` é fora da tela (sem movimento, sem hover); o que depende de interação se confere com `bun run janela`.
