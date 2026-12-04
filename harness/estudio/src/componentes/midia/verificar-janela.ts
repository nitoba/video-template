// `bun src/componentes/midia/verificar-janela.ts`: a prova na janela de verdade (Wayland/X11) da demonstração ao vivo.
// Abre `demo.tsx` pelo `launch` do GPUIX, clica, arrasta e digita como uma pessoa e lê o que a demo grava em
// ESTUDIO_MEDIDAS: o player toca o render a ~30 fps sem perder quadro, o seek devolve o quadro exato (MD5 contra o
// ffmpeg), o painel transmite o site local, o clique encaminhado cai, o POST é barrado no modo captura e, ao fechar,
// não sobra ffmpeg, ffplay nem Chrome. Rouba o foco por alguns segundos e toca o som a 2% do volume.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "@gpuix/react/automation";
import { VIDEO_DA_PROVA } from "../../dados/midia";

const RAIZ = fileURLToPath(new URL("../../../", import.meta.url));
const dorme = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const falhas: string[] = [];
const confere = (ok: boolean, o_que: string) => {
  console.log(`${ok ? "ok    " : "FALHOU"} ${o_que}`);
  if (!ok) falhas.push(o_que);
};
const nota = (s: string) => console.log(`      ${s}`);

const dir = mkdtempSync(join(tmpdir(), "estudio-janela-"));
const arquivo = join(dir, "medidas.json");
const perfil = join(dir, "perfil");

type Medidas = any;
const ler = (): Medidas | null => {
  try {
    return JSON.parse(readFileSync(arquivo, "utf8"));
  } catch {
    return null;
  }
};
async function ate<T>(f: (m: Medidas) => T | false | null | undefined, ms = 8000): Promise<T | null> {
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    const m = ler();
    if (m) {
      const r = f(m);
      if (r) return r;
    }
    await dorme(60);
  }
  return null;
}
/** MD5 do quadro n pelo ffmpeg, no tamanho que o player entrega (960x540, BGRA). */
function md5DoQuadro(n: number): string {
  const r = spawnSync("ffmpeg", ["-v", "error", "-nostdin", "-i", VIDEO_DA_PROVA.caminho, "-an", "-vf", `select=eq(n\\,${n}),scale=960:540:flags=bilinear`, "-fps_mode", "passthrough", "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "bgra", "-"], { maxBuffer: 1 << 28 });
  return createHash("md5").update(r.stdout).digest("hex");
}
const pngDim = (b: Buffer) => ({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) });

const app = await launch({
  command: "bun",
  args: ["src/componentes/midia/demo.tsx"],
  cwd: RAIZ,
  env: { GPUIX_BACKGROUND: "1", ESTUDIO_MEDIDAS: arquivo, ESTUDIO_VOLUME: "2", ESTUDIO_PERFIL: perfil, ESTUDIO_MOVIMENTO_REDUZIDO: "1" },
} as never);
const t0 = performance.now();
try {
  await app.getByTestId("player-tocar").waitFor({ timeoutMs: 20000 });
  const pronto = await ate((m) => m.player?.estado === "pausado" && m.painel?.fase === "ao-vivo" && m.painel.qps > 0, 20000);
  nota(`janela, primeiro quadro e página no ar em ${Math.round(performance.now() - t0)} ms`);
  confere(!!pronto, "o player abriu o render e o painel abriu o site local");
  const leituraDoPlayer = () => app.getByTestId("player-leitura").textContent();

  // --- player: reprodução
  await app.getByTestId("player-tocar").click();
  await ate((m) => m.player.estado === "tocando" && m.player.exibidosNaReproducao > 10);
  await dorme(1200);
  const a = ler();
  await dorme(6000);
  const b = ler();
  const s = (b.t - a.t) / 1000;
  const fps = (b.player.pintados - a.player.pintados) / s;
  nota(`${b.player.pintados - a.player.pintados} quadros pintados em ${s.toFixed(2)} s; descartados ${b.player.descartados}, atrasados > 33 ms ${b.player.atrasados}, atraso máximo ${b.player.atrasoMaxMs.toFixed(1)} ms; áudio ${b.player.comAudio ? "junto" : "ausente"}, deslocamento áudio-vídeo ${Number.isNaN(b.player.offsetDoAudioMs) ? "n/d" : `${b.player.offsetDoAudioMs.toFixed(1)} ms`}; quadro ${b.player.quadro}`);
  confere(fps > 29.5 && fps < 30.5, `o player pinta ${fps.toFixed(2)} fps na janela (29,5 a 30,5)`);
  confere(b.player.descartados <= 2 && b.player.atrasados === 0, `no máximo 2 quadros descartados (a correção da deriva do áudio, ${b.player.descartados}) e nenhum atrasado mais de um período (${b.player.atrasados})`);
  confere(!b.player.comAudio || Math.abs(b.player.offsetDoAudioMs) < 40, `áudio e vídeo juntos: deslocamento ${b.player.offsetDoAudioMs?.toFixed?.(1)} ms (< 40)`);
  confere((await leituraDoPlayer()).includes("q"), `a leitura mostra tempo e quadro: ${JSON.stringify(await leituraDoPlayer())}`);
  await app.getByTestId("player-tocar").click();
  await ate((m) => m.player.estado === "pausado");

  // --- player: seek exato pela linha do tempo (clique) e por arrasto
  const linha = await app.getByTestId("linha-do-tempo").bounds();
  let md5Anterior = "";
  for (const f of [0.1, 0.6, 0.95, 0.4]) {
    const x = linha.x + linha.width * f;
    const ideal = Math.min(559, Math.floor(((x - linha.x) / linha.width) * 560));
    await app.mouse.click({ x, y: linha.y + linha.height / 2 });
    // O clique chega em pixel inteiro: o quadro pode diferir de 1 do ideal. O que se prova é que o quadro pintado é o quadro dito.
    const m = await ate((m) => m.player.md5DoUltimoSeek && m.player.md5DoUltimoSeek !== md5Anterior && m);
    const q = m?.player.quadroDoUltimoSeek as number | undefined;
    const ref = q === undefined ? "" : md5DoQuadro(q);
    md5Anterior = m?.player.md5DoUltimoSeek ?? "";
    confere(m !== null && q !== undefined && Math.abs(q - ideal) <= 1 && m.player.md5DoUltimoSeek === ref, `clicar a ${Math.round(f * 100)}% da linha busca o q${q} (ideal q${ideal}), idêntico ao ffmpeg (md5 ${m?.player.md5DoUltimoSeek?.slice(0, 8)} = ${ref.slice(0, 8)}), em ${m?.player.ultimoSeekMs?.toFixed(0)} ms`);
  }
  await app.mouse.drag({ x: linha.x + linha.width * 0.2, y: linha.y + linha.height / 2 }, { x: linha.x + linha.width * 0.7, y: linha.y + linha.height / 2 });
  const aposArrasto = await ate((m) => m.player.estado === "pausado" && m.player.quadro > 330 && m.player);
  confere(!!aposArrasto && Math.abs(aposArrasto.quadro - Math.floor(0.7 * 560)) <= 2, `arrastar na linha termina em q${aposArrasto?.quadro} (esperado ~q${Math.floor(0.7 * 560)})`);

  // --- player: passo, teclado
  const antes = ler().player.quadro;
  await app.getByTestId("player-proximo-quadro").click();
  await ate((m) => m.player.quadro === antes + 1);
  const dep = ler().player;
  confere(dep.quadro === antes + 1 && (await ate((m) => m.player.quadroDoUltimoSeek === antes + 1 && m.player.md5DoUltimoSeek === md5DoQuadro(antes + 1) && m) !== null), `o botão avança um quadro exato: q${antes} -> q${dep.quadro}, md5 igual ao ffmpeg`);
  await app.getByTestId("player").press("left");
  const voltou = await ate((m) => m.player.quadro === antes);
  confere(!!voltou, `a tecla ← (com o player em foco) volta um quadro: q${ler().player.quadro}`);

  // --- player: comentar
  await app.getByTestId("player-comentar").click();
  await dorme(300);
  confere((await app.getByText("Clique na imagem para comentar").count()) === 1, "o modo comentar mostra a dica e a moldura âmbar");
  const img = await app.getByTestId("player-imagem").bounds();
  await app.mouse.click({ x: img.x + img.width * 0.3, y: img.y + img.height * 0.4 });
  await dorme(400);
  confere((await app.getByTestId("player-ponto").count()) === 1 && (await app.getByTestId("thread-do-comentario").count()) === 1, "o clique na imagem prende o ponto e abre a thread do comentário novo");
  await app.getByTestId("thread-resposta").click();
  await app.getByTestId("thread-resposta").fill("O logo entra tarde");
  await app.getByTestId("thread-resposta").press("enter");
  await dorme(500);
  confere((await app.getByTestId("ponto-comentario-c3").count()) === 1, "enviar cria o comentário c3 e o ponto âmbar na linha do tempo");
  await app.getByTestId("ponto-comentario-c1").click();
  const c1 = await ate((m) => m.player.quadro === 126 && m.player);
  await dorme(300);
  confere(!!c1 && (await app.getByText("Video.tsx:142").count()) >= 1, "clicar o ponto do comentário 1 leva ao q126 e abre a thread com o alvo Video.tsx:142");
  await app.getByTestId("player").press("escape");
  await dorme(300);
  confere((await app.getByTestId("thread-do-comentario").count()) === 0, "Esc fecha a thread");

  // --- painel: clique encaminhado
  const pag = await app.getByTestId("painel-pagina").bounds();
  const m0 = ler();
  confere(m0.painel.qps >= 50, `o painel recebe ${m0.painel.qps} quadros por segundo da página`);
  const n0 = m0.painel.pagina.cliques.length;
  await app.mouse.click({ x: pag.x + pag.width * 0.5, y: pag.y + pag.height * 0.5 });
  const clicado = await ate((m) => m.painel.pagina?.cliques.length > n0 && m.painel.pagina.cliques.at(-1));
  confere(!!clicado && Math.abs(clicado.x - 720) <= 2 && Math.abs(clicado.y - 450) <= 2, `o clique no centro do painel caiu em (${clicado?.x}, ${clicado?.y}) da página 1440x900 (esperado 720, 450)`);

  // --- painel: modo captura barra o POST
  const alvos = ler().painel.pagina.alvos;
  const naPagina = (p: { x: number; y: number }) => ({ x: pag.x + (p.x / 1440) * pag.width, y: pag.y + (p.y / 900) * pag.height });
  const posts0 = ler().servidor.POST;
  await app.mouse.click(naPagina(alvos.salvar));
  const barrado = await ate((m) => m.painel.pagina?.res.salvar && m.painel.pagina.res.salvar);
  await dorme(500);
  confere(String(barrado).startsWith("erro") && ler().servidor.POST === posts0, `com o modo captura ligado o POST de "Salvar" não chega ao servidor (página viu "${barrado}", POST no servidor ${posts0} -> ${ler().servidor.POST})`);
  confere((await app.getByText("Bloqueado: POST /api/salvar").count()) >= 1, "a linha 'Bloqueado: POST /api/salvar' aparece no painel");
  confere(ler().painel.totalDeBloqueios >= 1, `o registro de bloqueios tem ${ler().painel.totalDeBloqueios} linha(s)`);

  // --- painel: texto e teclas encaminhados
  await app.mouse.click(naPagina(alvos.campo));
  await ate((m) => m.painel.pagina?.foco === "campo");
  for (const k of ["a", "b", "backspace", "c", "space", "d"]) await app.getByTestId("painel-pagina").press(k);
  const texto = await ate((m) => m.painel.pagina?.texto.length >= 4 && m.painel.pagina.texto);
  confere(texto === "ac d", `as teclas chegam ao campo da página: ${JSON.stringify(texto)} (esperado "ac d")`);

  // --- painel: modo captura desligado deixa o POST passar
  await app.getByTestId("painel-selo-captura").click();
  await ate((m) => m.painel.modoCaptura === false);
  await dorme(300);
  const posts1 = ler().servidor.POST;
  await app.mouse.click(naPagina(ler().painel.pagina.alvos.salvar));
  await ate((m) => m.servidor.POST > posts1);
  confere(ler().servidor.POST === posts1 + 1, `desligado o modo captura, o POST chega ao servidor (${posts1} -> ${ler().servidor.POST})`);
  await app.getByTestId("painel-selo-captura").click();
  await ate((m) => m.painel.modoCaptura === true);

  // --- painel: capturas 2x e o véu
  await app.getByTestId("demo-capturar").click();
  const veu = await ate((m) => m.painel.capturando && m.painel.capturando);
  await dorme(200);
  confere(!!veu && (await app.getByText("pi capturando").count()) >= 1, `o véu "pi capturando ${veu?.atual} de ${veu?.total}" aparece sobre a página`);
  await app.getByTestId("painel-parar-captura").click();
  await ate((m) => m.painel.capturando === null, 6000);
  const paradas = ler().painel.capturas;
  confere(paradas < 3, `Parar captura interrompe antes de terminar (${paradas} de 3 capturas saíram)`);
  await app.getByTestId("demo-capturar").click();
  await ate((m) => m.painel.capturando === null && m.painel.capturas >= 3, 15000);
  const saida = await app.getByTestId("demo-saida-captura").textContent();
  const pasta = saida.match(/em (\S+)$/)?.[1];
  const png = pasta && existsSync(join(pasta, "tela-1.png")) ? readFileSync(join(pasta, "tela-1.png")) : null;
  const d = png ? pngDim(png) : null;
  confere(!!d && d.w === 2880 && d.h === 1800, `a captura gravada tem ${d?.w}x${d?.h} (2x de 1440x900)`);
  if (pasta) rmSync(pasta, { recursive: true, force: true });
} catch (e) {
  falhas.push(e instanceof Error ? (e.stack ?? e.message) : String(e));
  console.log("ERRO", e instanceof Error ? e.stack : e);
} finally {
  await app.close();
}

// --- nada fica para trás
await dorme(1500);
const vivos = spawnSync("pgrep", ["-af", `prova-direcao.mp4|estudio-audio-|${perfil}`], { encoding: "utf8" }).stdout.split("\n").filter((l) => l && !l.includes("pgrep") && !l.includes("verificar-janela"));
confere(vivos.length === 0, `depois de fechar a janela não resta ffmpeg, ffplay nem Chrome desta demonstração${vivos.length ? `: ${vivos.join(" | ")}` : ""}`);
const wavs = readdirSync(tmpdir()).filter((f) => f.startsWith("estudio-audio-") && f.endsWith(".wav"));
confere(wavs.length === 0, `nenhum WAV temporário do áudio ficou em ${tmpdir()}${wavs.length ? `: ${wavs.join(", ")}` : ""}`);
rmSync(dir, { recursive: true, force: true });
console.log(falhas.length === 0 ? "janela fechada, tudo certo" : `${falhas.length} falha(s)`);
process.exit(falhas.length === 0 ? 0 : 1);
