import { describe, expect, it } from "vitest";
import { valoresPadrao } from "@/lib/produtos/calculadoraPadrao";
import { basePrecoDeCusto, canalValido, precoDoCanal } from "./precoCanal";

const VALORES = valoresPadrao();

describe("basePrecoDeCusto", () => {
  it("monta os três canais com o custo e a margem pedidos", () => {
    const base = basePrecoDeCusto(1000, 25, VALORES)!;
    expect(base.custoCentavos).toBe(1000);
    expect(base.margemPercentual).toBe(25);
    expect(Object.keys(base.canais).sort()).toEqual(["direta", "mercadoLivre", "shopee"]);
  });

  it("recusa custo zerado ou margem fora de 0–100%", () => {
    expect(basePrecoDeCusto(0, 25, VALORES)).toBeNull();
    expect(basePrecoDeCusto(1000, 100, VALORES)).toBeNull();
  });
});

describe("precoDoCanal", () => {
  const base = basePrecoDeCusto(1000, 25, VALORES)!;

  it("cobre custo e margem na venda direta", () => {
    const preco = precoDoCanal(base, "direta")!;
    expect(preco).toBeGreaterThan(1000 / 0.75 - 1);
  });

  it("o marketplace cobra mais que a venda direta pelas taxas do canal", () => {
    expect(precoDoCanal(base, "shopee")!).toBeGreaterThan(precoDoCanal(base, "direta")!);
  });

  it("o insumo a mais da linha sobe o preço", () => {
    const semSacolinha = precoDoCanal(base, "direta")!;
    const comSacolinha = precoDoCanal(base, "direta", 100)!;
    expect(comSacolinha).toBeGreaterThan(semSacolinha);
  });

  it("sem base não há preço", () => {
    expect(precoDoCanal(null, "direta")).toBeNull();
  });
});

describe("canalValido", () => {
  it("aceita só os canais conhecidos", () => {
    expect(canalValido("shopee")).toBe(true);
    expect(canalValido("feira")).toBe(false);
    expect(canalValido(undefined)).toBe(false);
  });
});
