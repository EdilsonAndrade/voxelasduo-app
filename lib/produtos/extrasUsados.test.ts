import { describe, expect, it } from "vitest";
import type { CalculadoraValores, ExtraCalculadora } from "@/lib/models/calculoPreco";
import { chaveDoExtra, extrasJaUsados, precoDoExtra } from "./extrasUsados";

/** Cálculo só com o que a lista olha: os extras da impressão. */
function calculo(extras: Partial<ExtraCalculadora>[]): { valores: CalculadoraValores } {
  const completos = extras.map((e) => ({
    item: "",
    quantidade: "1",
    precoReais: "",
    categoria: "outros" as const,
    ...e,
  }));
  return { valores: { impressao: { extras: completos } } as unknown as CalculadoraValores };
}

describe("chaveDoExtra", () => {
  it("ignora acento, caixa e espaço sobrando", () => {
    expect(chaveDoExtra("  Saco  Plástico Bolha ")).toBe("saco plastico bolha");
    expect(chaveDoExtra("SACO PLASTICO BOLHA")).toBe("saco plastico bolha");
  });
});

describe("extrasJaUsados", () => {
  it("junta os itens dos cálculos sem repetir e conta quantas vezes apareceram", () => {
    const lista = extrasJaUsados([
      calculo([{ item: "Saco plástico bolha", precoReais: "0,60", categoria: "embalagem" }]),
      calculo([
        { item: "saco plastico bolha", precoReais: "0,50" },
        { item: "Adesivo impresso", precoReais: "0,22" },
      ]),
    ]);

    expect(lista).toHaveLength(2);
    const saco = lista.find((e) => e.chave === "saco plastico bolha")!;
    expect(saco.vezes).toBe(2);
    // O primeiro cálculo é o mais recente: nome, preço e categoria vêm dele.
    expect(saco.item).toBe("Saco plástico bolha");
    expect(saco.precoReais).toBe("0.60");
    expect(saco.categoria).toBe("embalagem");
  });

  it("o item repetido dentro do mesmo cálculo conta uma vez só", () => {
    const lista = extrasJaUsados([
      calculo([
        { item: "Etiqueta", precoReais: "0,20" },
        { item: "etiqueta", precoReais: "0,20" },
      ]),
    ]);
    expect(lista[0].vezes).toBe(1);
  });

  it("deixa de fora item sem nome, sem preço, com preço zero e vindo do catálogo de insumos", () => {
    const lista = extrasJaUsados([
      calculo([
        { item: "", precoReais: "1,00" },
        { item: "Sem preço", precoReais: "" },
        { item: "De graça", precoReais: "0" },
        { item: "Caixa", precoReais: "1,20", insumoId: "abc" },
        { item: "Fita", precoReais: "0,10" },
      ]),
    ]);
    expect(lista.map((e) => e.item)).toEqual(["Fita"]);
  });

  it("os mais usados vêm primeiro", () => {
    const lista = extrasJaUsados([
      calculo([{ item: "Raro", precoReais: "1,00" }]),
      calculo([{ item: "Comum", precoReais: "2,00" }]),
      calculo([{ item: "Comum", precoReais: "2,00" }]),
    ]);
    expect(lista.map((e) => e.item)).toEqual(["Comum", "Raro"]);
  });

  it("aguenta cálculo antigo, sem a seção de impressão", () => {
    expect(extrasJaUsados([{ valores: {} as CalculadoraValores }, {}])).toEqual([]);
  });
});

describe("precoDoExtra", () => {
  // toLocaleString separa com espaço fixo (U+00A0); o teste compara sem ele.
  const semEspacoFixo = (texto: string) => texto.replace(/ /g, " ");

  it("mostra duas casas, e quatro quando há fração de centavo", () => {
    expect(semEspacoFixo(precoDoExtra("0.60"))).toBe("R$ 0,60");
    expect(semEspacoFixo(precoDoExtra("0,1333"))).toBe("R$ 0,1333");
    expect(precoDoExtra("abc")).toBe("");
  });
});
