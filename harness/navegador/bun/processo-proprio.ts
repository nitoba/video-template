// O navegador próprio do terminal (bun harness/navegador/bun/processo-proprio.ts): um Chrome headless, com o mesmo bloqueio de
// escrita e o mesmo perfil persistente do painel do Estúdio, exposto no protocolo de ../servidor.ts. Quem o abre é `../proprio.ts`.
// Escreve UMA linha no stdout, {"endereco","token"}, e fica até: a operação `encerrar`, o fim do stdin (o pi morreu), SIGTERM ou SIGINT.
// Sempre fecha o Chrome pelo `Browser.close` e espera ele sumir: é o que grava cookie e localStorage no perfil.
import { criarFonteDeNavegador } from "../fonte";
import { ErroDoNavegadorDeCaptura } from "../protocolo";
import { localizarChrome, perfilPadrao } from "../chrome";
import { servirNavegador } from "../servidor";
import { ErroDoNavegador, NavegadorDoProduto } from "./navegador";

let nav: NavegadorDoProduto | null = null;
let abrindo: Promise<void> | null = null;
let encerrando: Promise<void> | null = null;

const emErro = (e: unknown): ErroDoNavegadorDeCaptura => {
  if (e instanceof ErroDoNavegadorDeCaptura) return e;
  if (e instanceof ErroDoNavegador) {
    const codigo = e.tipo === "servidor-fora" ? "servidor-fora" : e.tipo === "navegador-ausente" ? "navegador-ausente" : e.tipo === "travou" ? "travou" : "erro";
    return new ErroDoNavegadorDeCaptura(codigo, e.message);
  }
  return new ErroDoNavegadorDeCaptura("erro", e instanceof Error ? e.message : String(e));
};

const fonte = criarFonteDeNavegador({
  origem: "proprio",
  pagina: () => nav,
  // Sem página ainda: o primeiro `abrir` sobe o Chrome já no endereço, com o bloqueio ligado desde o primeiro pedido.
  abrir: async (url) => {
    abrindo ??= (async () => {
      if (!localizarChrome()) throw new ErroDoNavegadorDeCaptura("navegador-ausente", "O navegador de captura não está instalado.");
      nav = await NavegadorDoProduto.abrir({ url, perfil: perfilPadrao(), modoCaptura: true }).catch((e) => {
        throw emErro(e);
      });
    })().finally(() => (abrindo = null));
    await abrindo;
  },
  // responde antes de sair: o fechamento derruba o servidor, e a resposta ainda tem de chegar
  encerrar: async () => void setTimeout(() => void sair(), 50),
});

const servidor = await servirNavegador(fonte);

async function fechar(): Promise<void> {
  const n = nav;
  nav = null;
  await n?.fechar().catch(() => {});
  await servidor.parar().catch(() => {});
}

function sair(): Promise<void> {
  encerrando ??= fechar().finally(() => process.exit(0));
  return encerrando;
}

process.on("SIGTERM", () => void sair());
process.on("SIGINT", () => void sair());
process.stdin.on("end", () => void sair());
process.stdin.on("close", () => void sair());
process.stdin.resume();

process.stdout.write(`${JSON.stringify({ endereco: servidor.endereco, token: servidor.token })}\n`);
