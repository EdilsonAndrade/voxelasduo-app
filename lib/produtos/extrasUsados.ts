import type { CalculadoraValores, CategoriaExtra, ExtraCalculadora } from "@/lib/models/calculoPreco";

/**
 * Custo extra que já foi digitado em algum cálculo, pronto para reaproveitar
 * (specs/041). Nem todo item vira insumo do financeiro: saco bolha, adesivo e
 * afins costumam ser digitados direto na calculadora, e aí o preço fica preso
 * naquele cálculo. Esta lista traz os itens de volta, com o preço mais recente.
 */
export interface ExtraUsado {
  /** Nome normalizado — identifica a opção e evita o mesmo item duas vezes. */
  chave: string;
  /** Nome como foi digitado da última vez. */
  item: string;
  precoReais: string;
  categoria: CategoriaExtra;
  /** Em quantos cálculos o item aparece — ordena os mais usados primeiro. */
  vezes: number;
}

/** Máximo de itens oferecidos, para a lista não virar um catálogo inteiro. */
const LIMITE = 40;

/** "Saco Plástico  Bolha " → "saco plastico bolha": minúsculas, sem acento e sem espaço sobrando. */
export function chaveDoExtra(item: string): string {
  return item
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function precoValido(precoReais: string): boolean {
  const numero = Number((precoReais ?? "").trim().replace(",", "."));
  return Number.isFinite(numero) && numero > 0;
}

function extrasDoCalculo(valores: CalculadoraValores | undefined): ExtraCalculadora[] {
  // Cálculos antigos (v1) não têm `impressao`; os novos podem estar sem extras.
  return valores && "impressao" in valores ? (valores.impressao?.extras ?? []) : [];
}

/**
 * Itens de custo extra já usados nos cálculos, sem repetir e com o preço do
 * cálculo mais recente. Recebe os cálculos já ordenados do mais recente para o
 * mais antigo (é como `listarCalculosPreco` devolve), porque o primeiro que
 * aparece é o que define nome, preço e categoria.
 *
 * Fica de fora: item sem nome, preço vazio ou zerado, e item que veio do
 * catálogo de insumos (`insumoId`) — esse já aparece na lista de insumos.
 */
export function extrasJaUsados(calculos: Array<{ valores?: CalculadoraValores }>): ExtraUsado[] {
  const porChave = new Map<string, ExtraUsado>();

  for (const calculo of calculos) {
    // Um item repetido no mesmo cálculo conta uma vez só.
    const vistosAqui = new Set<string>();

    for (const extra of extrasDoCalculo(calculo.valores)) {
      if (extra.insumoId) continue;
      const chave = chaveDoExtra(extra.item ?? "");
      if (chave === "" || !precoValido(extra.precoReais)) continue;

      const existente = porChave.get(chave);
      if (existente) {
        if (!vistosAqui.has(chave)) existente.vezes += 1;
      } else {
        porChave.set(chave, {
          chave,
          item: extra.item.trim(),
          precoReais: extra.precoReais.trim().replace(",", "."),
          categoria: extra.categoria,
          vezes: 1,
        });
      }
      vistosAqui.add(chave);
    }
  }

  return [...porChave.values()]
    .sort((a, b) => b.vezes - a.vezes || a.item.localeCompare(b.item, "pt-BR"))
    .slice(0, LIMITE);
}

/** "R$ 0,60" — e até 4 casas quando o preço tem fração de centavo ("R$ 0,1333"). */
export function precoDoExtra(precoReais: string): string {
  const numero = Number((precoReais ?? "").trim().replace(",", "."));
  if (!Number.isFinite(numero)) return "";
  const redondo = Math.abs(numero * 100 - Math.round(numero * 100)) < 0.005;
  return numero.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: redondo ? 2 : 4,
  });
}
