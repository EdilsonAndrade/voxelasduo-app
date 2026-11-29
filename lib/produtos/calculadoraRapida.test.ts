import { describe, expect, it } from "vitest";
import {
  calcularCustoKit,
  fugirDaZonaMorta,
  calcularCustoMaximo,
  calcularKit,
  calcularPrecoPorLucro,
  compararComConcorrente,
  FAIXAS_SHOPEE_2026,
  calcularLimiteAnuncio,
  calcularPrecoPorMargem,
  calcularProducaoMensal,
  calcularRetornoVerba,
  detalharVenda,
  faixaUnica,
  faixasMercadoLivre,
  faixasShopee,
} from "./calculadoraRapida";

describe("calcularProducaoMensal", () => {
  it("conta só mesas inteiras no dia", () => {
    expect(
      calcularProducaoMensal({ pecasPorMesa: 8, horasMesaCheia: 3, horasPorDia: 20, diasPorMes: 30 })
    ).toEqual({ mesasPorDia: 6, mesasPorMes: 180, pecasPorDia: 48, pecasPorMes: 1440 });
  });

  it("mesa mais longa que o dia conta pelas horas do mês", () => {
    // 24h40 de mesa, 20 h/dia × 30 dias = 600 h → 24 mesas × 51 peças.
    expect(
      calcularProducaoMensal({ pecasPorMesa: 51, horasMesaCheia: 24 + 40 / 60, horasPorDia: 20, diasPorMes: 30 })
    ).toEqual({ mesasPorDia: 0, mesasPorMes: 24, pecasPorDia: 40, pecasPorMes: 1224 });
  });

  it("devolve null com entrada inválida", () => {
    expect(
      calcularProducaoMensal({ pecasPorMesa: 0, horasMesaCheia: 3, horasPorDia: 20, diasPorMes: 30 })
    ).toBeNull();
  });
});

describe("calcularPrecoPorMargem", () => {
  it("venda direta (sem taxa e sem anúncio): só custo ÷ (1 − margem)", () => {
    const preco = calcularPrecoPorMargem({
      custoCentavos: 1104,
      faixas: faixaUnica(0, 0),
      margemPrecoPercentual: 25,
      anuncioPercentual: 0,
    });
    expect(preco).toBe(1472);
  });

  it("Shopee abaixo de R$ 80: 20% + R$ 4,50, 25% do preço de lucro, sem anúncio", () => {
    const preco = calcularPrecoPorMargem({
      custoCentavos: 1104,
      faixas: FAIXAS_SHOPEE_2026,
      margemPrecoPercentual: 25,
      anuncioPercentual: 0,
    });
    expect(preco).toBe(2826);
    const venda = detalharVenda({ precoCentavos: preco!, faixas: FAIXAS_SHOPEE_2026, custoCentavos: 1104, anuncioPercentual: 0 });
    expect(venda.margemPrecoPercentual).toBeGreaterThanOrEqual(24.99);
  });

  it("anúncio embutido (ROAS 8 = 12,5%) sobe o preço e mantém os 25%", () => {
    const preco = calcularPrecoPorMargem({
      custoCentavos: 1104,
      faixas: FAIXAS_SHOPEE_2026,
      margemPrecoPercentual: 25,
      anuncioPercentual: 12.5,
    });
    expect(preco).toBe(3657);
  });

  it("pula para a faixa seguinte quando o preço passa do teto da faixa", () => {
    // Na 1ª faixa daria R$ 82,73 (> R$ 79,99); na 2ª (14% + R$ 16) fecha em R$ 93,45.
    const preco = calcularPrecoPorMargem({
      custoCentavos: 4100,
      faixas: FAIXAS_SHOPEE_2026,
      margemPrecoPercentual: 25,
      anuncioPercentual: 0,
    });
    expect(preco).toBe(9345);
    const venda = detalharVenda({ precoCentavos: 9345, faixas: FAIXAS_SHOPEE_2026, custoCentavos: 4100, anuncioPercentual: 0 });
    expect(venda.faixa.fixaCentavos).toBe(1600);
    expect(venda.margemPrecoPercentual).toBeGreaterThanOrEqual(24.99);
  });

  it("Mercado Livre cobra o custo fixo só abaixo de R$ 79", () => {
    const faixas = faixasMercadoLivre(14, 650);
    expect(detalharVenda({ precoCentavos: 5000, faixas, custoCentavos: 0, anuncioPercentual: 0 }).taxaCentavos).toBe(1350);
    expect(detalharVenda({ precoCentavos: 10000, faixas, custoCentavos: 0, anuncioPercentual: 0 }).taxaCentavos).toBe(1400);
  });

  it("sem preço possível quando taxa + anúncio + margem chegam a 100%", () => {
    expect(
      calcularPrecoPorMargem({ custoCentavos: 1000, faixas: faixaUnica(50, 0), margemPrecoPercentual: 25, anuncioPercentual: 25 })
    ).toBeNull();
  });
});

describe("faixasShopee", () => {
  it("CPF com mais de 450 pedidos em 90 dias paga R$ 3 a mais por item em todas as faixas", () => {
    expect(faixasShopee(false)[0].fixaCentavos).toBe(450);
    expect(faixasShopee(true).map((f) => f.fixaCentavos)).toEqual([750, 1900, 2300, 2900]);
  });

  it("bate com os exemplos da tabela: R$ 15 → R$ 7,50 e R$ 100 → R$ 34,00", () => {
    const faixas = faixasShopee(false);
    expect(detalharVenda({ precoCentavos: 1500, faixas, custoCentavos: 0, anuncioPercentual: 0 }).taxaCentavos).toBe(750);
    expect(detalharVenda({ precoCentavos: 10000, faixas, custoCentavos: 0, anuncioPercentual: 0 }).taxaCentavos).toBe(3400);
  });
});

describe("calcularLimiteAnuncio", () => {
  it("teto de anúncio e ROAS para manter 25% do preço (exemplo Shopee R$ 40)", () => {
    const r = calcularLimiteAnuncio({
      precoCentavos: 4000,
      taxaCentavos: 1200,
      custoCentavos: 1000,
      margemMinimaPrecoPercentual: 25,
    });
    expect(r.sobraCentavos).toBe(1800);
    expect(r.tetoAnuncioCentavos).toBe(800);
    expect(r.roasMinimo).toBe(5);
    expect(r.roasPrejuizo).toBeCloseTo(2.22, 2);
  });

  it("sem espaço para anúncio quando a sobra não cobre a margem mínima", () => {
    const r = calcularLimiteAnuncio({
      precoCentavos: 2000,
      taxaCentavos: 800,
      custoCentavos: 1000,
      margemMinimaPrecoPercentual: 25,
    });
    expect(r.tetoAnuncioCentavos).toBe(-300);
    expect(r.roasMinimo).toBeNull();
    expect(r.roasPrejuizo).toBe(10);
  });
});

describe("calcularRetornoVerba", () => {
  it("R$ 100 do bolso com ROAS 8 num produto de R$ 27,35 que dá R$ 6,84 de lucro", () => {
    const r = calcularRetornoVerba({ verbaCentavos: 10000, roas: 8, precoCentavos: 2735, lucroPorPecaCentavos: 684 });
    expect(r.receitaCentavos).toBe(80000);
    expect(r.vendas).toBe(29);
    expect(r.lucroVendasCentavos).toBe(19836);
    expect(r.saldoCentavos).toBe(9836);
    expect(r.roasEquilibrio).toBeCloseTo(4, 1);
  });
});

describe("concorrente e kit", () => {
  it("a R$ 12,48 na Shopee, com 25% de lucro, a peça pode custar no máximo R$ 2,36", () => {
    expect(
      calcularCustoMaximo({ precoCentavos: 1248, faixas: FAIXAS_SHOPEE_2026, anuncioPercentual: 0, margemPrecoPercentual: 25 })
    ).toBe(236);
  });

  it("kit de 3 soma as peças com uma embalagem só", () => {
    expect(calcularCustoKit(767, 250, 3)).toBe(1801);
  });
});

describe("fugirDaZonaMorta", () => {
  const faixas = FAIXAS_SHOPEE_2026;

  it("troca um preço da zona morta pelo teto da faixa: mais lucro e cliente pagando menos", () => {
    // R$ 102,79 paga 14% + R$ 20,00 e sobra R$ 68,40; R$ 99,99 paga 14% + R$ 16,00 e sobra R$ 69,99.
    expect(fugirDaZonaMorta(10279, faixas)).toBe(9999);
    expect(fugirDaZonaMorta(8500, faixas)).toBe(7999);
    expect(fugirDaZonaMorta(20500, faixas)).toBe(19999);
  });

  it("mantém o preço quando ele já paga a conta da faixa nova", () => {
    expect(fugirDaZonaMorta(9203, faixas)).toBe(9203);
    expect(fugirDaZonaMorta(12848, faixas)).toBe(12848);
    expect(fugirDaZonaMorta(1650, faixas)).toBe(1650);
  });

  it("com anúncio e imposto por cima, a zona morta continua valendo", () => {
    expect(fugirDaZonaMorta(10279, faixas, 20)).toBe(9999);
  });

  it("taxa sem faixas não tem zona morta", () => {
    expect(fugirDaZonaMorta(10279, faixaUnica(20, 400))).toBe(10279);
  });
});

describe("calcularPrecoPorLucro", () => {
  it("devolve o preço que deixa exatamente o lucro pedido em reais", () => {
    const faixas = faixaUnica(20, 400);
    const preco = calcularPrecoPorLucro({ custoCentavos: 450, faixas, lucroAlvoCentavos: 496, anuncioPercentual: 0 });
    expect(preco).not.toBeNull();
    const lucro = detalharVenda({ precoCentavos: preco!, faixas, custoCentavos: 450, anuncioPercentual: 0 }).lucroCentavos;
    expect(lucro).toBeGreaterThanOrEqual(496);
    expect(lucro).toBeLessThanOrEqual(497);
  });

  it("sobe de faixa quando o preço passa do teto da primeira", () => {
    const faixas = [
      { ateCentavos: 1000, percentual: 10, fixaCentavos: 0 },
      { ateCentavos: null, percentual: 20, fixaCentavos: 0 },
    ];
    const preco = calcularPrecoPorLucro({ custoCentavos: 1000, faixas, lucroAlvoCentavos: 1000, anuncioPercentual: 0 });
    expect(preco).toBe(2500);
  });
});

describe("calcularKit", () => {
  const base = {
    custoUnidadeCentavos: 450,
    embalagemCentavos: 80,
    custoVendaCentavos: 0,
    precoAvulsoCentavos: 1683,
    faixas: faixaUnica(20, 400),
    anuncioPercentual: 0,
  };
  const lucroAvulsoCentavos = detalharVenda({
    precoCentavos: base.precoAvulsoCentavos,
    faixas: base.faixas,
    custoCentavos: base.custoUnidadeCentavos,
    anuncioPercentual: 0,
  }).lucroCentavos;

  const lucroPorPeca = (unidades: number, repasseClientePercentual: number) => {
    const k = calcularKit({ ...base, unidades, lucroAvulsoCentavos, repasseClientePercentual });
    const lucro = detalharVenda({
      precoCentavos: k.precoCentavos!,
      faixas: base.faixas,
      custoCentavos: k.custoPedidoCentavos,
      anuncioPercentual: 0,
    }).lucroCentavos;
    return { kit: k, lucroPeca: Math.round(lucro / unidades) };
  };

  it("com 100% de repasse o lucro por peça fica igual ao do avulso e o cliente leva todo o desconto", () => {
    const { kit, lucroPeca } = lucroPorPeca(4, 100);
    expect(lucroPeca).toBe(lucroAvulsoCentavos);
    expect(kit.precoCentavos).toBe(kit.precoLucroIgualCentavos);
    expect(kit.descontoPercentual).toBeGreaterThan(0);
  });

  it("com 0% de repasse o cliente paga o mesmo de comprar separado e a economia toda vira lucro", () => {
    const { kit, lucroPeca } = lucroPorPeca(4, 0);
    expect(kit.precoCentavos).toBe(kit.precoSeparadoCentavos);
    expect(kit.descontoPercentual).toBe(0);
    expect(lucroPeca).toBeGreaterThan(lucroAvulsoCentavos);
  });

  it("com 50% o cliente paga menos por peça e você ganha mais por peça que no avulso", () => {
    const { kit, lucroPeca } = lucroPorPeca(4, 50);
    expect(kit.precoCentavos! / 4).toBeLessThan(base.precoAvulsoCentavos);
    expect(lucroPeca).toBeGreaterThan(lucroAvulsoCentavos);
  });

  it("quanto maior o kit, maior o lucro por peça e maior o desconto do cliente", () => {
    const kit2 = lucroPorPeca(2, 50);
    const kit4 = lucroPorPeca(4, 50);
    expect(kit4.lucroPeca).toBeGreaterThan(kit2.lucroPeca);
    expect(kit4.kit.descontoPercentual).toBeGreaterThan(kit2.kit.descontoPercentual);
  });

  it("com ganho por peça alvo, todo kit entrega exatamente esse lucro a mais por peça", () => {
    for (const unidades of [2, 3, 4]) {
      const k = calcularKit({ ...base, unidades, lucroAvulsoCentavos, repasseClientePercentual: 50, ganhoExtraPorPecaCentavos: 100 });
      const lucro = detalharVenda({
        precoCentavos: k.precoCentavos!,
        faixas: base.faixas,
        custoCentavos: k.custoPedidoCentavos,
        anuncioPercentual: 0,
      }).lucroCentavos;
      expect(Math.round(lucro / unidades)).toBe(lucroAvulsoCentavos + 100);
    }
  });

  it("quanto menor o ganho pedido, mais o cliente economiza por peça", () => {
    const comum = { ...base, unidades: 4, lucroAvulsoCentavos, repasseClientePercentual: 50 };
    const caro = calcularKit({ ...comum, ganhoExtraPorPecaCentavos: 200 });
    const barato = calcularKit({ ...comum, ganhoExtraPorPecaCentavos: 50 });
    expect(barato.descontoPorPecaCentavos).toBeGreaterThan(caro.descontoPorPecaCentavos);
    expect(barato.precoCentavos!).toBeLessThan(caro.precoCentavos!);
    expect(caro.maisCaroQueSeparado).toBe(false);
  });

  it("ganho exagerado deixa o kit mais caro que comprar separado e avisa", () => {
    const k = calcularKit({ ...base, unidades: 4, lucroAvulsoCentavos, repasseClientePercentual: 50, ganhoExtraPorPecaCentavos: 5000 });
    expect(k.maisCaroQueSeparado).toBe(true);
    expect(k.descontoPorPecaCentavos).toBeLessThan(0);
  });

  it("o preço repartido foge da zona morta da Shopee", () => {
    // Peça R$ 2,60 (embalagem R$ 0,50), avulso R$ 16,50 na Shopee: o Kit 6
    // repartido meio a meio cairia na zona morta logo acima de R$ 79,99.
    const faixas = FAIXAS_SHOPEE_2026;
    const lucroAvulso = detalharVenda({ precoCentavos: 1650, faixas, custoCentavos: 260, anuncioPercentual: 0 }).lucroCentavos;
    const kit = calcularKit({
      unidades: 6,
      custoUnidadeCentavos: 260,
      embalagemCentavos: 50,
      custoVendaCentavos: 0,
      precoAvulsoCentavos: 1650,
      lucroAvulsoCentavos: lucroAvulso,
      faixas,
      anuncioPercentual: 0,
      repasseClientePercentual: 50,
    });
    expect(kit.precoCentavos).toBe(7999);

    // No teto da faixa você ganha mais e o cliente paga menos que na zona morta.
    const noTeto = detalharVenda({ precoCentavos: 7999, faixas, custoCentavos: kit.custoPedidoCentavos, anuncioPercentual: 0 });
    const naZona = detalharVenda({ precoCentavos: 8400, faixas, custoCentavos: kit.custoPedidoCentavos, anuncioPercentual: 0 });
    expect(noTeto.lucroCentavos).toBeGreaterThan(naZona.lucroCentavos);
  });

  it("sem embalagem e sem taxa fixa o kit quase não tem economia (só o arredondamento da comissão)", () => {
    const faixas = faixaUnica(20, 0);
    const lucroAvulso = detalharVenda({ precoCentavos: 1683, faixas, custoCentavos: 450, anuncioPercentual: 0 }).lucroCentavos;
    const kit = calcularKit({
      ...base,
      faixas,
      embalagemCentavos: 0,
      unidades: 3,
      lucroAvulsoCentavos: lucroAvulso,
      repasseClientePercentual: 50,
    });
    expect(kit.economiaCentavos).toBeLessThanOrEqual(2);
    expect(kit.descontoPercentual).toBeLessThan(0.1);
  });
});

describe("compararComConcorrente", () => {
  it("diz quanto estamos acima e qual margem sobra no preço dele pagando o ROAS", () => {
    const faixas = faixaUnica(20, 0);
    const c = compararComConcorrente({
      precoConcorrenteCentavos: 3000,
      custoCentavos: 1000,
      faixas,
      roas: 10,
      margemPrecoPercentual: 25,
    });
    // 1000 / (1 − 0,20 − 0,10 − 0,25) = 2222,2 → 2223
    expect(c.nossoPrecoCentavos).toBe(2223);
    expect(c.diferencaCentavos).toBe(-777);
    // 3000 − 600 taxa − 300 anúncio − 1000 custo = 1100 → 36,7%
    expect(c.lucroNoPrecoDeleCentavos).toBe(1100);
    expect(c.margemNoPrecoDelePercentual).toBeCloseTo(36.67, 1);
    // 1000 / 0,7 = 1428,6 → 1429
    expect(c.precoEmpateCentavos).toBe(1429);
  });
});

describe("imposto sobre o preço", () => {
  it("entra no divisor do preço e sai do lucro", () => {
    // 1000 / (1 − 0,20 − 0,06 − 0,25) = 2040,8 → 2041
    const preco = calcularPrecoPorMargem({
      custoCentavos: 1000,
      faixas: faixaUnica(20, 0),
      margemPrecoPercentual: 25,
      anuncioPercentual: 0,
      impostoPercentual: 6,
    });
    expect(preco).toBe(2041);
    const venda = detalharVenda({
      precoCentavos: 2041,
      faixas: faixaUnica(20, 0),
      custoCentavos: 1000,
      anuncioPercentual: 0,
      impostoPercentual: 6,
    });
    expect(venda.impostoCentavos).toBe(122);
    expect(venda.lucroCentavos).toBe(2041 - 408 - 122 - 1000);
  });

  it("sem imposto informado vale 0", () => {
    const venda = detalharVenda({ precoCentavos: 1000, faixas: faixaUnica(10, 0), custoCentavos: 500, anuncioPercentual: 0 });
    expect(venda.impostoCentavos).toBe(0);
    expect(venda.lucroCentavos).toBe(400);
  });
});
