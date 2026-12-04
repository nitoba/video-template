// Valores que o design usa e que não estão em tokens.json. Escritos à mão, medidos nos
// quadros de referência (docs/harness/referencias/fundacoes_interacao.png). Se o dono mover isso para o Pencil,
// passam a vir de tokens.ts e este arquivo some.

/** Anel de foco por teclado: 2 px, cor `focus`, afastado 2 px da borda (fundacoes_interacao). */
export const anelDeFoco = { largura: 2, afastamento: 2 } as const;

/** Alturas de controle: botão, campo, select e segmentado `md` têm 36; `sm`, 28. */
export const alturaDeControle = { md: 36, sm: 28 } as const;
