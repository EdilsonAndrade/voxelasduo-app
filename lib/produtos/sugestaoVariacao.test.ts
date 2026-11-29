import { describe, expect, it } from "vitest";
import { TAXAS_CANAIS_PADRAO } from "@/lib/models/configuracao";
import { referenciasSeparado, sugerirPrecosVariacao, sugerirShopee, type PecaSeparada } from "./sugestaoVariacao";
import { configSugestaoVariacao } from "./sugestaoVariacaoConfig";

const config = configSugestaoVariacao({
  ...TAXAS_CANAIS_PADRAO,
  margemMinimaPercentual: 25,
  margemDesejadaPercentual: 30,
  cupomLojaPercentual: 3,
  cupomLojaTetoCentavos: null,
});

describe("sugerirShopee", () => {
  it("kit de R$ 34,38 com 30% + cupom 3%: cheio R$ 105,90, cliente paga R$ 70,95 com 25% de lucro", () => {
    const s = sugerirShopee(3438, 30, config)!;
    expect(s.cheioCentavos).toBe(10590);
    expect(s.pagoCentavos).toBe(7095);
    expect(s.margemPercentual).toBeGreaterThanOrEqual(25);
    expect(s.acimaDe80).toBe(false);
  });

  it("kit caro passa da faixa de R$ 80 e ainda garante o piso", () => {
    const s = sugerirShopee(5260, 30, config)!;
    expect(s.cheioCentavos % 100).toBe(90);
    expect(s.acimaDe80).toBe(true);
    expect(s.margemPercentual).toBeGreaterThanOrEqual(25);
  });

  it("sem desconto possível devolve null", () => {
    expect(sugerirShopee(3438, 95, config)).toBeNull();
    expect(sugerirShopee(0, 30, config)).toBeNull();
  });
});

describe("sugerirPrecosVariacao", () => {
  it("site e Mercado Livre pela margem desejada, terminando em ,90", () => {
    const s = sugerirPrecosVariacao(3438, 30, config);
    expect(s.siteCentavos! % 100).toBe(90);
    expect(s.mercadoLivreCentavos! % 100).toBe(90);
    // Site: lucro ≥ 30% depois da taxa de 4,99%.
    const taxa = Math.round((s.siteCentavos! * 4.99) / 100);
    expect((s.siteCentavos! - taxa - 3438) / s.siteCentavos!).toBeGreaterThanOrEqual(0.3);
  });
});

describe("kit repartindo a economia das peças (specs/041)", () => {
  // Três peças iguais: custo R$ 5,00 com a embalagem, vendidas a R$ 19,90 no
  // site e no ML e R$ 49,90 de preço cheio na Shopee.
  const peca: PecaSeparada = {
    quantidade: 3,
    custoCentavos: 500,
    precoSiteCentavos: 1990,
    precoShopeeCentavos: 4990,
    precoMercadoLivreCentavos: 1990,
  };
  // Kit: 3 peças sem a embalagem delas (R$ 4,00 cada) + uma embalagem de R$ 1,00.
  const custoKit = 3 * 400 + 100;
  const separado = () => referenciasSeparado([peca], 30, config);

  it("sem referência das peças, o kit sai pela margem — e rende menos por peça", () => {
    const semRef = sugerirPrecosVariacao(custoKit, 30, config);
    const comRef = sugerirPrecosVariacao(custoKit, 30, config, separado());
    expect(semRef.comparacao.site).toBeNull();
    expect(comRef.siteCentavos!).toBeGreaterThan(semRef.siteCentavos!);
  });

  it("com 50% a economia é repartida: o cliente economiza e você ganha mais que vendendo separado", () => {
    const s = sugerirPrecosVariacao(custoKit, 30, { ...config, kitRepasseClientePercentual: 50 }, separado());
    const site = s.comparacao.site!;
    expect(site.economiaClienteCentavos).toBeGreaterThan(0);
    expect(site.lucroKitCentavos).toBeGreaterThan(site.lucroSeparadoCentavos);
    expect(s.siteCentavos!).toBeLessThan(site.precoSeparadoCentavos);
  });

  it("com 100% o cliente leva toda a economia e o lucro empata com o separado", () => {
    const s = sugerirPrecosVariacao(custoKit, 30, { ...config, kitRepasseClientePercentual: 100 }, separado());
    const site = s.comparacao.site!;
    expect(site.lucroKitCentavos).toBeGreaterThanOrEqual(site.lucroSeparadoCentavos - 200);
    expect(site.descontoPercentual).toBeGreaterThan(0);
  });

  it("com 0% o cliente não ganha desconto e a economia toda vira lucro", () => {
    const zero = sugerirPrecosVariacao(custoKit, 30, { ...config, kitRepasseClientePercentual: 0 }, separado());
    const meio = sugerirPrecosVariacao(custoKit, 30, { ...config, kitRepasseClientePercentual: 50 }, separado());
    expect(zero.siteCentavos!).toBeGreaterThan(meio.siteCentavos!);
    expect(zero.comparacao.site!.lucroKitCentavos).toBeGreaterThan(meio.comparacao.site!.lucroKitCentavos);
  });

  it("na Shopee o preço sugerido nunca fica abaixo do piso de lucro da loja", () => {
    const s = sugerirPrecosVariacao(custoKit, 30, { ...config, kitRepasseClientePercentual: 100 }, separado());
    expect(s.shopee!.margemPercentual).toBeGreaterThanOrEqual(config.margemMinimaPercentual - 0.005);
    expect(s.shopee!.cheioCentavos % 100).toBe(90);
  });

  it("ganho por peça pedido manda no preço: o kit rende o separado + esse ganho em cada peça", () => {
    const refs = separado();
    const s = sugerirPrecosVariacao(custoKit, 30, { ...config, kitGanhoExtraPorPecaCentavos: 100 }, refs);
    const site = s.comparacao.site!;
    // 3 peças × R$ 1,00 a mais, com a folga do arredondamento para ,90.
    expect(site.lucroKitCentavos - site.lucroSeparadoCentavos).toBeGreaterThanOrEqual(300);
    expect(site.lucroKitCentavos - site.lucroSeparadoCentavos).toBeLessThan(400);
  });

  it("quanto menor o ganho pedido, mais o cliente economiza por peça", () => {
    const refs = separado();
    const caro = sugerirPrecosVariacao(custoKit, 30, { ...config, kitGanhoExtraPorPecaCentavos: 300 }, refs);
    const barato = sugerirPrecosVariacao(custoKit, 30, { ...config, kitGanhoExtraPorPecaCentavos: 50 }, refs);
    expect(barato.comparacao.site!.economiaPorPecaCentavos).toBeGreaterThan(caro.comparacao.site!.economiaPorPecaCentavos);
    expect(barato.siteCentavos!).toBeLessThan(caro.siteCentavos!);
  });

  it("ganho exagerado deixa o kit mais caro que separado e marca o aviso", () => {
    const s = sugerirPrecosVariacao(custoKit, 30, { ...config, kitGanhoExtraPorPecaCentavos: 10000 }, separado());
    expect(s.comparacao.site!.maisCaroQueSeparado).toBe(true);
  });

  it("peça sem preço no canal desliga a comparação daquele canal", () => {
    const refs = referenciasSeparado([{ ...peca, precoSiteCentavos: null }], 30, config);
    expect(refs.site).toBeNull();
    expect(refs.mercadoLivre).not.toBeNull();
    const s = sugerirPrecosVariacao(custoKit, 30, config, refs);
    expect(s.comparacao.site).toBeNull();
    expect(s.comparacao.mercadoLivre).not.toBeNull();
  });
});
