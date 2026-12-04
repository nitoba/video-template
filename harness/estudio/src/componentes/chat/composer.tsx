// Composer (docs/harness/referencias/composer.png): a caixa onde você fala com o pi. Cresce de 1 a 8 linhas. Embaixo:
// o modelo (troca por sessão), anexar, quanto do contexto já foi usado e enviar. Enviar só fica verde com texto e sem
// parada esperando você (a parada tem a ação principal). "/" abre os comandos e "@" os arquivos do vídeo, numa camada
// acima da caixa. Com o pi trabalhando, enviar vira parar e o que você escrever entra como próxima mensagem (a fila).
// Vídeo legado: caixa desabilitada, só leitura.
import { useState } from "react";
import { Button } from "@gpuix/react/button";
import { DismissableLayer } from "@gpuix/react";
import { FloatingLayer } from "@gpuix/react/floating";
import type { KeyEvent } from "@gpuix/native/host";
import { cor, espaco, raio, sombra } from "../../tema/tokens";
import { anelDeFoco } from "../../tema/derivados";
import { estiloDeTexto } from "../base/texto";
import { estilo, type Cor } from "../../tema/estilo";
import { Botao, Caixa, Icone, Linha, Menu, Texto, type ItemDeMenu } from "../base";
import { MAXIMO_NO_MENU_DE_ARQUIVOS } from "./arquivos-do-menu";

export interface ItemDoMenuDoComposer {
  id: string;
  icone: string;
  /** O que entra no texto: "/aprovar", ou o caminho do arquivo ("src/videos/x/tratamento.md"). */
  rotulo: string;
  /** O que o menu mostra no lugar do `rotulo` (o nome do arquivo, sem a pasta). A busca olha o `rotulo`. */
  exibir?: string;
  /** Uma linha de apoio: o que o comando faz, a pasta do arquivo. */
  detalhe: string;
}

export interface ComposerProps {
  /** Controlado: `valor` e `onMudar`. Sem `valor`, o composer guarda o texto e começa em `valorInicial`. */
  valor?: string;
  valorInicial?: string;
  onMudar?: (texto: string) => void;
  /** Enter, ou o botão de enviar. Sem controle de `valor`, o texto some depois de enviado. */
  onEnviar?: (texto: string) => void;
  /** Enter com o pi trabalhando: a mensagem entra na fila. */
  onEnfileirar?: (texto: string) => void;
  onParar?: () => void;
  onAnexar?: () => void;
  modelo: string;
  modelos?: readonly string[];
  onModelo?: (modelo: string) => void;
  /** Quanto da janela de contexto foi usado (0 a 1) e o texto: "38% de 1M". */
  contexto: { percentual: number; rotulo: string };
  /** O pi está respondendo: enviar vira parar. */
  piTrabalhando?: boolean;
  /** Há uma parada esperando você: enviar fica apagado, menos para um comando do menu "/" (`/aprovar` existe para esse momento). */
  paradaPendente?: boolean;
  /** A mensagem que espera na fila, mostrada no topo da caixa. */
  fila?: string;
  onRemoverDaFila?: () => void;
  /** Texto de um vídeo legado: a caixa fica só leitura e este texto ocupa o lugar do placeholder. */
  desabilitado?: string;
  /** Os comandos de "/" e os arquivos de "@". Sem lista, o menu não abre. */
  comandos?: readonly ItemDoMenuDoComposer[];
  arquivos?: readonly ItemDoMenuDoComposer[];
  /** As opções do menu "Meta" (as condições que o pi segue sozinho). Sem lista, o botão não aparece; item desabilitado diz o motivo no `detalhe`. */
  metas?: readonly ItemDeMenu[];
  /** Abre o menu "Meta" já aberto (galeria e testes). */
  metaAbertaInicial?: boolean;
  /** Uma frase curta embaixo do texto, para dizer por que o que você digitou não fez nada ("Não há parada esperando você."). Some quando o texto muda. */
  aviso?: string;
  /** Desenha o foco por teclado sem o teclado (galeria e testes). */
  forcarFoco?: boolean;
  testId?: string;
}

const PLACEHOLDER = "Escreva para o pi. / para comandos, @ para arquivos";
const MENU_LARGURA = 360;
const MENU_ITEM = 32;

type TipoDeMenu = "comandos" | "arquivos";
interface MenuAberto {
  tipo: TipoDeMenu;
  titulo: string;
  itens: readonly ItemDoMenuDoComposer[];
  /** O pedaço do texto que o item escolhido substitui. */
  de: number;
}

/** Qual menu o texto pede: "/" no começo abre os comandos; "@" na última palavra abre os arquivos. */
export function menuDoTexto(valor: string, comandos?: readonly ItemDoMenuDoComposer[], arquivos?: readonly ItemDoMenuDoComposer[]): MenuAberto | null {
  const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (comandos && valor.startsWith("/") && !valor.includes("\n")) {
    const q = semAcento(valor.slice(1));
    const itens = comandos.filter((c) => semAcento(c.rotulo.slice(1)).startsWith(q));
    return itens.length > 0 ? { tipo: "comandos", titulo: "Comandos", itens, de: 0 } : null;
  }
  const m = arquivos ? /(^|\s)@(\S*)$/.exec(valor) : null;
  if (arquivos && m) {
    const q = semAcento(m[2] ?? "");
    // O nome do arquivo que começa pelo que se digitou vem antes do que só o tem no meio do caminho; cada grupo segue a ordem da ponte.
    const nome = (a: ItemDoMenuDoComposer) => semAcento(a.exibir ?? a.rotulo);
    const achados = arquivos.filter((a) => semAcento(a.rotulo).includes(q));
    const itens = [...achados.filter((a) => nome(a).startsWith(q)), ...achados.filter((a) => !nome(a).startsWith(q))].slice(0, MAXIMO_NO_MENU_DE_ARQUIVOS);
    return itens.length > 0 ? { tipo: "arquivos", titulo: "Arquivos do vídeo", itens, de: valor.length - (m[2] ?? "").length - 1 } : null;
  }
  return null;
}

/** O texto depois de escolher um item do menu: o "@" some e o caminho fica no lugar, em texto simples (é o que o pi lê). */
export const aplicarItem = (valor: string, menu: MenuAberto, item: ItemDoMenuDoComposer) => `${valor.slice(0, menu.de)}${item.rotulo} `;

// ---------------------------------------------------------------------------------------------------------------

function MenuDoComposer({ menu, indice, onIndice, onEscolher, onFechar }: { menu: MenuAberto; indice: number; onIndice: (i: number) => void; onEscolher: (i: number) => void; onFechar: () => void }) {
  return (
    <DismissableLayer onEscapeKeyDown={onFechar} initialFocus={() => null}>
      <FloatingLayer
        side="top"
        align="start"
        sideOffset={espaco[2]}
        onMouseDownOutside={onFechar}
        style={estilo(
          { width: MENU_LARGURA, padding: 5, backgroundColor: cor.raised, borderWidth: 1, borderColor: cor.border, borderStyle: "solid", borderRadius: raio.lg, boxShadow: sombra.shadow },
          "Composer.menu",
        )}
      >
        <div style={estilo({ display: "flex", flexDirection: "column", gap: 1 }, "Composer.menu.lista")} testId={`composer-menu-${menu.tipo}`}>
          <div style={estilo({ paddingTop: 3, paddingBottom: 5, paddingLeft: espaco[2], paddingRight: espaco[2] }, "Composer.menu.titulo")}>
            <Texto tipo="small" cor="textMuted" fixo>{menu.titulo}</Texto>
          </div>
          {menu.itens.map((item, i) => (
            <Button
              key={item.id}
              testId={`composer-item-${item.id}`}
              onClick={() => onEscolher(i)}
              onMouseEnter={() => onIndice(i)}
              style={estilo(
                {
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  height: MENU_ITEM,
                  paddingLeft: espaco[2],
                  paddingRight: espaco[2],
                  borderRadius: raio.md,
                  backgroundColor: i === indice ? cor.tintSelected : cor.raised,
                  cursor: "pointer",
                },
                "Composer.menu.item",
              )}
            >
              <Icone nome={item.icone} tamanho={16} cor="textMuted" />
              <Texto tipo="mono" fixo e={{ fontSize: 13 }}>{item.exibir ?? item.rotulo}</Texto>
              <Texto tipo="small" cor="textPlaceholder" truncar fixo e={{ flexGrow: 1, minWidth: 0, marginLeft: 2 }}>{item.detalhe}</Texto>
            </Button>
          ))}
        </div>
      </FloatingLayer>
    </DismissableLayer>
  );
}

function Medidor({ percentual, rotulo, apagado }: { percentual: number; rotulo: string; apagado: boolean }) {
  const p = Math.max(0, Math.min(1, percentual));
  return (
    <Linha e={{ alignItems: "center", gap: espaco[2], flexShrink: 0 }} nome="Composer.medidor" testId="composer-contexto">
      <Caixa e={{ width: 48, height: 4, borderRadius: 2, backgroundColor: cor.fill2 }} nome="Composer.medidor.trilha">
        <Caixa e={{ width: `${Math.round(p * 100)}%`, height: 4, borderRadius: 2, backgroundColor: apagado ? cor.textDisabled : cor.textMuted }} nome="Composer.medidor.barra" />
      </Caixa>
      <Texto tipo="mono" cor={apagado ? "textDisabled" : "textMuted"} fixo e={{ fontSize: 11 }}>{rotulo}</Texto>
    </Linha>
  );
}

type ModoDoEnvio = "enviar" | "apagado" | "parar";

/** O botão da ponta: seta verde (enviar), seta apagada (nada a enviar) ou quadrado (parar o pi). */
function BotaoDeEnvio({ modo, onClick }: { modo: ModoDoEnvio; onClick?: () => void }) {
  const visual: Record<ModoDoEnvio, { fundo: Cor; hover: Cor; borda: Cor; icone: string; corDoIcone: "onPrimary" | "textDisabled" | "text"; rotulo: string }> = {
    enviar: { fundo: cor.primary, hover: cor.primaryHover, borda: cor.primary, icone: "arrow-up", corDoIcone: "onPrimary", rotulo: "Enviar" },
    apagado: { fundo: cor.fill1, hover: cor.fill1, borda: cor.fill1, icone: "arrow-up", corDoIcone: "textDisabled", rotulo: "Enviar" },
    parar: { fundo: cor.fill2, hover: cor.fill2, borda: cor.fill2, icone: "square", corDoIcone: "text", rotulo: "Parar o pi" },
  };
  const v = visual[modo];
  const inerte = modo === "apagado";
  return (
    <Button
      onClick={inerte ? undefined : onClick}
      aria-label={v.rotulo}
      testId={`composer-${modo === "parar" ? "parar" : "enviar"}`}
      style={estilo(
        {
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          width: 28,
          height: 28,
          backgroundColor: v.fundo,
          borderWidth: 1,
          borderStyle: "solid",
          borderColor: v.borda,
          borderRadius: raio.md,
          cursor: inerte ? "default" : "pointer",
          ...(!inerte && {
            hover: { backgroundColor: v.hover, borderColor: modo === "parar" ? cor.borderHover : v.hover },
            active: { backgroundColor: modo === "enviar" ? cor.primaryPressed : cor.tintPressed },
            focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento },
          }),
        },
        `Composer.envio(${modo})`,
      )}
    >
      <Icone nome={v.icone} tamanho={modo === "parar" ? 14 : 16} cor={v.corDoIcone} traco={modo === "parar" ? 2 : 1.75} />
    </Button>
  );
}

/** A chip da mensagem que está na fila. */
function ChipDaFila({ texto, onRemover }: { texto: string; onRemover?: () => void }) {
  return (
    <Linha
      e={{ alignItems: "center", gap: espaco[2], height: 26, paddingLeft: 10, paddingRight: espaco[1], backgroundColor: cor.fill1, borderRadius: raio.md }}
      nome="Composer.fila"
      testId="composer-fila"
    >
      <Icone nome="list-end" tamanho={14} cor="textMuted" />
      <Texto tipo="small" cor="textMuted" truncar fixo e={{ flexGrow: 1, minWidth: 0 }}>{`Na fila: ${texto}`}</Texto>
      <Button
        onClick={onRemover}
        aria-label="Tirar da fila"
        testId="composer-tirar-da-fila"
        style={estilo(
          { display: "flex", alignItems: "center", justifyContent: "center", width: 22, height: 22, borderRadius: raio.sm, cursor: "pointer", hover: { backgroundColor: cor.tintHover }, active: { backgroundColor: cor.tintPressed } },
          "Composer.fila.remover",
        )}
      >
        <Icone nome="x" tamanho={14} cor="textMuted" />
      </Button>
    </Linha>
  );
}

/** "Meta": abre o menu das condições; o pi segue sozinho até uma delas valer e nunca atravessa um portão. */
function BotaoDeMeta({ itens, apagado, aberto }: { itens: readonly ItemDeMenu[]; apagado: boolean; aberto: boolean }) {
  return (
    <Menu
      lado="top"
      largura={360}
      itens={itens}
      abertoInicial={aberto}
      gatilho={({ alternar }) => (
        <Botao familia="semBorda" tamanho="sm" icone="target" desabilitado={apagado} onClick={alternar} testId="composer-meta" rotuloAcessivel="Definir uma meta para o pi">
          Meta
        </Botao>
      )}
    />
  );
}

/** A frase que explica um comando recusado: discreta, dentro da caixa, onde o olho já está. */
function AvisoDoComposer({ texto }: { texto: string }) {
  return (
    <Linha e={{ alignItems: "center", gap: espaco[2] }} nome="Composer.aviso" testId="composer-aviso">
      <Icone nome="info" tamanho={14} cor="infoStrong" />
      <Texto tipo="small" cor="infoText" fixo e={{ flexGrow: 1, minWidth: 0 }}>{texto}</Texto>
    </Linha>
  );
}

function ChipDoModelo({ modelo, modelos, onModelo, apagado }: { modelo: string; modelos: readonly string[]; onModelo?: (m: string) => void; apagado: boolean }) {
  const corDoTexto = apagado ? "textDisabled" : "textMuted";
  const chip = (alternar: () => void) => (
    <Button
      onClick={apagado ? undefined : alternar}
      testId="composer-modelo"
      aria-label={`Modelo: ${modelo}`}
      style={estilo(
        {
          display: "flex",
          flexDirection: "row",
          alignItems: "center",
          gap: espaco[1],
          height: 28,
          paddingLeft: espaco[2],
          paddingRight: espaco[2],
          borderRadius: raio.md,
          color: cor[corDoTexto],
          cursor: apagado ? "default" : "pointer",
          ...(!apagado && { hover: { backgroundColor: cor.tintHover, color: cor.text }, active: { backgroundColor: cor.tintPressed }, focusVisible: { outlineWidth: anelDeFoco.largura, outlineColor: cor.focus, outlineOffset: anelDeFoco.afastamento } }),
        },
        "Composer.modelo",
      )}
    >
      <Texto tipo="body" cor="herdar" fixo e={{ fontSize: 13, lineHeight: 16 }}>{modelo}</Texto>
      <Icone nome="chevron-down" tamanho={14} cor={corDoTexto} />
    </Button>
  );
  if (apagado) return chip(() => undefined);
  return (
    <Menu
      lado="top"
      largura={180}
      itens={modelos.map((m) => ({ id: m, rotulo: m, icone: m === modelo ? "check" : undefined, onSelecionar: () => onModelo?.(m) }))}
      gatilho={({ alternar }) => chip(alternar)}
    />
  );
}

// ---------------------------------------------------------------------------------------------------------------

export function Composer(p: ComposerProps) {
  const [interno, setInterno] = useState(p.valorInicial ?? "");
  const valor = p.valor ?? interno;
  const [focado, setFocado] = useState(false);
  const [indice, setIndice] = useState(0);
  /** O texto em que o menu foi dispensado com Escape: some até o texto mudar. */
  const [dispensado, setDispensado] = useState<string | null>(null);

  const bloqueado = p.desabilitado !== undefined;
  const menu = bloqueado || dispensado === valor ? null : menuDoTexto(valor, p.comandos, p.arquivos);
  const indiceAtivo = menu ? Math.min(indice, menu.itens.length - 1) : 0;
  const comFoco = p.forcarFoco === true || focado;

  const mudar = (texto: string) => {
    if (p.valor === undefined) setInterno(texto);
    p.onMudar?.(texto);
    setIndice(0);
  };
  const temTexto = valor.trim() !== "";
  /** Um comando do menu "/" escrito por inteiro fala com a ponte, não com o pi: a parada pendente não o segura. */
  const ehComando = p.comandos?.some((c) => c.rotulo === valor.trim().toLowerCase()) ?? false;
  const seguradoPelaParada = p.paradaPendente === true && !ehComando;
  const modo: ModoDoEnvio = p.piTrabalhando ? "parar" : temTexto && !seguradoPelaParada && !bloqueado && !menu ? "enviar" : "apagado";

  const escolher = (i: number) => {
    const item = menu?.itens[i];
    if (menu && item) mudar(aplicarItem(valor, menu, item));
  };
  const enviar = () => {
    if (!temTexto || bloqueado) return;
    if (p.piTrabalhando) p.onEnfileirar?.(valor);
    else if (!seguradoPelaParada) p.onEnviar?.(valor);
    else return;
    if (p.valor === undefined) setInterno("");
  };
  // O textarea consome ↑ ↓ Enter para o cursor e o envio (não chegam aqui); Alt+↑/↓ chegam como "up"/"down" e Tab como
  // "tab". Então: Alt+setas movem o realce (o mouse também), Enter ou Tab escolhem.
  const aoTeclar = (e: KeyEvent) => {
    if (!menu) return;
    if (e.key === "down") (e.preventDefault(), setIndice((indiceAtivo + 1) % menu.itens.length));
    else if (e.key === "up") (e.preventDefault(), setIndice((indiceAtivo - 1 + menu.itens.length) % menu.itens.length));
    else if (e.key === "tab") (e.preventDefault(), escolher(indiceAtivo));
  };

  // O foco troca a borda de 1 para 2 px; o recuo diminui 1 px para o texto não pular.
  const b = comFoco ? 2 : 1;
  const recuo = (n: number) => n - (b - 1);

  return (
    <div
      style={estilo({ position: "relative", display: "flex", flexDirection: "column" }, "Composer.raiz")}
      onKeyDown={aoTeclar}
      testId={p.testId}
    >
      {menu && (
        <MenuDoComposer menu={menu} indice={indiceAtivo} onIndice={setIndice} onEscolher={escolher} onFechar={() => setDispensado(valor)} />
      )}
      <div
        style={estilo(
          {
            display: "flex",
            flexDirection: "column",
            gap: 11,
            paddingTop: recuo(11),
            paddingBottom: recuo(10),
            paddingLeft: recuo(13),
            paddingRight: recuo(12),
            backgroundColor: bloqueado ? "transparent" : cor.surface,
            borderWidth: b,
            borderStyle: "solid",
            borderColor: bloqueado ? cor.divider : comFoco ? cor.focus : cor.border,
            borderRadius: raio.lg,
            ...(bloqueado && { opacity: 0.6 }),
            ...(!bloqueado && !comFoco && { hover: { borderColor: cor.borderHover } }),
          },
          "Composer.caixa",
        )}
      >
        {p.fila !== undefined && <ChipDaFila texto={p.fila} onRemover={p.onRemoverDaFila} />}
        <textarea
          testId="composer-texto"
          value={valor}
          placeholder={p.desabilitado ?? PLACEHOLDER}
          readOnly={bloqueado}
          minRows={1}
          maxRows={8}
          theme={{ caret: cor.focus, text: cor.text, textFaint: bloqueado ? cor.textDisabled : cor.textPlaceholder, textMuted: cor.textMuted }}
          onChange={(e) => mudar(e.value ?? "")}
          onSubmit={menu ? () => escolher(indiceAtivo) : enviar}
          onFocus={() => setFocado(true)}
          onBlur={() => setFocado(false)}
          style={estilo({ ...estiloDeTexto("chat"), minWidth: 0 }, "Composer.texto")}
        />
        {p.aviso && <AvisoDoComposer texto={p.aviso} />}
        <Linha e={{ alignItems: "center", gap: espaco[2] }} nome="Composer.barra">
          <ChipDoModelo modelo={p.modelo} modelos={p.modelos ?? [p.modelo]} onModelo={p.onModelo} apagado={bloqueado} />
          <Botao familia="semBorda" tamanho="sm" somenteIcone icone="paperclip" rotuloAcessivel="Anexar" dica="Anexar" desabilitado={bloqueado} onClick={p.onAnexar} />
          {p.metas && <BotaoDeMeta itens={p.metas} apagado={bloqueado} aberto={p.metaAbertaInicial === true} />}
          <Caixa e={{ flexGrow: 1 }} nome="Composer.espaco" />
          <Medidor percentual={p.contexto.percentual} rotulo={p.contexto.rotulo} apagado={bloqueado} />
          <BotaoDeEnvio modo={modo} onClick={p.piTrabalhando ? p.onParar : enviar} />
        </Linha>
      </div>
    </div>
  );
}

/** A altura do menu de `n` itens, para a galeria reservar o espaço acima da caixa. */
export const alturaDoMenu = (n: number) => 1 + 5 + 3 + 16 + 6 + n * MENU_ITEM + (n - 1) + 5 + 1;
export const ESPACO_ENTRE_MENU_E_CAIXA = espaco[2];
