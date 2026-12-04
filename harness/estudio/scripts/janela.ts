// `bun run janela`: abre a galeria numa janela de verdade (Wayland/X11), confere que renderiza e responde e fecha.
// É a prova que a captura fora da tela não dá: a janela real, o clique, o teclado, o hover e o fechamento limpo.
// A janela rouba o foco por alguns segundos (no Linux o GPUIX ignora `focus: false`).
import { launch } from "@gpuix/react/automation";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const falhas: string[] = [];
const confere = (ok: boolean, o_que: string) => {
  console.log(`${ok ? "ok    " : "FALHOU"} ${o_que}`);
  if (!ok) falhas.push(o_que);
};

const t0 = performance.now();
const app = await launch({ command: "bun", args: ["src/galeria/main.tsx"], cwd: RAIZ, env: { GPUIX_BACKGROUND: "1" } } as never);
try {
  await app.getByTestId("secao-cor").waitFor();
  await Bun.sleep(1500);
  console.log(`janela pronta em ${Math.round(performance.now() - t0)} ms`);

  const lateral = await app.getByTestId("secao-botao").bounds();
  confere(lateral.width > 100 && lateral.height > 20, `a lateral desenhou os itens (secao-botao ${lateral.width}x${lateral.height})`);
  confere((await app.getByText("Cor").count()) >= 1, "a primeira seção (Cor) está na tela");

  await app.getByTestId("secao-botao").click();
  await Bun.sleep(700);
  confere((await app.getByText("Regras de interação").count()) === 1, "clicar na lateral abre a seção Botão");

  const aprovar = app.getByText("Aprovar (0)");
  await aprovar.click();
  await Bun.sleep(400);
  confere((await app.getByText("Aprovar (1)").count()) === 1, "o Botão responde ao clique (Aprovar (0) vira (1))");

  await app.getByTestId("secao-interruptor").click();
  await Bun.sleep(600);
  const chave = app.getByTestId("interruptor-vivo");
  const antes = await chave.bounds();
  await chave.click();
  await Bun.sleep(500);
  confere((await app.getByText("desligado").count()) >= 1, "o Interruptor desliga ao clique");
  confere(antes.width === 36, "o Interruptor tem 36 px de largura");

  await app.getByTestId("secao-campos").click();
  await Bun.sleep(700);
  const campo = app.getByTestId("campo-vivo");
  await campo.click();
  await campo.fill("ação, coração, Ãé");
  await campo.press("enter");
  await Bun.sleep(500);
  const enviado = await app.getByTestId("eco-enviado").textContent();
  confere(enviado.includes("enviado: ação, coração, Ãé"), `o campo aceita acentos e envia com Enter (eco: ${JSON.stringify(enviado)})`);

  await app.getByTestId("secao-tooltip").click();
  await Bun.sleep(700);
  const gatilho = app.getByTestId("botao-com-dica");
  const g = await gatilho.bounds();
  await gatilho.hover();
  await Bun.sleep(900);
  const dica = await app.getByText("Painel do vídeo").bounds();
  const centro = (b: { x: number; width: number }) => b.x + b.width / 2;
  confere(Math.abs(centro(dica) - centro(g)) < 10, `o tooltip abre centrado no gatilho (diferença ${Math.round(centro(dica) - centro(g))} px)`);

  await app.getByTestId("secao-dialogo").click();
  await Bun.sleep(700);
  await app.getByTestId("abrir-dialogo").click();
  await Bun.sleep(700);
  confere((await app.getByText("Criar vídeo").count()) >= 1, "o Diálogo abre");
} catch (e) {
  falhas.push(e instanceof Error ? e.message : String(e));
  console.log("ERRO", e instanceof Error ? e.message : e);
} finally {
  await app.close();
}
console.log(falhas.length === 0 ? "janela fechada, tudo certo" : `${falhas.length} falha(s)`);
process.exit(falhas.length === 0 ? 0 : 1);
