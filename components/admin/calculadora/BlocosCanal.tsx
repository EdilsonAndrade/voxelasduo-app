"use client";

import { useState } from "react";
import BotaoCopiar from "../BotaoCopiar";
import styles from "../admin.module.css";
import calc from "../calculadoraRapida.module.css";
import type { AnuncioCalculadoraValores } from "@/lib/models/calculoPreco";
import {
  calcularCustoMaximo,
  calcularKit,
  calcularLimiteAnuncio,
  calcularPrecoPorMargem,
  calcularRetornoVerba,
  compararComConcorrente,
  detalharVenda,
  faixaDoPreco,
} from "@/lib/produtos/calculadoraRapida";
import {
  agruparPorLimiteShopee,
  descontoParaCheioInflado,
  LIMITE_VARIACAO_SHOPEE,
  menorCheioParaUmAnuncio,
  sugerirEscadaDoAnuncio,
} from "@/lib/produtos/anuncioShopee";
import type { ResultadoCalculadora, ResultadoCanal } from "@/lib/produtos/resultadoCalculadora";
import { calcularVerbaDesconto, descontoMaximoNoPiso, simularDesconto, type CupomLoja } from "@/lib/produtos/verbaDesconto";
import { formatarAcos, formatarRoas, reais } from "./formato";

/**
 * O que digitar na tela de criar campanha: a meta (ROAS na Shopee, ACOS no
 * Mercado Livre) e o orçamento diário em R$ — um valor de teste para começar e
 * o teto que vende a produção do mês inteira pelo anúncio (acima disso falta peça).
 */
function PreencherCampanha({
  ehMl,
  roas,
  custoPorVendaCentavos,
  pecasMes,
  diasMes,
  verbaMesCentavos,
  onUsarVerba,
}: {
  ehMl: boolean;
  roas: number;
  custoPorVendaCentavos: number;
  pecasMes: number;
  diasMes: number;
  verbaMesCentavos?: number;
  onUsarVerba?: (reais: string) => void;
}) {
  const dias = diasMes > 0 ? diasMes : 30;
  const tetoMensalCentavos = pecasMes > 0 ? custoPorVendaCentavos * pecasMes : 0;
  const tetoDiarioCentavos = Math.round(tetoMensalCentavos / dias);
  const inicioDiarioCentavos = tetoDiarioCentavos > 0 ? Math.min(1500, tetoDiarioCentavos) : 1000;
  const verbaDiariaCentavos = verbaMesCentavos ? Math.round(verbaMesCentavos / dias) : 0;
  const plataforma = ehMl ? "Mercado Ads" : "Shopee Ads";

  return (
    <div className={calc.verbaSugerida}>
      <strong>O que digitar ao criar a campanha no {plataforma}:</strong>
      <ol className={calc.passosCampanha}>
        <li>
          No campo <em>{ehMl ? "ACOS objetivo" : "Meta de ROAS"}</em>, digite{" "}
          <strong className={calc.valorCampanha}>{ehMl ? formatarAcos(roas) : formatarRoas(roas)}</strong>
        </li>
        <li>
          No campo <em>Orçamento diário</em>, digite{" "}
          {verbaDiariaCentavos > 0 ? (
            <>
              <strong className={calc.valorCampanha}>{reais(verbaDiariaCentavos)}</strong> (sua verba de {reais(verbaMesCentavos!)} ÷ {dias} dias)
            </>
          ) : (
            <>
              <strong className={calc.valorCampanha}>{reais(inicioDiarioCentavos)}</strong> para começar
            </>
          )}
        </li>
      </ol>
      <span className={styles.mlLinkAviso}>
        Cada venda pelo anúncio gasta ~{reais(custoPorVendaCentavos)}.
        {tetoDiarioCentavos > 0 &&
          ` Depois de 7 a 15 dias, se o ROAS real estiver no verde, pode subir o orçamento até ${reais(tetoDiarioCentavos)}/dia (${reais(tetoMensalCentavos)}/mês) — é o que vende as ${pecasMes} peças do mês. Mais que isso falta peça.`}
      </span>
      {onUsarVerba && tetoMensalCentavos > 0 && (
        <button type="button" className={styles.btnGhost} onClick={() => onUsarVerba(((inicioDiarioCentavos * dias) / 100).toFixed(2))}>
          Usar {reais(inicioDiarioCentavos)}/dia ({reais(inicioDiarioCentavos * dias)}/mês) como verba
        </button>
      )}
    </div>
  );
}

interface Contexto {
  ehMl: boolean;
  r: ResultadoCanal;
  res: ResultadoCalculadora;
  anuncio: AnuncioCalculadoraValores;
  verbaCentavos: number;
  diasMes: number;
}

/** Anúncio embutido (passo a passo, tabela de ROAS, semáforo) ou do bolso (retorno da verba). */
export function AnuncioCanal({
  ehMl,
  r,
  res,
  anuncio,
  verbaCentavos,
  diasMes,
  onEscolherRoas,
  onUsarVerba,
}: Contexto & { onEscolherRoas: (roas: string) => void; onUsarVerba: (reais: string) => void }) {
  const roas = res.roas;
  const margem = res.margemPercentual;
  if (roas === null || margem === null || !r.venda || r.precoCentavos === null) return null;

  if (anuncio.modo === "embutido") {
    return (
      <div className={calc.anuncio}>
        <strong>Anúncio pago pelo comprador (já está no preço)</strong>
        <PreencherCampanha ehMl={ehMl} roas={roas} custoPorVendaCentavos={r.venda.anuncioCentavos} pecasMes={res.pecasMes} diasMes={diasMes} />
        <div className={calc.tabelaRoas}>
          <strong>Quer um preço menor? Suba a Meta de ROAS</strong>
          <span className={styles.mlLinkAviso}>
            ROAS maior = menos anúncio por venda = preço menor. Mas a {ehMl ? "plataforma" : "Shopee"} mostra menos o produto.
          </span>
          {[5, 8, 10, 15, 20].map((opcao) => {
            const preco = calcularPrecoPorMargem({
              custoCentavos: r.custoPedidoCentavos,
              faixas: r.canal.faixas,
              margemPrecoPercentual: margem,
              anuncioPercentual: 100 / opcao,
              impostoPercentual: res.impostoPercentual,
            });
            if (preco === null) return null;
            return (
              <button key={opcao} type="button" className={opcao === roas ? calc.opcaoRoasAtual : calc.opcaoRoas} onClick={() => onEscolherRoas(String(opcao))}>
                <span>{ehMl ? `ACOS ${formatarAcos(opcao)}` : `ROAS ${opcao}`}</span>
                <strong>{reais(preco)}</strong>
              </button>
            );
          })}
          {r.precoSemAnuncioCentavos !== null && <span className={styles.mlLinkAviso}>Sem anúncio: {reais(r.precoSemAnuncioCentavos)}</span>}
        </div>
        <strong>Depois, confira o ROAS real no painel:</strong>
        <span className={calc.semaforoVerde}>
          ROAS real {formatarRoas(roas)} ou mais: você ganha {margem}% ou mais
        </span>
        {r.limite?.roasPrejuizo != null && (
          <>
            <span className={calc.semaforoAmarelo}>
              Entre {formatarRoas(r.limite.roasPrejuizo)} e {formatarRoas(roas)}: lucra, mas menos de {margem}%
            </span>
            <span className={calc.roasPrejuizo}>Abaixo de {formatarRoas(r.limite.roasPrejuizo)}: prejuízo. Pause o anúncio.</span>
          </>
        )}
      </div>
    );
  }

  if (anuncio.modo === "bolso") {
    const custoVenda = Math.round(r.precoCentavos / roas);
    const retorno = calcularRetornoVerba({ verbaCentavos, roas, precoCentavos: r.precoCentavos, lucroPorPecaCentavos: r.venda.lucroCentavos });
    return (
      <div className={calc.anuncio}>
        <strong>Anúncio pago do seu bolso</strong>
        <PreencherCampanha
          ehMl={ehMl}
          roas={roas}
          custoPorVendaCentavos={custoVenda}
          pecasMes={res.pecasMes}
          diasMes={diasMes}
          verbaMesCentavos={verbaCentavos}
          onUsarVerba={onUsarVerba}
        />
        <span>
          Cada venda pelo anúncio custa ~{reais(custoVenda)} e deixa ~<strong>{reais(r.venda.lucroCentavos - custoVenda)}</strong> de lucro
        </span>
        {verbaCentavos > 0 ? (
          <>
            <span>
              {reais(verbaCentavos)} devem trazer ~<strong>{retorno.vendas} vendas</strong> ({reais(retorno.receitaCentavos)})
            </span>
            <span className={retorno.saldoCentavos >= 0 ? calc.semaforoVerde : calc.roasPrejuizo}>
              Lucro dessas vendas {reais(retorno.lucroVendasCentavos)} − verba {reais(verbaCentavos)} = {reais(retorno.saldoCentavos)}
            </span>
            {retorno.vendas > res.pecasMes && res.pecasMes > 0 && (
              <span className={calc.semaforoAmarelo}>Mais vendas que a sua produção do mês ({res.pecasMes} peças).</span>
            )}
          </>
        ) : (
          <span className={styles.mlLinkAviso}>Informe a verba do mês para ver o retorno.</span>
        )}
        {retorno.roasEquilibrio !== null && (
          <span className={calc.roasPrejuizo}>ROAS real abaixo de {formatarRoas(retorno.roasEquilibrio)}: o anúncio não se paga. Pause.</span>
        )}
      </div>
    );
  }
  return null;
}

/**
 * Kits 2/3/4 com a economia repartida (specs/041): o kit paga a taxa fixa uma
 * vez e usa uma embalagem só, e essa economia é dividida entre desconto para o
 * cliente e lucro a mais para você — nunca menos lucro por peça que o avulso.
 */
/** Tamanhos de kit sempre mostrados; o campo "outro tamanho" acrescenta um. */
const KITS_PADRAO = [2, 3, 4];

/** Mínimo e máximo aceitos no campo de outro tamanho de kit. */
export const KIT_MINIMO = 2;
export const KIT_MAXIMO = 100;

function precosKits(r: ResultadoCanal, res: ResultadoCalculadora, tamanhos: number[] = KITS_PADRAO) {
  const custo = res.custo!;
  return tamanhos.map((unidades) =>
    calcularKit({
      unidades,
      custoUnidadeCentavos: custo.totalCentavos,
      embalagemCentavos: custo.embalagemCentavos,
      custoVendaCentavos: r.canal.custoVendaCentavos,
      precoAvulsoCentavos: r.precoCentavos ?? 0,
      lucroAvulsoCentavos: r.venda?.lucroCentavos ?? 0,
      faixas: r.canal.faixas,
      anuncioPercentual: r.anuncioPercentual,
      impostoPercentual: res.impostoPercentual,
      repasseClientePercentual: res.kitRepasseClientePercentual,
      ganhoExtraPorPecaCentavos: res.kitGanhoExtraPorPecaCentavos,
    })
  );
}

/** Contra o concorrente: comparativo pagando o ROAS, lucro no preço dele, custo máximo e kit que bate. */
export function ConcorrenteCanal({
  ehMl,
  r,
  res,
  anuncio,
  precoConcorrenteCentavos,
  precoOfertaCentavos,
}: Omit<Contexto, "verbaCentavos" | "diasMes"> & { precoConcorrenteCentavos: number; precoOfertaCentavos: number }) {
  const margem = res.margemPercentual;
  if (precoConcorrenteCentavos <= 0 || margem === null || !res.custo) return null;

  const faixas = r.canal.faixas;
  const custo = r.custoPedidoCentavos;
  const imposto = res.impostoPercentual;
  const base = { faixas, custoCentavos: custo, anuncioPercentual: r.anuncioPercentual, impostoPercentual: imposto };
  const roasComparar = res.roas ?? 8;
  const precosDele = [
    { rotulo: "Normal", centavos: precoConcorrenteCentavos },
    ...(precoOfertaCentavos > 0 ? [{ rotulo: "Oferta relâmpago", centavos: precoOfertaCentavos }] : []),
  ];
  const vendaNoPreco = detalharVenda({ ...base, precoCentavos: precoConcorrenteCentavos });
  const custoMaximo =
    calcularCustoMaximo({ precoCentavos: precoConcorrenteCentavos, faixas, anuncioPercentual: r.anuncioPercentual, margemPrecoPercentual: margem, impostoPercentual: imposto }) -
    r.canal.custoVendaCentavos;
  const precoMinimo = calcularPrecoPorMargem({ ...base, margemPrecoPercentual: 0 });
  const vendaSemAnuncio = detalharVenda({ ...base, anuncioPercentual: 0, precoCentavos: precoConcorrenteCentavos });
  const limite = calcularLimiteAnuncio({
    precoCentavos: precoConcorrenteCentavos,
    taxaCentavos: vendaSemAnuncio.taxaCentavos + vendaSemAnuncio.impostoCentavos,
    custoCentavos: custo,
    margemMinimaPrecoPercentual: margem,
  });
  const kitQueBate = precosKits(r, res).find((k) => k.precoCentavos !== null && Math.ceil(k.precoCentavos / k.unidades) <= precoConcorrenteCentavos);

  return (
    <div className={calc.concorrente}>
      <strong>Contra o concorrente ({reais(precoConcorrenteCentavos)})</strong>
      <span className={styles.mlLinkAviso}>
        Comparativo pagando anúncio com {ehMl ? `ACOS ${formatarAcos(roasComparar)}` : `ROAS ${formatarRoas(roasComparar)}`}
        {anuncio.modo === "embutido" ? "" : " (a sua meta, mesmo sem anúncio escolhido)"}.
      </span>
      <div className={calc.tabelaKitsRolagem}>
        <table className={calc.tabelaKits}>
          <thead>
            <tr>
              <th scope="col">Preço dele</th>
              <th scope="col">Nosso com {margem}%</th>
              <th scope="col">Para igualar o dele</th>
            </tr>
          </thead>
          <tbody>
            {precosDele.map((p) => {
              const c = compararComConcorrente({
                precoConcorrenteCentavos: p.centavos,
                custoCentavos: custo,
                faixas,
                roas: roasComparar,
                margemPrecoPercentual: margem,
                impostoPercentual: imposto,
              });
              const ganhamos = c.diferencaCentavos !== null && c.diferencaCentavos <= 0;
              return (
                <tr key={p.rotulo}>
                  <th scope="row">
                    {reais(p.centavos)}
                    <span className={calc.cadaUm}>{p.rotulo}</span>
                  </th>
                  <td>
                    {c.nossoPrecoCentavos !== null ? reais(c.nossoPrecoCentavos) : "impossível"}
                    {c.diferencaCentavos !== null && (
                      <span className={ganhamos ? calc.ganhamos : calc.perdemos}>
                        {ganhamos ? `${reais(-c.diferencaCentavos)} mais barato` : `${reais(c.diferencaCentavos)} mais caro`}
                      </span>
                    )}
                  </td>
                  <td>
                    {ganhamos ? (
                      <span className={calc.ganhamos}>Já ganhamos. No preço dele a margem sobe para {c.margemNoPrecoDelePercentual.toFixed(0)}%</span>
                    ) : c.lucroNoPrecoDeleCentavos > 0 ? (
                      <span>
                        Baixar a margem para <strong>{Math.floor(c.margemNoPrecoDelePercentual)}%</strong> ({reais(c.lucroNoPrecoDeleCentavos)} por peça)
                      </span>
                    ) : (
                      <span className={calc.perdemos}>
                        Não dá: com esse anúncio o mínimo sem lucro é {c.precoEmpateCentavos !== null ? reais(c.precoEmpateCentavos) : "impossível"}. Suba o ROAS ou baixe o custo.
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <span className={vendaNoPreco.lucroCentavos >= 0 ? undefined : calc.roasPrejuizo}>
        Vendendo por {reais(precoConcorrenteCentavos)} você {vendaNoPreco.lucroCentavos >= 0 ? "ganha" : "perde"}{" "}
        <strong>{reais(Math.abs(vendaNoPreco.lucroCentavos))}</strong> por peça ({vendaNoPreco.margemPrecoPercentual.toFixed(0)}%)
      </span>
      {precoOfertaCentavos > 0 &&
        (() => {
          const v = detalharVenda({ ...base, precoCentavos: precoOfertaCentavos });
          return (
            <span className={v.lucroCentavos >= 0 ? calc.semaforoAmarelo : calc.roasPrejuizo}>
              Na oferta relâmpago dele ({reais(precoOfertaCentavos)}) você {v.lucroCentavos >= 0 ? "ainda ganharia" : "perderia"}{" "}
              <strong>{reais(Math.abs(v.lucroCentavos))}</strong> por peça ({v.margemPrecoPercentual.toFixed(0)}%)
            </span>
          );
        })()}
      {precoMinimo !== null && <span>Abaixo de {reais(precoMinimo)} você tem prejuízo.</span>}
      {limite.roasMinimo !== null ? (
        <span className={calc.semaforoVerde}>
          Vendendo no preço dele com {margem}% de lucro, dá para anunciar com{" "}
          {ehMl ? `ACOS objetivo até ${formatarAcos(limite.roasMinimo)}` : `Meta de ROAS ${formatarRoas(limite.roasMinimo)}`} (até{" "}
          {reais(limite.tetoAnuncioCentavos)} de anúncio por venda).
        </span>
      ) : (
        <span className={calc.semaforoAmarelo}>No preço dele não sobra nada para anúncio com {margem}% de lucro.</span>
      )}
      <span>
        Para ganhar {margem}% nesse preço, sua peça teria que custar{" "}
        {custoMaximo > 0 ? (
          <>
            no máximo <strong>{reais(custoMaximo)}</strong> (hoje custa {reais(res.custo.totalCentavos)})
          </>
        ) : (
          <strong>menos que zero — impossível</strong>
        )}
      </span>
      {r.precoCentavos !== null && r.precoCentavos > precoConcorrenteCentavos && (
        <span className={kitQueBate ? calc.semaforoVerde : calc.semaforoAmarelo}>
          {kitQueBate
            ? `Kit com ${kitQueBate.unidades} sai ${reais(Math.ceil(kitQueBate.precoCentavos! / kitQueBate.unidades))} cada — mais barato que ele por unidade.`
            : "Nem em kit fica mais barato que ele por unidade. Concorra com qualidade, fotos e cores, não com preço."}
        </span>
      )}
    </div>
  );
}

/** Avulso e kits 2/3/4 com a economia repartida: preço cheio e o mesmo desconto de loja em todos. */
export function KitsCanal({
  r,
  res,
  anuncio,
  verbaCentavos,
  pisoPercentual,
  cupomLoja,
}: {
  r: ResultadoCanal;
  res: ResultadoCalculadora;
  anuncio: AnuncioCalculadoraValores;
  verbaCentavos: number;
  /** Piso de lucro (% do preço) que limita o desconto. */
  pisoPercentual: number;
  /** Cupom de loja do canal (só Shopee) — entra no preço pago em todas as linhas. */
  cupomLoja: CupomLoja | null;
}) {
  const [outroTexto, setOutroTexto] = useState("");
  if (!res.custo || r.precoCentavos === null || !r.venda) return null;
  const verba = anuncio.modo === "bolso" && r.canal.canal !== "direta" ? verbaCentavos : 0;
  const lucroAvulsoPeca = r.venda.lucroCentavos;

  // Outro tamanho de kit, digitado na hora (Kit 5, Kit 10...) — entra como mais
  // uma linha das duas tabelas, com a mesma conta dos kits fixos.
  const outroLimpo = outroTexto.trim();
  const outroNumero = Number(outroLimpo);
  const outroValido =
    outroLimpo !== "" && Number.isInteger(outroNumero) && outroNumero >= KIT_MINIMO && outroNumero <= KIT_MAXIMO;
  const outroInvalido = outroLimpo !== "" && !outroValido;
  const extra = outroValido && !KITS_PADRAO.includes(outroNumero) ? [outroNumero] : [];
  const tamanhos = [...KITS_PADRAO, ...extra].sort((a, b) => a - b);

  const linhas = [
    {
      unidades: 1,
      custoPedidoCentavos: r.custoPedidoCentavos,
      precoCentavos: r.precoCentavos as number | null,
      precoSeparadoCentavos: r.precoCentavos,
      descontoPercentual: 0,
      descontoPorPecaCentavos: 0,
      maisCaroQueSeparado: false,
    },
    ...precosKits(r, res, tamanhos),
  ];

  const detalhes = linhas.flatMap((k) => {
    if (k.precoCentavos === null) return [];
    const digitado = extra.includes(k.unidades);
    const preco = k.precoCentavos;
    const base = {
      faixas: r.canal.faixas,
      custoCentavos: k.custoPedidoCentavos,
      anuncioPercentual: r.anuncioPercentual,
      impostoPercentual: res.impostoPercentual,
    };
    const lucroEm = (precoCentavos: number) => detalharVenda({ ...base, precoCentavos }).lucroCentavos;
    const verbaLinha = calcularVerbaDesconto({ precoCentavos: preco, pisoPercentual, cupomLoja, lucroEm });
    return [
      {
        unidades: k.unidades,
        preco,
        precoSeparado: k.precoSeparadoCentavos,
        descontoKitPercentual: k.descontoPercentual,
        descontoPorPeca: k.descontoPorPecaCentavos,
        maisCaro: k.maisCaroQueSeparado,
        rotulo: k.unidades === 1 ? "Avulso" : `Kit ${k.unidades}`,
        digitado,
        porPeca: Math.ceil(preco / k.unidades),
        faixa: faixaDoPreco(r.canal.faixas, preco),
        lucroPedido: lucroEm(preco),
        pedidosMes: Math.floor(res.pecasMes / k.unidades),
        verbaLinha,
        lucroEm,
        // Até onde este anúncio sozinho poderia descer sem furar o piso.
        maximo: descontoMaximoNoPiso(verbaLinha, lucroEm),
      },
    ];
  });

  /**
   * Degrau de faixa: ao passar do teto (R$ 79,99 na Shopee), a taxa fixa do
   * canal sobe mais do que a comissão cai. O kit maior fica mais caro POR PEÇA
   * que um kit menor e deixa de ser vantagem para o cliente — é o momento de
   * parar de aumentar o kit (ou de aceitar ganhar menos nele).
   */
  let melhorPorPeca = Number.POSITIVE_INFINITY;
  let melhorLinha = detalhes[0];
  let degrau: { linha: (typeof detalhes)[number]; melhor: (typeof detalhes)[number] } | null = null;
  const piores = new Set<number>();

  for (const k of detalhes) {
    if (k.unidades > 1 && k.porPeca > melhorPorPeca) {
      piores.add(k.unidades);
      // O primeiro kit que piora, e só quando a taxa fixa da faixa dele é maior.
      if (degrau === null && k.faixa.fixaCentavos > melhorLinha.faixa.fixaCentavos) {
        degrau = { linha: k, melhor: melhorLinha };
      }
    }
    if (k.porPeca < melhorPorPeca) {
      melhorPorPeca = k.porPeca;
      melhorLinha = k;
    }
  }

  // Promoção de loja é o MESMO % em todos os anúncios: quem manda é o avulso,
  // que é o mais apertado. Empurrar cada kit até o máximo dele derrubaria o
  // preço por peça e faria o kit parecer pior do que é.
  const descontoLoja = detalhes[0]?.maximo?.descontoPercentual ?? null;

  // Regra dos 4× da Shopee: a Shopee compara os preços CHEIOS das variações do
  // mesmo anúncio. Estourar recusa o anúncio inteiro, então a tabela já diz
  // onde cortar (specs/041).
  const ehShopee = r.canal.canal === "shopee";
  const grupos = ehShopee ? agruparPorLimiteShopee(detalhes.map((k) => ({ unidades: k.unidades, precoCentavos: k.preco }))) : [];
  const maiorCheio = detalhes.reduce((maior, k) => Math.max(maior, k.preco), 0);
  const cheioParaUmSo = menorCheioParaUmAnuncio(maiorCheio);
  const avulsoPago = detalhes[0]?.maximo?.precoFinalCentavos ?? detalhes[0]?.preco ?? 0;
  const descontoInflado = descontoParaCheioInflado(avulsoPago, cheioParaUmSo);
  const nomeDaLinha = (unidades: number) => (unidades === 1 ? "Avulso" : `Kit ${unidades}`);

  /**
   * Anúncio com uma ou duas variações não ajuda ninguém a subir de kit. Para
   * esses, calcula o preço de TODO tamanho até o maior e sugere uma escada que
   * cabe no limite — o 5/15/30 que a concorrência usa.
   */
  const maiorKit = detalhes.reduce((maior, k) => Math.max(maior, k.unidades), 1);
  const candidatas =
    ehShopee && grupos.some((g) => g.variacoes.length < 3)
      ? precosKits(r, res, Array.from({ length: Math.max(0, Math.min(maiorKit, KIT_MAXIMO) - 1) }, (_, i) => i + 2))
          .flatMap((kit) => (kit.precoCentavos === null ? [] : [{ unidades: kit.unidades, precoCentavos: kit.precoCentavos }]))
      : [];
  const escadaDoGrupo = (maiorCentavos: number) => sugerirEscadaDoAnuncio(candidatas, maiorCentavos);
  const repasse = res.kitRepasseClientePercentual;
  const ganhoExtra = res.kitGanhoExtraPorPecaCentavos;

  /** Lucro por peça do kit contra o do avulso ("+110%") — o que o kit acrescenta ao seu bolso. */
  const contraAvulso = (lucroPeca: number, lucroPecaAvulso: number) => {
    if (lucroPecaAvulso <= 0) return null;
    const variacao = Math.round(((lucroPeca - lucroPecaAvulso) / lucroPecaAvulso) * 100);
    if (variacao === 0) return <span className={calc.cadaUm}>igual ao avulso</span>;
    return (
      <span className={variacao > 0 ? calc.kitGanho : calc.kitPerda}>
        {variacao > 0 ? "+" : ""}
        {variacao}% vs avulso
      </span>
    );
  };

  return (
    <div className={calc.kits}>
      <strong>Avulso ou em kit?</strong>
      <span className={styles.mlLinkAviso}>
        O kit é um anúncio só: paga a taxa fixa do canal uma vez e usa uma embalagem só.{" "}
        {ganhoExtra !== null ? (
          <>
            Você quer <b>{reais(ganhoExtra)} a mais de lucro em cada peça</b> do kit; todo o resto da economia vira desconto para o
            cliente.
          </>
        ) : (
          <>
            Dessa economia, <b>{repasse.toFixed(0)}% vira desconto para o cliente</b> e o resto vira lucro a mais para você.
          </>
        )}{" "}
        Mês = as {res.pecasMes} peças da produção vendidas desse jeito{verba > 0 ? ", já tirando a verba do bolso" : ""}.
      </span>

      <div className={calc.kitOutro}>
        <label htmlFor={`kitOutro-${r.canal.canal}`}>Ver outro tamanho de kit</label>
        <input
          id={`kitOutro-${r.canal.canal}`}
          inputMode="numeric"
          placeholder="Ex: 10"
          value={outroTexto}
          onChange={(e) => setOutroTexto(e.target.value)}
          aria-invalid={outroInvalido || undefined}
        />
        <span>peças</span>
        {outroInvalido ? (
          <small className={styles.fieldError}>
            Digite um número inteiro de {KIT_MINIMO} a {KIT_MAXIMO}.
          </small>
        ) : (
          <small>Entra como mais uma linha nas duas tabelas, pronta para cadastrar no canal.</small>
        )}
      </div>

      <div className={calc.tabelaKitsRolagem}>
        <table className={calc.tabelaKits}>
          <thead>
            <tr>
              <th scope="col">Venda</th>
              <th scope="col">Preço</th>
              <th scope="col">Cliente economiza</th>
              <th scope="col">Lucro / pedido</th>
              <th scope="col">Lucro / peça</th>
              <th scope="col">Bruto no mês</th>
              <th scope="col">Líquido no mês</th>
            </tr>
          </thead>
          <tbody>
            {detalhes.map((k) => {
              const liquidoMes = k.lucroPedido * k.pedidosMes - verba;
              const lucroPeca = Math.round(k.lucroPedido / k.unidades);
              return (
                <tr key={k.unidades} className={k.digitado ? calc.kitLinhaDigitada : undefined}>
                  <th scope="row">{k.rotulo}</th>
                  <td>
                    {reais(k.preco)}
                    {k.unidades > 1 && (
                      <span className={piores.has(k.unidades) ? calc.kitPerda : calc.cadaUm}>{reais(k.porPeca)} cada</span>
                    )}
                  </td>
                  <td className={k.maisCaro ? calc.roasPrejuizo : undefined}>
                    {k.unidades === 1 ? (
                      "—"
                    ) : k.maisCaro ? (
                      <>
                        {reais(-k.descontoPorPeca)} a mais
                        <span className={calc.cadaUm}>por peça: sem vantagem nenhuma</span>
                      </>
                    ) : (
                      <>
                        <strong>{reais(k.descontoPorPeca)}</strong> por peça
                        <span className={calc.cadaUm}>
                          {k.descontoKitPercentual.toFixed(1)}% · {reais(k.precoSeparado - k.preco)} no pedido
                        </span>
                      </>
                    )}
                  </td>
                  <td>{reais(k.lucroPedido)}</td>
                  <td>
                    {reais(lucroPeca)}
                    {k.unidades > 1 && contraAvulso(lucroPeca, lucroAvulsoPeca)}
                  </td>
                  <td>{k.pedidosMes > 0 ? reais(k.preco * k.pedidosMes) : "—"}</td>
                  <td className={liquidoMes < 0 && k.pedidosMes > 0 ? calc.roasPrejuizo : undefined}>
                    {k.pedidosMes > 0 ? (
                      <strong>{reais(liquidoMes)}</strong>
                    ) : (
                      <span className={calc.cadaUm}>a produção do mês não dá um kit</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {degrau && (
        <span className={calc.avisoDegrau}>
          <strong>
            ⚠ Pare no {melhorLinha.rotulo}: a partir do {degrau.linha.rotulo} o cliente paga MAIS por peça.
          </strong>
          O {degrau.linha.rotulo} custa {reais(degrau.linha.preco)} e passa do teto de{" "}
          {reais(degrau.melhor.faixa.ateCentavos ?? 0)} da tabela do canal: a taxa fixa sobe de{" "}
          {reais(degrau.melhor.faixa.fixaCentavos)} para {reais(degrau.linha.faixa.fixaCentavos)} e come a economia do kit. Por peça
          ele sai {reais(degrau.linha.porPeca)}, contra {reais(melhorPorPeca)} do {melhorLinha.rotulo}. Para vender kits maiores
          assim mesmo, baixe o &quot;Ganhar a mais por peça no kit&quot; só para eles.
        </span>
      )}

      {ehShopee && grupos.length > 0 && (
        <div className={calc.kitsDesconto}>
          <strong>Em quantos anúncios isto cabe na Shopee</strong>
          <span className={styles.mlLinkAviso}>
            A Shopee recusa o anúncio quando o preço cheio da variação mais cara dividido pelo da mais barata passa de{" "}
            {LIMITE_VARIACAO_SHOPEE}×. Ela compara os preços cheios, não o que o cliente paga.
          </span>

          {grupos.length === 1 ? (
            <span className={calc.semaforoVerde}>
              ✔ Tudo cabe num anúncio só: de {reais(grupos[0].menorCentavos)} a {reais(grupos[0].maiorCentavos)} ({grupos[0].razao.toFixed(2)}×).
            </span>
          ) : (
            <>
              <span className={calc.semaforoAmarelo}>
                Não cabe num anúncio só ({(maiorCheio / (grupos[0]?.menorCentavos || 1)).toFixed(2)}×). Divida assim:
              </span>
              <ul className={calc.listaAnuncios}>
                {grupos.map((g, i) => {
                  const escada = g.variacoes.length < 3 ? escadaDoGrupo(g.maiorCentavos) : [];
                  const novos = escada.filter((e) => !g.variacoes.some((v) => v.unidades === e.unidades));
                  const razaoEscada =
                    escada.length > 1 ? escada[escada.length - 1].precoCentavos / escada[0].precoCentavos : null;
                  return (
                    <li key={g.menorCentavos}>
                      <span className={calc.anuncioLinha}>
                        <strong>Anúncio {i + 1}</strong>
                        <span>{g.variacoes.map((v) => nomeDaLinha(v.unidades)).join(" · ")}</span>
                        <em>
                          {reais(g.menorCentavos)} a {reais(g.maiorCentavos)} · {g.razao.toFixed(2)}×
                        </em>
                      </span>
                      {novos.length > 0 && razaoEscada !== null && (
                        <span className={calc.anuncioEscada}>
                          Sozinho ele não faz ninguém subir de kit. Monte assim:{" "}
                          <b>{escada.map((e) => nomeDaLinha(e.unidades)).join(" · ")}</b> ({reais(escada[0].precoCentavos)} a{" "}
                          {reais(escada[escada.length - 1].precoCentavos)} · {razaoEscada.toFixed(2)}×). Digite{" "}
                          {novos.map((e) => `${nomeDaLinha(e.unidades)} em ${reais(e.precoCentavos)}`).join(" e ")} no campo acima
                          para ver a conta de cada um.
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {descontoInflado !== null && (
                <span className={styles.mlLinkAviso}>
                  Para tudo ficar num anúncio só, o menor precisaria ser anunciado por <b>{reais(cheioParaUmSo)}</b> (
                  {reais(maiorCheio)} ÷ {LIMITE_VARIACAO_SHOPEE}) e levar <b>{descontoInflado.toFixed(1)}% de desconto</b>, para o
                  cliente continuar pagando {reais(avulsoPago)}. É o que os concorrentes fazem: a comissão é cobrada sobre o que o
                  cliente paga, não sobre o preço cheio. Acima de uns 70% de desconto a Shopee costuma barrar — aí dividir em dois
                  anúncios é mais seguro.
                </span>
              )}
            </>
          )}
        </div>
      )}

      {descontoLoja !== null && descontoLoja > 0 && (
        <div className={calc.kitsDesconto}>
          <strong>O que digitar em cada anúncio e quanto de desconto dar</strong>
          <span className={styles.mlLinkAviso}>
            Uma promoção de loja usa o <b>mesmo {descontoLoja.toFixed(1)}%</b> em todos os anúncios — é o máximo que o avulso
            aguenta sem furar o piso de {pisoPercentual.toFixed(0)}%, e ele é o mais apertado.
            {cupomLoja ? ` O cupom de loja de ${cupomLoja.percentual.toFixed(1)}% desconta por cima disso.` : ""} Nos kits esse mesmo
            desconto sobra bem mais, porque cada peça custa menos: é aí que o kit ganha.
          </span>
          <div className={calc.tabelaKitsRolagem}>
            <table className={calc.tabelaKits}>
              <thead>
                <tr>
                  <th scope="col">Venda</th>
                  <th scope="col">Digite no anúncio</th>
                  <th scope="col">Desconto a dar</th>
                  <th scope="col">Cliente paga</th>
                  <th scope="col">Lucro / pedido</th>
                  <th scope="col">Lucro / peça</th>
                  <th scope="col">Líquido no mês</th>
                </tr>
              </thead>
              <tbody>
                {detalhes.map((k) => {
                  const simulacao = simularDesconto(k.verbaLinha, descontoLoja, k.lucroEm);
                  if (simulacao === null) {
                    return (
                      <tr key={k.unidades} className={k.digitado ? calc.kitLinhaDigitada : undefined}>
                        <th scope="row">{k.rotulo}</th>
                        <td colSpan={6} className={calc.roasPrejuizo}>
                          Não dá para dar esse desconto neste anúncio.
                        </td>
                      </tr>
                    );
                  }
                  const pago = simulacao.precoFinalCentavos;
                  const lucroPedido = simulacao.lucroCentavos;
                  const lucroPeca = Math.round(lucroPedido / k.unidades);
                  const liquidoMes = lucroPedido * k.pedidosMes - verba;
                  const avulso = detalhes[0];
                  const simulacaoAvulso = simularDesconto(avulso.verbaLinha, descontoLoja, avulso.lucroEm);
                  const lucroPecaAvulso = simulacaoAvulso ? Math.round(simulacaoAvulso.lucroCentavos / avulso.unidades) : 0;
                  const folga = k.maximo ? k.maximo.descontoPercentual - descontoLoja : 0;
                  return (
                    <tr key={k.unidades} className={k.digitado ? calc.kitLinhaDigitada : undefined}>
                      <th scope="row">{k.rotulo}</th>
                      <td>
                        <span className={styles.valorCopiavel}>
                          <strong>{reais(k.preco)}</strong>
                          <BotaoCopiar centavos={k.preco} oQue={`preço cheio do ${k.rotulo}`} />
                        </span>
                        <span className={calc.cadaUm}>preço cheio do anúncio</span>
                      </td>
                      <td>
                        {descontoLoja.toFixed(1)}%
                        {folga >= 0.1 ? (
                          <span className={calc.kitGanho}>pode até {k.maximo!.descontoPercentual.toFixed(1)}%</span>
                        ) : (
                          <span className={calc.cadaUm}>no limite do piso</span>
                        )}
                      </td>
                      <td>
                        <span className={styles.valorCopiavel}>
                          {reais(pago)}
                          <BotaoCopiar centavos={pago} oQue={`o que o cliente paga no ${k.rotulo}`} />
                        </span>
                        {k.unidades > 1 && <span className={calc.cadaUm}>{reais(Math.ceil(pago / k.unidades))} cada</span>}
                      </td>
                      <td>{reais(lucroPedido)}</td>
                      <td className={simulacao.abaixoDoPiso ? calc.roasPrejuizo : undefined}>
                        {reais(lucroPeca)}
                        {k.unidades > 1 && contraAvulso(lucroPeca, lucroPecaAvulso)}
                      </td>
                      <td className={liquidoMes < 0 && k.pedidosMes > 0 ? calc.roasPrejuizo : undefined}>
                        {k.pedidosMes > 0 ? <strong>{reais(liquidoMes)}</strong> : <span className={calc.cadaUm}>—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <span className={styles.mlLinkAviso}>
            &quot;Pode até&quot; é o quanto aquele anúncio sozinho aguenta descer sem furar o piso — use numa oferta relâmpago só
            daquele kit, não na promoção da loja inteira.
          </span>
        </div>
      )}
    </div>
  );
}
