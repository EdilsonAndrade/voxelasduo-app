import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import CalculadoraRapida from "@/components/admin/CalculadoraRapida";
import CalculosSalvos from "@/components/admin/CalculosSalvos";
import styles from "@/components/admin/admin.module.css";
import { buscarTaxasCanais } from "@/lib/configuracoes/repository";
import { paraCalculadora } from "@/lib/financeiro/insumos";
import { listarInsumos } from "@/lib/financeiro/insumosRepository";
import { dadosDoKitParaCalculadora } from "@/lib/kits/repository";
import { valoresDoKit, valoresDoProduto, valoresDoTempoImpressao } from "@/lib/produtos/calculadoraDoProduto";
import { totalMinutos } from "@/lib/producao/planosImpressao";
import { buscarPlano } from "@/lib/producao/planosImpressaoRepository";
import { normalizarValores } from "@/lib/produtos/calculadoraValores";
import { buscarCalculoDoProduto, buscarCalculoPreco, listarCalculosPreco } from "@/lib/produtos/calculosPreco";
import { extrasJaUsados } from "@/lib/produtos/extrasUsados";
import { calcularCustoProducao } from "@/lib/produtos/custoProducao";
import { buscarProdutoPorId } from "@/lib/produtos/repository";
import { buscarVariacao, nomeComVariacao } from "@/lib/produtos/variacoes";
import { custoProducaoDaVariacao } from "@/lib/produtos/variacoesRepository";

// Precisa do padrão global de taxas atual — não pode ser pré-renderizada no build.
export const dynamic = "force-dynamic";

export default async function CalculadoraPrecoPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; produto?: string; planoImpressao?: string; kit?: string; variacao?: string }>;
}) {
  const { id, produto: produtoParam, planoImpressao: planoParam, kit: kitParam, variacao: variacaoParam } = await searchParams;

  // Kit do montador (specs/037): já virou produto = caminho do produto; sem preço = volta ao kit.
  const kitAvulso = !id && !produtoParam && !planoParam && kitParam ? await dadosDoKitParaCalculadora(kitParam) : null;
  // Kit sem itens ou sem preço não tem o que calcular. Antes isso mandava de
  // volta para o kit sem dizer nada e parecia que o botão não funcionava;
  // agora a tela explica o motivo (specs/041).
  let kitBloqueado: string | null = null;
  if (!id && !produtoParam && !planoParam && kitParam) {
    if (!kitAvulso) notFound();
    if (kitAvulso.detalhe.produtoId) redirect(`/admin/produtos/calculadora?produto=${kitAvulso.detalhe.produtoId}`);
    if (!kitAvulso.custoProducao) kitBloqueado = "o kit está sem itens";
    else if (kitAvulso.detalhe.precoCentavos === null) kitBloqueado = "o kit ainda não tem um preço escolhido e salvo";
  }

  if (kitBloqueado && kitParam) {
    return (
      <div className="container">
        <div className={styles.bar}>
          <h1>Calculadora de preço</h1>
        </div>
        <p className={styles.fieldError}>
          Não dá para abrir este kit na calculadora: {kitBloqueado}.
        </p>
        <p>
          <Link href={`/admin/kits/${kitParam}`} className={styles.btnPrimary}>
            Voltar ao kit e resolver
          </Link>
        </p>
      </div>
    );
  }

  // Vindo de um produto: reabre o cálculo dele, se já houver; senão começa um com os dados do cadastro.
  // Variação de kit (specs/041): o cálculo é por variação.
  if (!id && produtoParam) {
    const existente = await buscarCalculoDoProduto(produtoParam, variacaoParam);
    if (existente) redirect(`/admin/produtos/calculadora?id=${existente._id!.toString()}`);
  }

  const [taxasGlobais, calculos, calculo, planoAvulso, insumosCadastrados] = await Promise.all([
    buscarTaxasCanais(),
    listarCalculosPreco(),
    id ? buscarCalculoPreco(id) : null,
    // Item do Tempo de Impressão que ainda não é produto (specs/035).
    !id && !produtoParam && planoParam ? buscarPlano(planoParam) : null,
    // Catálogo de insumos: filamento fica fora (o preço do kg é digitado na seção Impressão).
    listarInsumos(),
  ]);
  const insumos = insumosCadastrados.filter((i) => i.categoria !== "filamento").map(paraCalculadora);
  // Itens de custo extra digitados em cálculos anteriores, para não redigitar o preço (specs/041).
  const extrasUsados = extrasJaUsados(calculos);

  if (id && !calculo) notFound();
  if (planoParam && !id && !produtoParam) {
    if (!planoAvulso) notFound();
    // Já virou produto: segue o caminho do produto (reabre o cálculo dele, se houver).
    if (planoAvulso.produtoId) redirect(`/admin/produtos/calculadora?produto=${planoAvulso.produtoId}`);
  }

  const produtoId = calculo ? calculo.produtoId : produtoParam;
  const produto = produtoId ? await buscarProdutoPorId(produtoId) : null;
  if (!calculo && produtoParam && !produto) notFound();

  const variacaoId = calculo ? calculo.variacaoId : variacaoParam;
  const variacao = produto && variacaoId ? buscarVariacao(produto, variacaoId) : undefined;
  if (!calculo && variacaoParam && !variacao) notFound();
  const custoVariacao = variacao ? await custoProducaoDaVariacao(variacao) : null;

  const custoBase = variacao ? custoVariacao : produto?.custoProducao;
  const custoCadastro = custoBase ? calcularCustoProducao(custoBase).totalCentavos : null;
  const produtoVinculado = produto
    ? {
        id: produto._id!.toString(),
        custoCadastroCentavos: custoCadastro !== null && Number.isFinite(custoCadastro) ? custoCadastro : null,
      }
    : undefined;

  return (
    <div className="container">
      <div className={styles.bar}>
        <h1>
          {calculo
            ? `Calculadora de preço: ${calculo.nome}`
            : produto
              ? `Calculadora de preço: ${nomeComVariacao(produto.nome, variacao?.nome)}`
              : planoAvulso
                ? `Calculadora de preço: ${planoAvulso.nome}`
                : kitAvulso
                  ? `Calculadora de preço: ${kitAvulso.detalhe.nome}`
                  : "Calculadora de preço"}
        </h1>
        <div className={styles.barAcoes}>
          {(calculo || produto || planoAvulso || kitAvulso) && (
            <Link href="/admin/produtos/calculadora" className={styles.btnGhost}>
              + Novo cálculo
            </Link>
          )}
          <Link href="/admin/produtos" className={styles.btnGhost}>
            Voltar aos produtos
          </Link>
        </div>
      </div>
      <CalculosSalvos
        abertoId={id}
        calculos={calculos.map((c) => ({
          id: c._id!.toString(),
          nome: c.nome,
          alturaCm: c.valores?.alturaCm?.trim() || undefined,
          atualizadoEm: c.atualizadoEm.toISOString(),
          virouProduto: Boolean(c.produtoId),
        }))}
      />
      <CalculadoraRapida
        key={id ?? (produto ? `produto-${produtoVinculado!.id}-${variacao?.id ?? ""}` : planoAvulso ? `plano-${planoParam}` : kitAvulso ? `kit-${kitParam}` : "novo")}
        planoImpressaoId={planoAvulso ? planoParam : undefined}
        taxasGlobais={taxasGlobais}
        produtoVinculado={produtoVinculado}
        insumos={insumos}
        extrasUsados={extrasUsados}
        calculoInicial={
          calculo
            ? {
                id: calculo._id!.toString(),
                nome: calculo.nome,
                linkModelo3d: calculo.linkModelo3d,
                linkShopee: calculo.linkShopee,
                linkMercadoLivre: calculo.linkMercadoLivre,
                // Cálculos antigos (custo por peça) chegam já convertidos para a versão 2.
                valores: normalizarValores(calculo.valores),
                produtoId: calculo.produtoId,
                variacaoId: calculo.variacaoId,
              }
            : produto && variacao
              ? {
                  // Variação de kit (specs/041): custo agregado das peças. Só usa preço alvo quando a
                  // variação já tem preço da Shopee — sem ele, o alvo copiaria o preço do site para
                  // Shopee e Mercado Livre; pela margem, cada canal recebe o próprio preço.
                  nome: nomeComVariacao(produto.nome, variacao.nome),
                  linkModelo3d: produto.linkModelo3d,
                  valores: custoVariacao
                    ? valoresDoKit(custoVariacao, variacao.precosCanais?.shopee ?? 0)
                    : valoresDoProduto({ ...produto, custoProducao: undefined, preco: variacao.preco, precosCanais: variacao.precosCanais }),
                  produtoId: produtoVinculado!.id,
                  variacaoId: variacao.id,
                }
            : produto
              ? {
                  // Ainda não salvo: ao salvar, o cálculo nasce já ligado ao produto.
                  nome: produto.nome,
                  linkModelo3d: produto.linkModelo3d,
                  valores: valoresDoProduto(produto),
                  produtoId: produtoVinculado!.id,
                }
              : planoAvulso
                ? {
                    // Ainda não salvo: nome e tempo vêm do Tempo de Impressão.
                    nome: planoAvulso.nome ?? "",
                    valores: valoresDoTempoImpressao(totalMinutos(planoAvulso.itens)),
                  }
                : kitAvulso
                  ? {
                      // Ainda não salvo: custo agregado e preço vêm do montador de kits.
                      nome: kitAvulso.detalhe.nome,
                      valores: valoresDoKit(kitAvulso.custoProducao!, kitAvulso.detalhe.precoCentavos!),
                    }
                  : undefined
        }
      />
    </div>
  );
}
