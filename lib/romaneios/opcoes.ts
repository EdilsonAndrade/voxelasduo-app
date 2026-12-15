import type { CalculadoraValores } from "@/lib/models/calculoPreco";
import type { ItemImpressao } from "@/lib/models/planoImpressao";
import type { CustoProducao, PrecosCanaisProduto, TaxasCanaisProduto } from "@/lib/models/produto";
import type { OrigemItemRomaneio } from "@/lib/models/romaneio";
import { ganhoDaPlaca, ganhoDoConjunto, type PlacaGanho } from "@/lib/producao/ganhoImpressao";
import { valoresPadrao } from "@/lib/produtos/calculadoraPadrao";
import { normalizarValores } from "@/lib/produtos/calculadoraValores";
import { valoresDoProduto } from "@/lib/produtos/calculadoraDoProduto";
import { calcularCustoUnidade } from "@/lib/produtos/custoCalculadora";
import type { Produto } from "@/lib/models/produto";
import {
  basePrecoDeCusto,
  CANAL_ROMANEIO_PADRAO,
  precoDoCanal,
  type BasePrecoRomaneio,
  type CanalRomaneio,
} from "./precoCanal";

/** Uma peça que a busca do romaneio oferece. */
export interface OpcaoBuscaRomaneio {
  origem: Exclude<OrigemItemRomaneio, "livre">;
  origemId: string;
  nome: string;
  /** Preço sugerido — `null` = sem preço na origem (o lojista preenche). */
  precoCentavos: number | null;
  /** Preço que está publicado hoje em cada canal (site/anúncio) — só para comparar. */
  precoPublicadoCentavos: Partial<Record<CanalRomaneio, number>>;
  /** Custo, margem e taxas para recalcular o preço por canal e com insumos a mais. */
  base: BasePrecoRomaneio | null;
  /** Produto ainda não publicado no site (ajuda a reconhecer na lista). */
  rascunho?: boolean;
}

/** Cálculo de preço salvo que ainda não virou produto. */
export interface CalculoDaBusca {
  id: string;
  nome: string;
  produtoId?: string;
  valores: CalculadoraValores;
}

/** Produto como a busca do romaneio precisa dele. */
export interface ProdutoDaBusca {
  id: string;
  nome: string;
  precoCentavos: number;
  publicado: boolean;
  custoProducao?: CustoProducao;
  precosCanais?: PrecosCanaisProduto;
  taxasCanais?: TaxasCanaisProduto;
}

function placa(item: ItemImpressao): PlacaGanho {
  return {
    minutos: item.minutos,
    quantidade: item.quantidade ?? 1,
    pesoGramas: item.pesoGramas ?? NaN,
    margemPercentual: item.margemPercentual ?? NaN,
  };
}

/**
 * Preço de venda direta de um plano do Tempo de Impressão, o mesmo que a tela
 * mostra: uma parte = a placa; várias = o conjunto (uma peça de cada parte).
 * `null` enquanto faltar peso ou margem em alguma parte.
 */
export function precoVendaDiretaDoPlano(itens: ItemImpressao[]): number | null {
  if (itens.length === 0) return null;
  const ganho = itens.length === 1 ? ganhoDaPlaca(placa(itens[0])) : ganhoDoConjunto(itens.map(placa));
  return ganho?.canais.direta?.precoCentavos ?? null;
}

/**
 * Base de preço de um plano do Tempo de Impressão: o custo e a margem que a
 * tela do plano já usa, com as taxas padrão de cada canal.
 */
export function basePrecoDoPlano(itens: ItemImpressao[]): BasePrecoRomaneio | null {
  if (itens.length === 0) return null;
  const ganho = itens.length === 1 ? ganhoDaPlaca(placa(itens[0])) : ganhoDoConjunto(itens.map(placa));
  if (!ganho) return null;
  return basePrecoDeCusto(ganho.custoCentavos, ganho.margemPercentual, valoresPadrao());
}

/**
 * Base de preço de um produto cadastrado: o custo de produção dele vira a
 * impressão da mesa (mesma conversão da calculadora) e a margem é a do produto
 * quando houver override. As taxas dos canais são as padrão da calculadora.
 * `null` sem custo de produção — aí vale o preço publicado.
 */
export function basePrecoDoProduto(produto: ProdutoDaBusca): BasePrecoRomaneio | null {
  if (!produto.custoProducao) return null;
  const valores = valoresDoProduto({ custoProducao: produto.custoProducao, preco: produto.precoCentavos } as Produto);
  const custo = calcularCustoUnidade(valores.impressao);
  if (!custo) return null;
  const margemPadrao = Number(valores.margemMinimaPrecoPercentual ?? "25");
  const margem =
    produto.taxasCanais?.margemDesejadaPercentual ?? produto.taxasCanais?.margemMinimaPercentual ?? margemPadrao;
  const anuncio = produto.taxasCanais?.anuncio;
  const anuncioPercentual = anuncio?.ativo && anuncio.roasMeta > 0 ? 100 / anuncio.roasMeta : 0;
  return basePrecoDeCusto(custo.totalCentavos, margem, valores, anuncioPercentual);
}

/**
 * Base de preço de um cálculo salvo que ainda não é produto: o custo e a
 * margem são os do próprio cálculo, com as taxas que ele gravou em cada canal.
 */
export function basePrecoDoCalculo(valoresSalvos: CalculadoraValores): BasePrecoRomaneio | null {
  const valores = normalizarValores(valoresSalvos);
  const custo = calcularCustoUnidade(valores.impressao);
  if (!custo) return null;
  const margem = Number(valores.margemMinimaPrecoPercentual ?? "25");
  const roas = Number(valores.anuncio?.roasMeta);
  const anuncioPercentual = valores.anuncio?.modo === "embutido" && roas > 0 ? 100 / roas : 0;
  return basePrecoDeCusto(custo.totalCentavos, margem, valores, anuncioPercentual);
}

/**
 * Opções da busca única: produtos do catálogo e planos avulsos do Tempo de
 * Impressão. Plano ligado a produto fica de fora — vale o produto.
 */
export function opcoesDeBusca(
  produtos: ProdutoDaBusca[],
  planos: { id: string; produtoId?: string; nome?: string; itens: ItemImpressao[] }[],
  calculos: CalculoDaBusca[] = []
): OpcaoBuscaRomaneio[] {
  const deProdutos: OpcaoBuscaRomaneio[] = produtos.map((p) => {
    const site = p.precoCentavos > 0 ? p.precoCentavos : null;
    const publicado: Partial<Record<CanalRomaneio, number>> = {};
    if (site !== null) publicado.direta = site;
    const shopee = p.precosCanais?.shopee ?? site;
    if (shopee) publicado.shopee = shopee;
    const ml = p.precosCanais?.mercadoLivre ?? site;
    if (ml) publicado.mercadoLivre = ml;
    return {
      origem: "produto",
      origemId: p.id,
      nome: p.nome,
      precoCentavos: site,
      precoPublicadoCentavos: publicado,
      base: basePrecoDoProduto(p),
      ...(p.publicado ? {} : { rascunho: true }),
    };
  });
  const dePlanos: OpcaoBuscaRomaneio[] = planos
    .filter((plano) => !plano.produtoId)
    .map((plano) => ({
      origem: "tempoImpressao",
      origemId: plano.id,
      nome: plano.nome?.trim() || "Item sem nome",
      precoCentavos: precoVendaDiretaDoPlano(plano.itens),
      precoPublicadoCentavos: {},
      base: basePrecoDoPlano(plano.itens),
    }));
  // Cálculo que já virou produto fica de fora — vale o produto.
  const deCalculos: OpcaoBuscaRomaneio[] = calculos
    .filter((calculo) => !calculo.produtoId)
    .map((calculo) => {
      const base = basePrecoDoCalculo(calculo.valores);
      return {
        origem: "calculo" as const,
        origemId: calculo.id,
        nome: calculo.nome?.trim() || "Cálculo sem nome",
        precoCentavos: precoDoCanal(base, CANAL_ROMANEIO_PADRAO),
        precoPublicadoCentavos: {},
        base,
      };
    });

  return [...deProdutos, ...dePlanos, ...deCalculos].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
}
