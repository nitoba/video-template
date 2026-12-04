// O contrato de uma seção da galeria. Cada arquivo de src/galeria/secoes/*.tsx exporta por padrão uma seção
// (ou uma lista delas) feita com `definirSecao`. A galeria descobre os arquivos na partida: quem cria um
// componente novo só acrescenta um arquivo lá, sem editar nenhum arquivo compartilhado.
import type { ReactNode } from "react";

export interface Secao {
  /** Identificador estável em kebab-case, único na galeria. É o nome do PNG da captura. */
  id: string;
  titulo: string;
  /** Texto curto abaixo do título: para que serve e a regra principal. */
  descricao?: string;
  /** Agrupa na lateral: "Fundações", "Primitivas", "Chat"... Seções sem grupo caem em "Outras". */
  grupo?: string;
  /** Posição na lateral dentro do grupo (menor primeiro). Padrão 100; empate vai pelo nome do arquivo. */
  ordem?: number;
  /** Tamanho da captura em px (múltiplos de 16 na altura e de 8 na largura). Padrão 1200 x 800. */
  largura?: number;
  altura?: number;
  Conteudo: () => ReactNode;
}

export const definirSecao = (s: Secao): Secao => s;

export const GRUPO_PADRAO = "Outras";
export const TAMANHO_PADRAO_DA_CAPTURA = { largura: 1200, altura: 800 } as const;
