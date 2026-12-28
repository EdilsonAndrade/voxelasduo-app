import { describe, expect, it } from "vitest";

import {
  calcularReducao,
  prepararFotos,
  precisaReduzir,
} from "@/lib/conteudoProduto/prepararFotos";
import type { FerramentasPreparacao } from "@/lib/conteudoProduto/prepararFotos";
import { MAXIMO_BYTES_FOTO, MAXIMO_LADO_FOTO_PX } from "@/lib/conteudoProduto/tipos";

function arquivo(nome: string, tipo: string, bytes: number): File {
  return new File([new Uint8Array(bytes)], nome, { type: tipo });
}

describe("calcularReducao (PP-2)", () => {
  it("não mexe no que já cabe", () => {
    expect(calcularReducao(1200, 800)).toEqual({ largura: 1200, altura: 800 });
  });

  it("não mexe no que está exatamente no limite", () => {
    expect(calcularReducao(1568, 1000)).toEqual({ largura: 1568, altura: 1000 });
  });

  it("reduz o maior lado para 1568 px", () => {
    expect(calcularReducao(4000, 3000).largura).toBe(MAXIMO_LADO_FOTO_PX);
  });

  it("mantém a proporção", () => {
    const { largura, altura } = calcularReducao(4000, 3000);

    expect(largura / altura).toBeCloseTo(4000 / 3000, 2);
  });

  it("funciona com foto em pé, reduzindo pela altura", () => {
    const { largura, altura } = calcularReducao(3000, 4000);

    expect(altura).toBe(MAXIMO_LADO_FOTO_PX);
    expect(largura).toBeLessThan(altura);
  });

  it("nunca devolve lado zero numa foto muito alongada", () => {
    // 10000 × 3 reduziria a altura para 0,47 px, que arredondaria para 0.
    const { largura, altura } = calcularReducao(10000, 3);

    expect(largura).toBe(MAXIMO_LADO_FOTO_PX);
    expect(altura).toBeGreaterThanOrEqual(1);
  });
});

describe("precisaReduzir", () => {
  it("manda reduzir quando passa de 5 MB mesmo com lado pequeno", () => {
    expect(precisaReduzir(arquivo("a.jpg", "image/jpeg", MAXIMO_BYTES_FOTO + 1), 800, 600)).toBe(
      true
    );
  });

  it("manda reduzir quando o lado passa de 1568 px mesmo sendo leve", () => {
    expect(precisaReduzir(arquivo("a.jpg", "image/jpeg", 1024), 4000, 3000)).toBe(true);
  });

  it("dispensa a redução quando cabe nos dois limites", () => {
    expect(precisaReduzir(arquivo("a.jpg", "image/jpeg", 1024), 1200, 800)).toBe(false);
  });

  it("manda conferir quando não sabe as medidas", () => {
    expect(precisaReduzir(arquivo("a.jpg", "image/jpeg", 1024))).toBe(true);
  });
});

/** Ferramentas que simulam o encolhimento real: devolvem um arquivo menor. */
function ferramentasQueEncolhem(bytesFinais: number): FerramentasPreparacao {
  return {
    async converterHeic(entrada) {
      return arquivo(entrada.name + ".jpg", "image/jpeg", entrada.size);
    },
    async reduzir(entrada, _lado, bytesMaximos) {
      void _lado;
      const tamanho = Math.min(entrada.size, bytesFinais);
      if (tamanho > bytesMaximos) throw new Error("não foi possível reduzir abaixo de 5 MB");
      return arquivo(entrada.name, "image/jpeg", tamanho);
    },
  };
}

describe("a garantia que sai do navegador (PP-3, PP-4, FR-027, SC-004)", () => {
  it("entrega a foto grande dentro do limite de tamanho", async () => {
    const { preparadas, falhas } = await prepararFotos(
      [arquivo("grande.jpg", "image/jpeg", 12 * 1024 * 1024)],
      ferramentasQueEncolhem(2 * 1024 * 1024)
    );

    expect(falhas).toEqual([]);
    expect(preparadas[0].size).toBeLessThanOrEqual(MAXIMO_BYTES_FOTO);
  });

  it("falha a foto que não dá para reduzir abaixo de 5 MB, em vez de mandar assim", async () => {
    const { preparadas, falhas } = await prepararFotos(
      [arquivo("enorme.jpg", "image/jpeg", 40 * 1024 * 1024)],
      ferramentasQueEncolhem(9 * 1024 * 1024)
    );

    expect(preparadas).toEqual([]);
    expect(falhas[0].mensagem).toContain("5 MB");
  });

  it("todo arquivo que sai está nos três formatos e dentro de 5 MB", async () => {
    const entrada = [
      arquivo("frente.jpg", "image/jpeg", 1024),
      arquivo("foto.heic", "image/heic", 8 * 1024 * 1024),
      arquivo("grande.png", "image/png", 11 * 1024 * 1024),
      arquivo("logo.webp", "image/webp", 2048),
    ];

    const { preparadas } = await prepararFotos(entrada, ferramentasQueEncolhem(1024 * 1024));

    expect(preparadas).toHaveLength(4);
    for (const saida of preparadas) {
      expect(["image/jpeg", "image/png", "image/webp"]).toContain(saida.type);
      expect(saida.size).toBeLessThanOrEqual(MAXIMO_BYTES_FOTO);
    }
  });

  it("preserva a ordem das fotos, que a nota pode citar", async () => {
    const { preparadas } = await prepararFotos(
      [
        arquivo("primeira.jpg", "image/jpeg", 1024),
        arquivo("segunda.jpg", "image/jpeg", 1024),
        arquivo("terceira.jpg", "image/jpeg", 1024),
      ],
      ferramentasQueEncolhem(1024)
    );

    expect(preparadas.map((f) => f.name)).toEqual([
      "primeira.jpg",
      "segunda.jpg",
      "terceira.jpg",
    ]);
  });

  it("devolve lista vazia para entrada vazia, sem explodir", async () => {
    expect(await prepararFotos([], ferramentasQueEncolhem(1024))).toEqual({
      preparadas: [],
      falhas: [],
    });
  });
});
