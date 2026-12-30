import { describe, expect, it } from "vitest";

import { descreverMedidas, emCentimetros, medidasQueFaltam } from "@/lib/conteudoProduto/medidas";
import type { Dimensoes } from "@/lib/conteudoProduto/tipos";

function medidas(parcial: Partial<Dimensoes> = {}): Dimensoes {
  return {
    length_cm: null,
    width_cm: null,
    height_cm: null,
    source: "prompt",
    ...parcial,
  };
}

describe("descreverMedidas", () => {
  it("usa a forma compacta quando sabe as três", () => {
    expect(descreverMedidas(medidas({ length_cm: 10, width_cm: 15, height_cm: 20 }))).toBe(
      "10 × 15 × 20 cm"
    );
  });

  it("nomeia a medida quando sabe só uma", () => {
    // O caso que motivou tudo: a nota dizia "este produto tem 20cm de altura" e o
    // painel respondia que não foi possível estabelecer as medidas.
    expect(descreverMedidas(medidas({ height_cm: 20 }))).toBe("20 cm de altura");
  });

  it("nomeia as duas quando sabe duas", () => {
    expect(descreverMedidas(medidas({ width_cm: 15, height_cm: 20 }))).toBe(
      "15 cm de largura × 20 cm de altura"
    );
  });

  it("devolve null quando não sabe nenhuma", () => {
    expect(descreverMedidas(medidas({ source: "unknown" }))).toBeNull();
  });

  it("não mostra zero no lugar de uma medida que não sabe", () => {
    const texto = descreverMedidas(medidas({ height_cm: 20 }));

    expect(texto).not.toContain("0 cm de largura");
    expect(texto).not.toContain("null");
  });
});

describe("emCentimetros", () => {
  it("escreve inteiros sem casa decimal", () => {
    expect(emCentimetros(20)).toBe("20 cm");
  });

  it("usa vírgula, como se escreve em português", () => {
    expect(emCentimetros(20.5)).toBe("20,5 cm");
  });
});

describe("medidasQueFaltam", () => {
  it("lista o que falta quando o tamanho veio pela metade", () => {
    expect(medidasQueFaltam(medidas({ height_cm: 20 }))).toEqual(["comprimento", "largura"]);
  });

  it("não lista nada quando as três chegaram", () => {
    expect(medidasQueFaltam(medidas({ length_cm: 10, width_cm: 15, height_cm: 20 }))).toEqual([]);
  });
});
