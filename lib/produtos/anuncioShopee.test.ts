import { describe, expect, it } from "vitest";
import {
  agruparPorLimiteShopee,
  descontoParaCheioInflado,
  menorCheioParaUmAnuncio,
  sugerirEscadaDoAnuncio,
} from "./anuncioShopee";

/** Caso real do Kit Chaveiro São Miguel: a Shopee recusou por passar de 4×. */
const chaveiro = [
  { unidades: 1, precoCentavos: 992 },
  { unidades: 2, precoCentavos: 1451 },
  { unidades: 3, precoCentavos: 1909 },
  { unidades: 4, precoCentavos: 2367 },
  { unidades: 30, precoCentavos: 15098 },
];

describe("agruparPorLimiteShopee", () => {
  it("deixa tudo num anúncio só quando a razão cabe no limite", () => {
    const grupos = agruparPorLimiteShopee(chaveiro.slice(0, 4));
    expect(grupos).toHaveLength(1);
    expect(grupos[0].razao).toBeCloseTo(2367 / 992, 4);
    expect(grupos[0].variacoes.map((v) => v.unidades)).toEqual([1, 2, 3, 4]);
  });

  it("abre outro anúncio quando a variação não cabe na mais barata do atual", () => {
    const grupos = agruparPorLimiteShopee(chaveiro);
    expect(grupos).toHaveLength(2);
    expect(grupos[0].variacoes.map((v) => v.unidades)).toEqual([1, 2, 3, 4]);
    expect(grupos[1].variacoes.map((v) => v.unidades)).toEqual([30]);
    for (const grupo of grupos) expect(grupo.razao).toBeLessThanOrEqual(4);
  });

  it("cada anúncio fica o mais completo possível", () => {
    // 10 / 20 / 30 / 100: os três primeiros cabem juntos (3×), o 100 não.
    const grupos = agruparPorLimiteShopee([
      { unidades: 1, precoCentavos: 1000 },
      { unidades: 2, precoCentavos: 2000 },
      { unidades: 3, precoCentavos: 3000 },
      { unidades: 10, precoCentavos: 10000 },
    ]);
    expect(grupos.map((g) => g.variacoes.length)).toEqual([3, 1]);
  });

  it("ignora preço zerado e ordena pelo preço, não pela quantidade", () => {
    const grupos = agruparPorLimiteShopee([
      { unidades: 3, precoCentavos: 3000 },
      { unidades: 1, precoCentavos: 0 },
      { unidades: 2, precoCentavos: 1000 },
    ]);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].variacoes.map((v) => v.unidades)).toEqual([2, 3]);
  });

  it("sem variações válidas devolve lista vazia", () => {
    expect(agruparPorLimiteShopee([])).toEqual([]);
    expect(agruparPorLimiteShopee([{ unidades: 1, precoCentavos: 0 }])).toEqual([]);
  });
});

describe("menorCheioParaUmAnuncio", () => {
  it("é o preço da mais cara dividido pelo limite", () => {
    expect(menorCheioParaUmAnuncio(15098)).toBe(3775);
  });
});

describe("descontoParaCheioInflado", () => {
  it("diz o desconto que mantém o que o cliente paga", () => {
    // Cheio inflado R$ 37,75 e cliente pagando R$ 7,54: 80% de desconto.
    expect(descontoParaCheioInflado(754, 3775)).toBeCloseTo(80.03, 1);
  });

  it("devolve null quando não precisa inflar", () => {
    expect(descontoParaCheioInflado(4000, 3775)).toBeNull();
    expect(descontoParaCheioInflado(754, 0)).toBeNull();
  });
});

describe("sugerirEscadaDoAnuncio", () => {
  // Mesma progressão do chaveiro: avulso R$ 9,92 e ~R$ 4,58 por peça a mais.
  const candidatas = [
    ...Array.from({ length: 28 }, (_, i) => ({ unidades: i + 2, precoCentavos: 992 + (i + 1) * 458 })),
    { unidades: 30, precoCentavos: 15098 },
  ];

  it("enche o anúncio do kit grande com degraus que cabem no limite", () => {
    const escada = sugerirEscadaDoAnuncio(candidatas, 15098);
    expect(escada.map((e) => e.unidades)).toEqual([8, 16, 30]);
    const razao = escada[escada.length - 1].precoCentavos / escada[0].precoCentavos;
    expect(razao).toBeLessThanOrEqual(4);
  });

  it("nenhum degrau fica abaixo do piso do limite", () => {
    const escada = sugerirEscadaDoAnuncio(candidatas, 15098);
    for (const degrau of escada) expect(degrau.precoCentavos).toBeGreaterThanOrEqual(15098 / 4);
  });

  it("respeita quantos degraus foram pedidos", () => {
    expect(sugerirEscadaDoAnuncio(candidatas, 15098, 2).map((e) => e.unidades)).toEqual([8, 30]);
    expect(sugerirEscadaDoAnuncio(candidatas, 15098, 1).map((e) => e.unidades)).toEqual([30]);
  });

  it("sem tamanho elegível devolve só a mais cara", () => {
    const escada = sugerirEscadaDoAnuncio([{ unidades: 30, precoCentavos: 15098 }], 15098);
    expect(escada.map((e) => e.unidades)).toEqual([30]);
  });

  it("devolve vazio quando a mais cara não está entre as candidatas", () => {
    expect(sugerirEscadaDoAnuncio(candidatas, 999999)).toEqual([]);
  });
});
