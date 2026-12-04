// `bun src/componentes/midia/verificar-navegador.ts`: prova o navegador do painel com um site local (nunca um servidor
// de verdade): transmite quadros, o clique chega, o texto chega com acentos, o modo captura barra a escrita, a captura
// sai em 2x, o perfil persiste, um navegador morto é detectado e nada fica de processo para trás.
// Cada checagem imprime o que mediu. Sai com 1 se alguma falhar.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ErroDoNavegador, NavegadorDoProduto, pidPrincipalDoChrome, processosDoChrome } from "../../../../navegador/bun/navegador";
import { servirSiteDeTeste } from "./site-de-teste";
import { localizarChrome } from "../../../../navegador/chrome";

const dorme = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const falhas: string[] = [];
const confere = (ok: boolean, o_que: string) => {
  console.log(`${ok ? "ok    " : "FALHOU"} ${o_que}`);
  if (!ok) falhas.push(o_que);
};
async function ate(cond: () => Promise<boolean> | boolean, ms = 5000): Promise<boolean> {
  const t0 = performance.now();
  while (performance.now() - t0 < ms) {
    if (await cond()) return true;
    await dorme(25);
  }
  return false;
}

const perfil = mkdtempSync(join(tmpdir(), "estudio-perfil-"));
const site = servirSiteDeTeste();
const pngDim = (b: Buffer) => ({ w: b.readUInt32BE(16), h: b.readUInt32BE(20) });
const abrir = (extra: Partial<Parameters<typeof NavegadorDoProduto.abrir>[0]> = {}) => {
  const jpegs = { n: 0, bytes: 0 };
  const bloqueios: string[] = [];
  const travou: string[] = [];
  return NavegadorDoProduto.abrir({ url: site.url, perfil, aoQuadro: (j) => void (jpegs.n++, (jpegs.bytes += j.length)), aoBloquear: (b) => bloqueios.push(`${b.metodo} ${b.caminho}`), aoTravar: (m) => travou.push(m), ...extra }).then((n) => ({ n, jpegs, bloqueios, travou }));
};
const centroDe = (n: NavegadorDoProduto, seletor: string) => n.avaliar<{ x: number; y: number }>(`(() => { const r = document.querySelector(${JSON.stringify(seletor)}).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
const estado = (n: NavegadorDoProduto) => n.avaliar<{ cliques: { x: number; y: number; alvo: string }[]; texto: string; foco: string; res: Record<string, string>; local: string; cookie: string; raf: number }>("window.__estado()");

try {
  // 1. transmissão
  {
    const t0 = performance.now();
    const { n, jpegs } = await abrir();
    console.log(`      abriu em ${Math.round(performance.now() - t0)} ms (sondagem, Chrome, 2x, Fetch, screencast)`);
    await dorme(1500);
    const n0 = jpegs.n;
    const b0 = jpegs.bytes;
    const raf0 = (await estado(n)).raf;
    const t1 = performance.now();
    await dorme(5000);
    const s = (performance.now() - t1) / 1000;
    const raf1 = (await estado(n)).raf;
    const fps = (jpegs.n - n0) / s;
    console.log(`      ${jpegs.n - n0} quadros em ${s.toFixed(2)} s = ${fps.toFixed(1)} fps, ${(((jpegs.bytes - b0) / (jpegs.n - n0)) / 1024).toFixed(1)} KB por quadro; a página fez ${((raf1 - raf0) / s).toFixed(1)} rAF/s`);
    confere(fps > 50, `a página chega ao painel a ${fps.toFixed(1)} fps (> 50)`);

    // 2. clique
    const alvo = await centroDe(n, "#area");
    await n.clicar(alvo.x, alvo.y);
    await ate(async () => (await estado(n)).cliques.length > 0);
    const e = await estado(n);
    const c = e.cliques.at(-1);
    confere(!!c && Math.abs(c.x - alvo.x) <= 1 && Math.abs(c.y - alvo.y) <= 1, `o clique caiu em (${c?.x}, ${c?.y}) para o alvo (${alvo.x.toFixed(1)}, ${alvo.y.toFixed(1)}), alvo ${c?.alvo}`);

    // 3. texto e teclas
    const campo = await centroDe(n, "#campo");
    await n.clicar(campo.x, campo.y);
    await ate(async () => (await estado(n)).foco === "campo");
    await n.digitar("ação, coração, Ãé ü");
    let v = (await estado(n)).texto;
    confere(v === "ação, coração, Ãé ü", `o texto com acentos chega igual: ${JSON.stringify(v)}`);
    await n.tecla("backspace");
    await n.tecla("a", "A");
    await n.tecla("space");
    await n.tecla("enter");
    v = (await estado(n)).texto;
    confere(v === "ação, coração, Ãé A ", `Backspace apaga o ü, "A" e Espaço entram: ${JSON.stringify(v)}`);

    // 4. modo captura: bloqueia escrita
    const antes = { ...site.contagem, pedidos: [...site.contagem.pedidos] };
    confere(n.modoCaptura, "o modo captura começa ligado");
    for (const id of ["#salvar", "#ping", "#outros", "#lista"]) {
      const p = await centroDe(n, id);
      await n.clicar(p.x, p.y);
      await dorme(350);
    }
    const r = (await estado(n)).res;
    confere(site.contagem.POST === antes.POST && site.contagem.PUT === antes.PUT && site.contagem.escritas === antes.escritas, `fetch POST, sendBeacon e XHR PUT: 0 chegaram ao servidor (escritas ${antes.escritas} -> ${site.contagem.escritas})`);
    confere(String(r.salvar).startsWith("erro") && String(r.lista).startsWith("ok"), `a página viu salvar=${r.salvar} e lista=${r.lista} (GET passa)`);
    confere(site.contagem.GET === antes.GET + 1, `o GET passou: ${site.contagem.GET - antes.GET} no servidor`);
    // formulário com navegação
    const f = await centroDe(n, "#enviar-form");
    await n.clicar(f.x, f.y);
    await dorme(600);
    confere(site.contagem.escritas === antes.escritas, `o POST de formulário com navegação também foi barrado (escritas ${site.contagem.escritas})`);
    console.log(`      bloqueios registrados: ${n.bloqueios.map((b) => `${b.metodo} ${b.caminho}`).join(", ")}`);
    confere(n.bloqueios.length >= 4, `o registro de bloqueios tem ${n.bloqueios.length} linhas (>= 4: salvar, ping, atualizar, formulário)`);

    // modo captura desligado: a escrita passa
    await n.navegar(site.url);
    await ate(async () => (await n.avaliar<boolean>("!!document.getElementById('salvar')")));
    await dorme(300);
    await n.definirModoCaptura(false);
    const posts0 = site.contagem.POST;
    const s2 = await centroDe(n, "#salvar");
    await n.clicar(s2.x, s2.y);
    await ate(() => site.contagem.POST > posts0, 3000);
    confere(site.contagem.POST === posts0 + 1, "com o modo captura desligado o POST chega ao servidor");
    await n.definirModoCaptura(true);

    // 5. captura em 2x
    const t2 = performance.now();
    const png = await n.capturar();
    const d = pngDim(png);
    console.log(`      captura em ${Math.round(performance.now() - t2)} ms, ${(png.length / 1024).toFixed(0)} KB`);
    confere(d.w === 2880 && d.h === 1800, `a captura sai em 2x: ${d.w}x${d.h}`);

    // 6. 2FA
    confere(!(await n.pedeCodigo()), "a página principal não pede código");
    await n.navegar(`${site.url}login`);
    confere(await ate(() => n.pedeCodigo()), "a página de login pede código (2FA detectado pelo campo one-time-code)");

    // persistência: localStorage e cookie escritos agora, fechar direito, abrir outro Chrome
    await n.navegar(site.url);
    await ate(async () => (await estado(n)).local === "aberto");
    await n.avaliar("(localStorage.setItem('marca-persistente','sim'), document.cookie='marca-cookie=1; path=/; max-age=3600', 1)");
    const t3 = performance.now();
    await n.fechar();
    console.log(`      fechou em ${Math.round(performance.now() - t3)} ms`);
    confere(processosDoChrome().length === 0, "depois de fechar não resta processo do Chrome");
  }
  await dorme(150);
  {
    const { n } = await abrir();
    await ate(async () => (await estado(n)).local === "aberto");
    const l = await n.avaliar<string | null>("localStorage.getItem('marca-persistente')");
    const ck = await n.avaliar<string>("document.cookie");
    confere(l === "sim" && ck.includes("marca-cookie=1"), `o perfil persiste: localStorage=${l}, cookie "${ck}"`);

    const pid = pidPrincipalDoChrome();
    confere(pid !== null, `achei o processo principal do Chrome (pid ${pid})`);
    await n.fechar();
  }
  await dorme(150);
  // 7. navegador morto
  {
    const { n, travou } = await abrir();
    const pid = pidPrincipalDoChrome();
    const t0 = performance.now();
    if (pid) process.kill(pid, "SIGKILL");
    const viu = await ate(() => travou.length > 0, 8000);
    confere(viu, `um Chrome morto à força é detectado em ${Math.round(performance.now() - t0)} ms: "${travou[0] ?? ""}"`);
    confere(n.estaTravado, "o navegador marca o estado como travado");
    await n.fechar();
    await dorme(200);
    confere(processosDoChrome().length === 0, "depois do travamento e do fechar não resta processo");
  }
  // 8. servidor fora e navegador ausente
  {
    const livre = Bun.serve({ port: 0, fetch: () => new Response("x") });
    const porta = livre.port;
    livre.stop(true);
    await dorme(100);
    const t0 = performance.now();
    const erro = await NavegadorDoProduto.abrir({ url: `localhost:${porta}`, perfil, aoQuadro: () => {} }).catch((e) => e);
    confere(erro instanceof ErroDoNavegador && erro.tipo === "servidor-fora", `servidor fora vira ErroDoNavegador(servidor-fora) em ${Math.round(performance.now() - t0)} ms: "${erro?.message}"`);
    const ausente = localizarChrome("/nao/existe", { ESTUDIO_CHROME: "/nao/existe/chrome" });
    confere(ausente === null, "sem o executável o localizador devolve null (navegador ausente)");
    confere(processosDoChrome().length === 0, "nenhum Chrome aberto por estes dois estados de erro");
  }
} catch (e) {
  falhas.push(e instanceof Error ? (e.stack ?? e.message) : String(e));
  console.log("ERRO", e instanceof Error ? e.stack : e);
} finally {
  site.parar();
  await dorme(200);
  rmSync(perfil, { recursive: true, force: true });
}
console.log(falhas.length === 0 ? "tudo certo" : `${falhas.length} falha(s)`);
process.exit(falhas.length === 0 ? 0 : 1);
