import { fugirDaZonaMorta, KIT_REPASSE_PADRAO_PERCENTUAL } from "./calculadoraRapida";
import {
  anuncioCanal,
  calcularPrecoPorLucroCanal,
  calcularPrecoSugeridoCanal,
  comissaoCanal,
  type TaxaCanal,
} from "./canais";
import { arredondarPara90Acima } from "./precoLista";
import { cupomLojaReal, type CupomLoja } from "./verbaDesconto";

/** Taxas e margens da loja usadas no preço sugerido da variação de kit (serializável para o cliente). */
export interface ConfigSugestaoVariacao {
  site: TaxaCanal;
  shopee: TaxaCanal;
  mercadoLivre: TaxaCanal;
  /** Margem desejada (% do preço) — site e Mercado Livre, que vendem sem desconto. */
  margemDesejadaPercentual: number;
  /** Piso de lucro (% do preço pago) — vale na Shopee depois do cupom e do desconto. */
  margemMinimaPercentual: number;
  /** Cupom de loja da Shopee (o de 3%) — `null` = sem cupom. */
  cupomLoja: CupomLoja | null;
  /**
   * Da economia do kit (uma taxa fixa só, uma embalagem só), quanto vira
   * desconto para o cliente, em % — o resto vira lucro a mais. Ausente = 50%
   * (specs/041).
   */
  kitRepasseClientePercentual?: number;
  /**
   * Quanto você quer ganhar a mais, em centavos, em CADA peça do kit, além do
   * que ganha vendendo a peça sozinha. Preenchido, manda no preço e o repasse
   * em % é ignorado: todo o resto da economia vira desconto para o cliente.
   */
  kitGanhoExtraPorPecaCentavos?: number | null;
}

/**
 * Peça de uma variação do jeito que ela é vendida sozinha: o custo dela com a
 * embalagem própria e o preço avulso de cada canal. Qualquer preço `null`
 * desliga a comparação daquele canal (o kit volta para a régua da margem).
 */
export interface PecaSeparada {
  quantidade: number;
  custoCentavos: number | null;
  precoSiteCentavos: number | null;
  precoShopeeCentavos: number | null;
  precoMercadoLivreCentavos: number | null;
}

/** O que dá comprar as peças separadas num canal: o que o cliente paga e o lucro somado. */
export interface ReferenciaSeparado {
  /** Soma dos preços cheios das peças × quantidade. */
  precoCheioCentavos: number;
  /** O que o cliente pagaria de fato (na Shopee, já com desconto e cupom). */
  precoPagoCentavos: number;
  /** Lucro somado de vender as peças separadas, medido no preço pago. */
  lucroCentavos: number;
  /** Peças do kit somadas (3 de A + 2 de B = 5) — base do ganho por peça. */
  quantidadeTotal: number;
}

export interface ReferenciasSeparado {
  site: ReferenciaSeparado | null;
  mercadoLivre: ReferenciaSeparado | null;
  shopee: ReferenciaSeparado | null;
}

/** Como o kit se compara a comprar as peças separadas, num canal. */
export interface ComparacaoSeparado {
  /** O que o cliente pagaria comprando peça a peça. */
  precoSeparadoCentavos: number;
  /** Quanto ele economiza levando o kit (negativo = o kit saiu mais caro). */
  economiaClienteCentavos: number;
  descontoPercentual: number;
  lucroKitCentavos: number;
  lucroSeparadoCentavos: number;
  /** Quanto o cliente economiza em cada peça levando o kit. */
  economiaPorPecaCentavos: number;
  /** `true` = o kit ficou mais caro que comprar peça a peça. */
  maisCaroQueSeparado: boolean;
}

export interface SugestaoShopee {
  /** Preço cheio para cadastrar no anúncio (o "de"). */
  cheioCentavos: number;
  descontoPercentual: number;
  cupomLojaCentavos: number;
  descontoCentavos: number;
  /** O que o cliente paga com o desconto + o cupom de loja. */
  pagoCentavos: number;
  /** Lucro sobre o preço pago, já sem a taxa da Shopee da faixa do preço pago. */
  lucroCentavos: number;
  margemPercentual: number;
  /** Preço pago passa de R$ 79,99: a Shopee cobra a taxa fixa maior. */
  acimaDe80: boolean;
}

export interface SugestaoVariacao {
  siteCentavos: number | null;
  mercadoLivreCentavos: number | null;
  shopee: SugestaoShopee | null;
  /** Comparação com comprar separado — `null` no canal em que falta preço de alguma peça. */
  comparacao: {
    site: ComparacaoSeparado | null;
    mercadoLivre: ComparacaoSeparado | null;
    shopee: ComparacaoSeparado | null;
  };
}

function lucroNoPreco(taxa: TaxaCanal, custoCentavos: number, precoCentavos: number): number {
  return precoCentavos - custoCentavos - comissaoCanal(taxa, precoCentavos) - anuncioCanal(taxa, precoCentavos);
}

function simularShopee(
  cheioCentavos: number,
  custoCentavos: number,
  descontoPercentual: number,
  config: ConfigSugestaoVariacao
): SugestaoShopee {
  const cupomLojaCentavos = cupomLojaReal(cheioCentavos, config.cupomLoja);
  const descontoCentavos = Math.round((cheioCentavos * descontoPercentual) / 100);
  const pagoCentavos = cheioCentavos - cupomLojaCentavos - descontoCentavos;
  const lucroCentavos = lucroNoPreco(config.shopee, custoCentavos, pagoCentavos);
  return {
    cheioCentavos,
    descontoPercentual,
    cupomLojaCentavos,
    descontoCentavos,
    pagoCentavos,
    lucroCentavos,
    margemPercentual: pagoCentavos > 0 ? (lucroCentavos / pagoCentavos) * 100 : 0,
    acimaDe80: pagoCentavos > 7999,
  };
}

/**
 * Preço cheio da Shopee que, depois do desconto (relâmpago/promoção, em % do
 * cheio) e do cupom de loja, ainda deixa o piso de lucro sobre o que o cliente
 * paga — com a taxa da faixa do preço pago. Termina em ,90. `null` = não há
 * preço possível (taxa + piso + desconto ≥ 100%).
 */
export function sugerirShopee(
  custoCentavos: number,
  descontoPercentual: number,
  config: ConfigSugestaoVariacao
): SugestaoShopee | null {
  if (!(custoCentavos > 0) || !(descontoPercentual >= 0) || descontoPercentual >= 90) return null;
  const pagoMinimo = calcularPrecoSugeridoCanal(custoCentavos, config.margemMinimaPercentual, config.shopee);
  if (pagoMinimo === null) return null;

  const cupomPercentual = config.cupomLoja?.percentual ?? 0;
  const fator = 1 - (descontoPercentual + cupomPercentual) / 100;
  if (fator <= 0) return null;

  // Ponto de partida pela conta direta; depois sobe de R$ 1 em R$ 1 até o piso
  // valer de verdade (teto do cupom e troca de faixa da Shopee mudam a conta).
  let cheio = arredondarPara90Acima(Math.ceil(pagoMinimo / fator));
  for (let tentativa = 0; tentativa < 500; tentativa += 1) {
    const simulacao = simularShopee(cheio, custoCentavos, descontoPercentual, config);
    if (simulacao.margemPercentual >= config.margemMinimaPercentual - 0.005) return simulacao;
    cheio += 100;
  }
  return null;
}

/**
 * O que as peças rendem vendidas separadas em cada canal — a referência do
 * preço do kit (specs/041). Na Shopee o que o cliente paga e o lucro são
 * medidos depois do desconto e do cupom de loja, como na sugestão do kit.
 * Canal com alguma peça sem preço ou sem custo volta `null`.
 */
export function referenciasSeparado(
  pecas: PecaSeparada[],
  descontoShopeePercentual: number,
  config: ConfigSugestaoVariacao
): ReferenciasSeparado {
  const vazio: ReferenciasSeparado = { site: null, mercadoLivre: null, shopee: null };
  if (pecas.length === 0) return vazio;

  const acumular = (
    precoDaPeca: (p: PecaSeparada) => number | null,
    pagoDoCheio: (cheioCentavos: number) => number,
    lucroDoPago: (pagoCentavos: number, custoCentavos: number) => number
  ): ReferenciaSeparado | null => {
    let precoCheioCentavos = 0;
    let precoPagoCentavos = 0;
    let lucroCentavos = 0;
    let quantidadeTotal = 0;
    for (const peca of pecas) {
      const cheio = precoDaPeca(peca);
      if (cheio === null || !(cheio > 0) || peca.custoCentavos === null || !(peca.quantidade > 0)) return null;
      const pago = pagoDoCheio(cheio);
      precoCheioCentavos += cheio * peca.quantidade;
      precoPagoCentavos += pago * peca.quantidade;
      lucroCentavos += lucroDoPago(pago, peca.custoCentavos) * peca.quantidade;
      quantidadeTotal += peca.quantidade;
    }
    return { precoCheioCentavos, precoPagoCentavos, lucroCentavos, quantidadeTotal };
  };

  const semDesconto = (cheio: number) => cheio;
  const lucroDoCanal = (taxa: TaxaCanal) => (pago: number, custo: number) => lucroNoPreco(taxa, custo, pago);
  // Shopee: o cliente paga o cheio menos o cupom de loja e o desconto do anúncio.
  const pagoNaShopee = (cheio: number) =>
    cheio - cupomLojaReal(cheio, config.cupomLoja) - Math.round((cheio * descontoShopeePercentual) / 100);

  return {
    site: acumular((p) => p.precoSiteCentavos, semDesconto, lucroDoCanal(config.site)),
    mercadoLivre: acumular((p) => p.precoMercadoLivreCentavos, semDesconto, lucroDoCanal(config.mercadoLivre)),
    shopee:
      descontoShopeePercentual >= 0 && descontoShopeePercentual < 90
        ? acumular((p) => p.precoShopeeCentavos, pagoNaShopee, lucroDoCanal(config.shopee))
        : null,
  };
}

function repasseValido(config: ConfigSugestaoVariacao): number {
  const bruto = config.kitRepasseClientePercentual;
  return bruto === undefined || !Number.isFinite(bruto) || bruto < 0 || bruto > 100 ? KIT_REPASSE_PADRAO_PERCENTUAL : bruto;
}

function comparar(referencia: ReferenciaSeparado, pagoKitCentavos: number, lucroKitCentavos: number): ComparacaoSeparado {
  const economiaClienteCentavos = referencia.precoPagoCentavos - pagoKitCentavos;
  return {
    precoSeparadoCentavos: referencia.precoPagoCentavos,
    economiaClienteCentavos,
    descontoPercentual: referencia.precoPagoCentavos > 0 ? (economiaClienteCentavos / referencia.precoPagoCentavos) * 100 : 0,
    lucroKitCentavos,
    lucroSeparadoCentavos: referencia.lucroCentavos,
    economiaPorPecaCentavos:
      referencia.quantidadeTotal > 0 ? Math.round(economiaClienteCentavos / referencia.quantidadeTotal) : 0,
    maisCaroQueSeparado: economiaClienteCentavos < 0,
  };
}

/**
 * Lucro que o kit tem de deixar: o das peças separadas mais o ganho por peça
 * pedido. `null` = sem alvo, o preço sai pela repartição em %.
 */
function lucroAlvoDoKit(referencia: ReferenciaSeparado, config: ConfigSugestaoVariacao): number | null {
  const extra = config.kitGanhoExtraPorPecaCentavos;
  if (extra === null || extra === undefined || !Number.isFinite(extra) || extra < 0) return null;
  return referencia.lucroCentavos + extra * referencia.quantidadeTotal;
}

/**
 * Preço de um canal sem desconto (site, Mercado Livre) repartindo a economia
 * do kit: parte da soma dos avulsos e devolve ao cliente `repasse`% do que o
 * kit economiza — o resto fica como lucro a mais. Nunca abaixo do preço da
 * margem desejada. Sem referência das peças, é só a régua da margem.
 */
function precoCanalSemDesconto(
  custoCentavos: number,
  taxa: TaxaCanal,
  referencia: ReferenciaSeparado | null,
  config: ConfigSugestaoVariacao
): { precoCentavos: number | null; comparacao: ComparacaoSeparado | null } {
  const porMargem = calcularPrecoSugeridoCanal(custoCentavos, config.margemDesejadaPercentual, taxa);
  if (porMargem === null) return { precoCentavos: null, comparacao: null };
  if (referencia === null) return { precoCentavos: arredondarPara90Acima(porMargem), comparacao: null };

  const alvo = lucroAlvoDoKit(referencia, config);
  let repartido: number;
  if (alvo !== null) {
    // Ganho por peça pedido manda: o preço é o que deixa esse lucro.
    repartido = calcularPrecoPorLucroCanal(custoCentavos, alvo, taxa) ?? porMargem;
  } else {
    const lucroIgual = calcularPrecoPorLucroCanal(custoCentavos, referencia.lucroCentavos, taxa);
    const economia = lucroIgual === null ? 0 : Math.max(0, referencia.precoCheioCentavos - lucroIgual);
    repartido = referencia.precoCheioCentavos - Math.round((economia * repasseValido(config)) / 100);
  }
  // O ,90 é cosmético; fugir da zona morta da faixa vale mais, então vem depois.
  const precoCentavos = fugirDaZonaMorta(arredondarPara90Acima(Math.max(repartido, porMargem)), taxa.faixas ?? [], taxa.anuncioPercentual ?? 0);

  return { precoCentavos, comparacao: comparar(referencia, precoCentavos, lucroNoPreco(taxa, custoCentavos, precoCentavos)) };
}

/**
 * Preço cheio da Shopee em que o kit, depois do desconto e do cupom, rende o
 * mesmo lucro das peças vendidas separadas. Sobe de R$ 1 em R$ 1 porque o teto
 * do cupom e a troca de faixa mudam a conta. `null` = não alcança.
 */
function cheioComLucroSeparado(
  custoCentavos: number,
  lucroAlvoCentavos: number,
  descontoPercentual: number,
  config: ConfigSugestaoVariacao
): number | null {
  const pagoAlvo = calcularPrecoPorLucroCanal(custoCentavos, lucroAlvoCentavos, config.shopee);
  if (pagoAlvo === null) return null;
  const fator = 1 - (descontoPercentual + (config.cupomLoja?.percentual ?? 0)) / 100;
  if (fator <= 0) return null;

  let cheio = Math.ceil(pagoAlvo / fator);
  for (let tentativa = 0; tentativa < 500; tentativa += 1) {
    if (simularShopee(cheio, custoCentavos, descontoPercentual, config).lucroCentavos >= lucroAlvoCentavos) return cheio;
    cheio += 100;
  }
  return null;
}

/** Preço sugerido de cada canal para uma variação com o custo informado. */
export function sugerirPrecosVariacao(
  custoCentavos: number,
  descontoShopeePercentual: number,
  config: ConfigSugestaoVariacao,
  separado: ReferenciasSeparado | null = null
): SugestaoVariacao {
  const semComparacao = { site: null, mercadoLivre: null, shopee: null };
  if (!(custoCentavos > 0)) {
    return { siteCentavos: null, mercadoLivreCentavos: null, shopee: null, comparacao: semComparacao };
  }

  const site = precoCanalSemDesconto(custoCentavos, config.site, separado?.site ?? null, config);
  const mercadoLivre = precoCanalSemDesconto(custoCentavos, config.mercadoLivre, separado?.mercadoLivre ?? null, config);

  // Shopee: o piso manda (o preço precisa aguentar o desconto) e, por cima
  // dele, vale a mesma repartição da economia quando há referência das peças.
  const noPiso = sugerirShopee(custoCentavos, descontoShopeePercentual, config);
  const referenciaShopee = separado?.shopee ?? null;
  let shopee = noPiso;
  let comparacaoShopee: ComparacaoSeparado | null = null;

  if (noPiso !== null && referenciaShopee !== null) {
    const alvo = lucroAlvoDoKit(referenciaShopee, config);
    let repartido: number;
    if (alvo !== null) {
      repartido = cheioComLucroSeparado(custoCentavos, alvo, descontoShopeePercentual, config) ?? noPiso.cheioCentavos;
    } else {
      const lucroIgual = cheioComLucroSeparado(custoCentavos, referenciaShopee.lucroCentavos, descontoShopeePercentual, config);
      const economia = lucroIgual === null ? 0 : Math.max(0, referenciaShopee.precoCheioCentavos - lucroIgual);
      repartido = referenciaShopee.precoCheioCentavos - Math.round((economia * repasseValido(config)) / 100);
    }
    shopee = simularShopee(
      arredondarPara90Acima(Math.max(repartido, noPiso.cheioCentavos)),
      custoCentavos,
      descontoShopeePercentual,
      config
    );
    // Na Shopee quem decide a faixa é o preço pago, não o cheio: se o pago cair
    // na zona morta, o teto da faixa paga mais a você e menos ao cliente.
    const pagoMelhor = fugirDaZonaMorta(shopee.pagoCentavos, config.shopee.faixas ?? [], config.shopee.anuncioPercentual ?? 0);
    if (pagoMelhor < shopee.pagoCentavos) {
      const fator = 1 - (descontoShopeePercentual + (config.cupomLoja?.percentual ?? 0)) / 100;
      if (fator > 0) shopee = simularShopee(arredondarPara90Acima(Math.ceil(pagoMelhor / fator)), custoCentavos, descontoShopeePercentual, config);
    }
    comparacaoShopee = comparar(referenciaShopee, shopee.pagoCentavos, shopee.lucroCentavos);
  }

  return {
    siteCentavos: site.precoCentavos,
    mercadoLivreCentavos: mercadoLivre.precoCentavos,
    shopee,
    comparacao: { site: site.comparacao, mercadoLivre: mercadoLivre.comparacao, shopee: comparacaoShopee },
  };
}
