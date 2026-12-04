// Um site local para provar o painel do produto sem tocar num servidor de verdade (Bun.serve numa porta livre).
// A página anima (contador de quadros por requestAnimationFrame), tem campo de texto, uma área que registra cliques e
// botões que escrevem (fetch POST, XHR PUT, sendBeacon e um formulário POST com navegação). O servidor conta o que
// chega, por método: é como se prova que o modo captura segura a escrita antes de ela sair do navegador.
// Só roda no Bun. Cores em rgb(): hex fica no tema do Estúdio.

export interface ContagemDoSite {
  GET: number;
  POST: number;
  PUT: number;
  /** Tudo que não é GET, HEAD ou OPTIONS. */
  escritas: number;
  /** Rotas pedidas, em ordem, como "POST /api/salvar". */
  pedidos: string[];
}

const PAGINA = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Produto de teste</title>
<style>
 html,body{margin:0;width:100%;height:100%;overflow:hidden;background:rgb(244,245,247);color:rgb(30,34,40);font:16px system-ui,sans-serif}
 #topo{height:56px;background:rgb(224,90,40);color:white;display:flex;align-items:center;padding:0 24px;font:600 20px system-ui}
 #quadro{position:absolute;right:24px;top:72px;font:700 48px monospace;color:rgb(224,90,40)}
 #area{position:absolute;left:24px;top:84px;width:420px;height:260px;background:white;border:2px solid rgb(200,204,210);border-radius:8px;padding:16px;box-sizing:border-box}
 #area b{display:block;margin-bottom:8px}
 #marca{position:absolute;width:20px;height:20px;margin:-10px 0 0 -10px;border:3px solid rgb(220,40,70);border-radius:50%;display:none;pointer-events:none}
 input{font:16px system-ui}
 .acoes{position:absolute;left:24px;top:370px;display:flex;gap:12px;flex-wrap:wrap;width:820px}
 .acoes input[type=button],.acoes input[type=submit]{padding:10px 16px;border:1px solid rgb(120,124,130);border-radius:6px;background:white}
 #campo{position:absolute;left:24px;bottom:48px;width:520px;padding:10px 14px;border:3px solid rgb(40,120,200);border-radius:8px}
 #leitura{position:absolute;right:24px;bottom:48px;font:14px monospace;white-space:pre;text-align:right}
 .linha{height:34px;border-bottom:1px solid rgb(230,232,236);display:flex;align-items:center;font-size:14px}
</style></head><body>
<div id="topo">Produto de teste · operações</div>
<div id="quadro">0</div>
<div id="area"><b>Área de cliques</b>
 <div class="linha">#60096 · Cópia e cola · alerta</div><div class="linha">#60090 · Outra propriedade</div><div class="linha">#60085 · Situação encontrada</div></div>
<div id="marca"></div>
<div class="acoes">
 <input type="button" id="salvar" value="Salvar (fetch POST)">
 <input type="button" id="ping" value="Ping (sendBeacon)">
 <input type="button" id="outros" value="Atualizar (XHR PUT)">
 <input type="button" id="lista" value="Carregar lista (fetch GET)">
 <form method="POST" action="/api/form" style="display:inline"><input id="enviar-form" type="submit" value="Enviar formulário (POST)"></form>
 <a id="login" href="/login" style="align-self:center">Entrar</a>
</div>
<input id="campo" placeholder="campo da página">
<div id="leitura"></div>
<script>
 window.__raf = 0; window.__cliques = []; window.__res = {};
 const q = document.getElementById('quadro'), m = document.getElementById('marca'), c = document.getElementById('campo'), l = document.getElementById('leitura');
 (function tick(){ window.__raf++; q.textContent = window.__raf; requestAnimationFrame(tick); })();
 localStorage.setItem('produto-de-teste', 'aberto');
 addEventListener('mousedown', e => { window.__cliques.push({x: e.clientX, y: e.clientY, alvo: e.target.id || e.target.tagName});
   m.style.display = 'block'; m.style.left = e.clientX + 'px'; m.style.top = e.clientY + 'px';
   l.textContent = 'último clique: ' + e.clientX + ',' + e.clientY + ' em ' + (e.target.id || e.target.tagName) + '\\ncliques: ' + window.__cliques.length; });
 const ok = (k) => (r) => { window.__res[k] = 'ok ' + r.status; }, erro = (k) => (e) => { window.__res[k] = 'erro ' + e.message; };
 document.getElementById('salvar').onclick = () => fetch('/api/salvar', {method:'POST', body:'x'}).then(ok('salvar'), erro('salvar'));
 document.getElementById('ping').onclick = () => { window.__res.ping = 'beacon ' + navigator.sendBeacon('/api/ping', 'x'); };
 document.getElementById('outros').onclick = () => { const x = new XMLHttpRequest(); x.open('PUT', '/api/atualizar'); x.onload = () => window.__res.xhr = 'ok ' + x.status; x.onerror = () => window.__res.xhr = 'erro'; x.send('x'); };
 document.getElementById('lista').onclick = () => fetch('/api/lista').then(ok('lista'), erro('lista'));
 window.__estado = () => ({ cliques: window.__cliques, texto: c.value, foco: document.activeElement && document.activeElement.id, res: window.__res, local: localStorage.getItem('produto-de-teste'), cookie: document.cookie, raf: window.__raf });
</script></body></html>`;

const LOGIN = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Entrar</title>
<style>body{margin:0;font:16px system-ui;background:rgb(244,245,247);display:flex;align-items:center;justify-content:center;height:100vh}
form{background:white;padding:32px;border-radius:10px;width:320px;display:flex;flex-direction:column;gap:12px;border:1px solid rgb(200,204,210)}
input{font:16px system-ui;padding:10px}</style></head>
<body><form><b>Verificação em duas etapas</b><span>Digite o código do aplicativo.</span>
<input name="otp" autocomplete="one-time-code" placeholder="000000"><input type="button" value="Confirmar"></form></body></html>`;

export interface SiteDeTeste {
  url: string;
  porta: number;
  contagem: ContagemDoSite;
  parar: () => void;
}

export function servirSiteDeTeste(): SiteDeTeste {
  const contagem: ContagemDoSite = { GET: 0, POST: 0, PUT: 0, escritas: 0, pedidos: [] };
  const servidor = Bun.serve({
    port: 0,
    async fetch(req) {
      const u = new URL(req.url);
      const metodo = req.method.toUpperCase();
      if (u.pathname !== "/favicon.ico") {
        if (metodo === "GET") contagem.GET++;
        else if (metodo === "POST") contagem.POST++;
        else if (metodo === "PUT") contagem.PUT++;
        if (!["GET", "HEAD", "OPTIONS"].includes(metodo)) contagem.escritas++;
        contagem.pedidos.push(`${metodo} ${u.pathname}`);
      }
      if (u.pathname === "/login") return new Response(LOGIN, { headers: { "content-type": "text/html; charset=utf-8" } });
      if (u.pathname.startsWith("/api/")) {
        if (u.pathname === "/api/form") return new Response("<!doctype html><title>Formulário recebido</title><h1>Formulário recebido</h1>", { headers: { "content-type": "text/html; charset=utf-8" } });
        return Response.json({ ok: true, rota: u.pathname });
      }
      return new Response(PAGINA, { headers: { "content-type": "text/html; charset=utf-8", "set-cookie": "produto-de-teste=1; Path=/; Max-Age=3600" } });
    },
  });
  return { url: `http://localhost:${servidor.port}/`, porta: servidor.port!, contagem, parar: () => void servidor.stop(true) };
}
