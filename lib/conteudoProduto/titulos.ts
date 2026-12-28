/**
 * Contagem e limite dos dois títulos (EDI-158, FR-018).
 *
 * Mora fora do componente porque é regra, não desenho: o painel mostra o que
 * estas funções dizem, e são elas que têm teste.
 *
 * Contar em caracteres e não em bytes importa de verdade aqui. "Suporte de
 * Headset Preto Fosco" tem acentos, e cada um ocupa dois bytes em UTF-8 — contar
 * bytes recusaria títulos que o marketplace aceita.
 */

import { LIMITE_TITULO_CURTO, LIMITE_TITULO_LONGO } from "./tipos";

export type TipoTitulo = "curto" | "longo";

export const LIMITE_POR_TIPO: Record<TipoTitulo, number> = {
  curto: LIMITE_TITULO_CURTO,
  longo: LIMITE_TITULO_LONGO,
};

export const MARKETPLACE_POR_TIPO: Record<TipoTitulo, string> = {
  curto: "Mercado Livre",
  longo: "Shopee",
};

export interface ContagemTitulo {
  /** Caracteres de verdade, como o vendedor vê — emoji e acento contam 1. */
  caracteres: number;
  limite: number;
  /** `true` quando passou do limite do marketplace. */
  estourou: boolean;
  /** Quanto ainda cabe; negativo quando estourou. */
  restante: number;
  /** O que aparece ao lado do campo, ex.: "44/60". */
  rotulo: string;
}

/**
 * `[...texto]` em vez de `texto.length` para contar por ponto de código: um
 * emoji fora do plano básico conta 2 em `.length`, mas é um caractere só para
 * quem está escrevendo.
 */
export function contarCaracteres(texto: string): number {
  return [...texto].length;
}

export function contarTitulo(texto: string, tipo: TipoTitulo): ContagemTitulo {
  const limite = LIMITE_POR_TIPO[tipo];
  const caracteres = contarCaracteres(texto);

  return {
    caracteres,
    limite,
    estourou: caracteres > limite,
    restante: limite - caracteres,
    rotulo: `${caracteres}/${limite}`,
  };
}

/**
 * O texto que o painel mostra, nunca mais longo que o limite (FR-018).
 *
 * Cortar sem avisar seria pior que mostrar o excesso, então quem corta aqui
 * anda junto com `contarTitulo(...).estourou`, que é o que acende o aviso.
 */
export function recortarParaLimite(texto: string, tipo: TipoTitulo): string {
  const limite = LIMITE_POR_TIPO[tipo];
  const caracteres = [...texto];

  return caracteres.length <= limite ? texto : caracteres.slice(0, limite).join("");
}

/** Mensagem de excesso para o vendedor, ou `undefined` quando está dentro. */
export function avisoDeExcesso(texto: string, tipo: TipoTitulo): string | undefined {
  const { estourou, caracteres, limite } = contarTitulo(texto, tipo);
  if (!estourou) return undefined;

  return (
    `O título passa do limite do ${MARKETPLACE_POR_TIPO[tipo]}: ` +
    `${caracteres} de ${limite} caracteres.`
  );
}
