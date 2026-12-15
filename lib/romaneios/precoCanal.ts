import type { CalculadoraValoresV2 } from "@/lib/models/calculoPreco";
import { calcularPrecoPorMargem, type FaixaTaxa } from "@/lib/produtos/calculadoraRapida";
import { montarCanal, NOME_CANAL, type CanalVenda } from "@/lib/produtos/canaisCalculadora";

/** Canal de venda usado para precificar o romaneio — o mesmo da calculadora. */
export type CanalRomaneio = CanalVenda;

export const CANAIS_ROMANEIO: CanalRomaneio[] = ["direta", "shopee", "mercadoLivre"];

export const ROTULO_CANAL_ROMANEIO: Record<CanalRomaneio, string> = NOME_CANAL;

/** Canal padrão do romaneio: a feira é venda direta. */
export const CANAL_ROMANEIO_PADRAO: CanalRomaneio = "direta";

export function canalValido(valor: unknown): valor is CanalRomaneio {
  return typeof valor === "string" && (CANAIS_ROMANEIO as string[]).includes(valor);
}

/** O que um canal cobra, no formato leve que a tela do romaneio recebe do servidor. */
export interface TaxasCanalRomaneio {
  faixas: FaixaTaxa[];
  /** Anúncio pago embutido no preço (0 na venda direta). */
  anuncioPercentual: number;
  /** Frete grátis/cupom por pedido — entra no custo junto com a peça. */
  custoVendaCentavos: number;
}

/**
 * Tudo que a tela precisa para repetir a conta da calculadora sem carregar o
 * cálculo inteiro: o custo da peça, a margem pedida e as taxas de cada canal.
 * Com isso o romaneio recalcula o preço na hora quando muda o canal ou quando
 * o lojista lança um insumo a mais na linha (sacolinha, etiqueta da feira).
 */
export interface BasePrecoRomaneio {
  custoCentavos: number;
  margemPercentual: number;
  impostoPercentual: number;
  canais: Partial<Record<CanalRomaneio, TaxasCanalRomaneio>>;
}

/** Monta a base a partir de um custo já calculado e dos valores que dão as taxas dos canais. */
export function basePrecoDeCusto(
  custoCentavos: number,
  margemPercentual: number,
  valores: CalculadoraValoresV2,
  anuncioPercentual = 0
): BasePrecoRomaneio | null {
  if (!(custoCentavos > 0) || !(margemPercentual >= 0 && margemPercentual < 100)) return null;
  const imposto = Number(valores.precificacao?.impostoPercentual ?? "0");
  const canais: Partial<Record<CanalRomaneio, TaxasCanalRomaneio>> = {};
  for (const nome of CANAIS_ROMANEIO) {
    const canal = montarCanal(nome, valores);
    if (!canal) continue;
    canais[nome] = {
      faixas: canal.faixas,
      anuncioPercentual: nome === "direta" ? 0 : anuncioPercentual,
      custoVendaCentavos: canal.custoVendaCentavos,
    };
  }
  return {
    custoCentavos,
    margemPercentual,
    impostoPercentual: Number.isFinite(imposto) && imposto >= 0 && imposto < 100 ? imposto : 0,
    canais,
  };
}

/**
 * Preço da calculadora no canal, já com os insumos a mais da linha somados ao
 * custo da peça. `null` quando o canal não tem taxas ou não há preço possível
 * (margem alta demais para as faixas do canal).
 */
export function precoDoCanal(
  base: BasePrecoRomaneio | null | undefined,
  canal: CanalRomaneio,
  extrasCentavos = 0
): number | null {
  const taxas = base?.canais?.[canal];
  if (!base || !taxas) return null;
  return calcularPrecoPorMargem({
    custoCentavos: base.custoCentavos + Math.max(0, extrasCentavos) + taxas.custoVendaCentavos,
    faixas: taxas.faixas,
    margemPrecoPercentual: base.margemPercentual,
    anuncioPercentual: taxas.anuncioPercentual,
    impostoPercentual: base.impostoPercentual,
  });
}
