// `bun run captura [id ...]`: renderiza cada seção da galeria fora da tela e grava um PNG em capturas/<id>.png.
// Sem argumentos fotografa todas; com ids, só essas. Cada seção roda num processo à parte (GALERIA_SECAO=<id>) no
// tamanho que ela declara em definirSecao (padrão 1200 x 800).
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { AppNoTerminal } from "./terminal";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const SAIDA = fileURLToPath(new URL("../capturas/", import.meta.url));

interface Item { id: string; titulo: string; largura: number; altura: number }

async function lista(): Promise<Item[]> {
  const p = Bun.spawn(["bun", "src/galeria/main.tsx"], { cwd: RAIZ, env: { ...process.env, GALERIA_LISTAR: "1" }, stdout: "pipe", stderr: "pipe" });
  const [saida, erro] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  if ((await p.exited) !== 0) throw new Error(`não consegui listar as seções:\n${erro || saida}`);
  return JSON.parse(saida.trim().split("\n").at(-1) ?? "[]") as Item[];
}

async function fotografa(item: Item) {
  // O pty assume 8 x 16 px por célula: arredonda para múltiplos disso.
  const largura = Math.ceil(item.largura / 8) * 8;
  const altura = Math.ceil(item.altura / 16) * 16;
  const app = new AppNoTerminal({ entry: "src/galeria/main.tsx", cwd: RAIZ, largura, altura, env: { GALERIA_SECAO: item.id } });
  try {
    await app.assentar(1000, 25000);
    await Bun.sleep(1200); // fontes, imagens e o tooltip abrem depois do primeiro quadro
    await app.assentar(1000, 25000);
    const { w, h } = app.png(`${SAIDA}${item.id}.png`);
    console.log(`${item.id.padEnd(22)} ${w}x${h}  ${app.quadros} quadros`);
  } catch (e) {
    console.error(`${item.id}: falhou.`, e instanceof Error ? e.message : e, app.texto.trim().slice(-600));
    process.exitCode = 1;
  } finally {
    await app.fechar();
  }
}

mkdirSync(SAIDA, { recursive: true });
const pedidos = process.argv.slice(2);
const todas = await lista();
const faltam = pedidos.filter((id) => !todas.some((s) => s.id === id));
if (faltam.length > 0) {
  console.error(`seção desconhecida: ${faltam.join(", ")}. Há: ${todas.map((s) => s.id).join(", ")}`);
  process.exit(1);
}
for (const item of todas.filter((s) => pedidos.length === 0 || pedidos.includes(s.id))) await fotografa(item);
