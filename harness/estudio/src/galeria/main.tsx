// Abre a galeria. `bun run galeria`. Variáveis: GALERIA_SECAO=<id> (só uma seção, sem lateral) e
// GALERIA_LISTAR=1 (imprime as seções em JSON e sai: é como `bun run captura` descobre o que fotografar).
import { iniciar } from "../gpuix/raiz";
import { descobrirSecoes } from "./descoberta";
import { TAMANHO_PADRAO_DA_CAPTURA } from "./secao";
import { Galeria } from "./app";

const secoes = await descobrirSecoes();

if (process.env.GALERIA_LISTAR === "1") {
  const lista = secoes.map((s) => ({
    id: s.id,
    titulo: s.titulo,
    largura: s.largura ?? TAMANHO_PADRAO_DA_CAPTURA.largura,
    altura: s.altura ?? TAMANHO_PADRAO_DA_CAPTURA.altura,
  }));
  console.log(JSON.stringify(lista));
  process.exit(0);
}

iniciar(<Galeria secoes={secoes} somente={process.env.GALERIA_SECAO} />, { title: "Estúdio · galeria", width: 1440, height: 900 });
