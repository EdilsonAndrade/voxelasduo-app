import type { CustoProducao } from "@/lib/models/produto";

/**
 * Valores do formulário de custo de produção — todos em texto
 * (reais/gramas/horas/%), convertidos ao salvar (EDI-92).
 *
 * Vive fora de `ProdutoForm.tsx` (que é `"use client"`) porque é usado tanto
 * pelo formulário (client) quanto pela página de edição (Server Component) —
 * uma função exportada de um módulo `"use client"` não pode ser chamada a
 * partir do servidor, mesmo sendo pura.
 */
export interface CustoProducaoFormValores {
  pesoPecaGramas: string;
  tempoImpressaoHoras: string;
  tempoMaoDeObraHoras: string;
  precoCarreteReais: string;
  pesoCarreteGramas: string;
  margemPerdaPercentual: string;
  /** Opcional — vazio = 0% (EDI-106). */
  taxaFalhaPercentual: string;
  /** Opcional — vazio = sem desgaste da máquina no custo. */
  precoImpressoraReais: string;
  vidaUtilImpressoraHoras: string;
  consumoEletricoKwh: string;
  tarifaEnergiaReais: string;
  valorHoraTrabalhoReais: string;
  custoEmbalagemReais: string;
  /** Opcional — vazio = R$ 0,00, sem acessório (EDI-108). */
  custoAcessoriosReais: string;
}

/**
 * Padrão para produto novo: valores fixos do parque de impressoras/insumos
 * atual do solicitante (impressora, filamento, energia, mão de obra,
 * embalagem) — só peso da peça e tempo de impressão ficam em branco, por
 * variarem a cada peça impressa.
 */
export const VAZIO_CUSTO_PRODUCAO: CustoProducaoFormValores = {
  pesoPecaGramas: "",
  tempoImpressaoHoras: "",
  tempoMaoDeObraHoras: "1",
  precoCarreteReais: "100.00",
  pesoCarreteGramas: "1000",
  margemPerdaPercentual: "",
  taxaFalhaPercentual: "",
  precoImpressoraReais: "",
  vidaUtilImpressoraHoras: "4000",
  consumoEletricoKwh: "0.15",
  tarifaEnergiaReais: "0.90",
  valorHoraTrabalhoReais: "1.00",
  custoEmbalagemReais: "5.00",
  custoAcessoriosReais: "",
};

/** Campos de custo de produção, na ordem exibida no formulário — `permiteZero` só vale para margem de perda. */
export const CAMPOS_CUSTO_PRODUCAO: Array<{
  chave: keyof CustoProducaoFormValores;
  label: string;
  permiteZero?: boolean;
}> = [
  { chave: "pesoPecaGramas", label: "peso da peça" },
  { chave: "tempoImpressaoHoras", label: "tempo de impressão" },
  { chave: "tempoMaoDeObraHoras", label: "tempo de mão de obra" },
  { chave: "precoCarreteReais", label: "preço do carretel de filamento" },
  { chave: "pesoCarreteGramas", label: "peso do carretel" },
  { chave: "margemPerdaPercentual", label: "margem de perda", permiteZero: true },
  { chave: "consumoEletricoKwh", label: "consumo elétrico" },
  { chave: "tarifaEnergiaReais", label: "tarifa de energia" },
  { chave: "valorHoraTrabalhoReais", label: "valor da hora de trabalho" },
  { chave: "custoEmbalagemReais", label: "custo de embalagem" },
];

function numeroDeTexto(valor: string): number {
  return Number(valor.trim().replace(",", "."));
}

/** Campos de custo de produção ainda não preenchidos (ou inválidos) — usado para não calcular um COGS incompleto/enganoso (FR-011). */
export function camposCustoProducaoFaltando(form: CustoProducaoFormValores): string[] {
  const faltando: string[] = [];
  for (const { chave, label, permiteZero } of CAMPOS_CUSTO_PRODUCAO) {
    const bruto = form[chave].trim();
    if (bruto === "") {
      faltando.push(label);
      continue;
    }
    const numero = numeroDeTexto(bruto);
    if (!Number.isFinite(numero) || (permiteZero ? numero < 0 : numero <= 0)) {
      faltando.push(label);
    }
  }
  const impressora = form.precoImpressoraReais.trim();
  if (impressora !== "") {
    const preco = numeroDeTexto(impressora);
    if (!Number.isFinite(preco) || preco < 0) faltando.push("preço da impressora");
    else if (preco > 0 && !(numeroDeTexto(form.vidaUtilImpressoraHoras) > 0)) {
      faltando.push("vida útil da impressora");
    }
  }

  const falha = form.taxaFalhaPercentual.trim();
  if (falha !== "") {
    const numero = numeroDeTexto(falha);
    if (!Number.isFinite(numero) || numero < 0 || numero >= 100) {
      faltando.push("taxa de falha (entre 0 e 99,9%)");
    }
  }
  const acessorios = form.custoAcessoriosReais.trim();
  if (acessorios !== "") {
    const numero = numeroDeTexto(acessorios);
    if (!Number.isFinite(numero) || numero < 0) {
      faltando.push("custo de acessórios");
    }
  }
  return faltando;
}

/** Converte o formulário de custo de produção para `CustoProducao` (centavos) — retorna `null` se algum campo estiver faltando/inválido. */
export function montarCustoProducao(form: CustoProducaoFormValores): CustoProducao | null {
  if (camposCustoProducaoFaltando(form).length > 0) return null;

  const centavos = (texto: string) => Math.round(numeroDeTexto(texto) * 100);
  const temImpressora = numeroDeTexto(form.precoImpressoraReais || "0") > 0;

  return {
    pesoPecaGramas: numeroDeTexto(form.pesoPecaGramas),
    tempoImpressaoHoras: numeroDeTexto(form.tempoImpressaoHoras),
    tempoMaoDeObraHoras: numeroDeTexto(form.tempoMaoDeObraHoras),
    precoCarreteCentavos: centavos(form.precoCarreteReais),
    pesoCarreteGramas: numeroDeTexto(form.pesoCarreteGramas),
    margemPerdaPercentual: numeroDeTexto(form.margemPerdaPercentual),
    taxaFalhaPercentual:
      form.taxaFalhaPercentual.trim() === "" ? 0 : numeroDeTexto(form.taxaFalhaPercentual),
    // Sem preço da impressora não há desgaste: 1 centavo em 1.000.000 h arredonda
    // para R$ 0,00 e ainda passa na validação do backend, que exige > 0.
    precoImpressoraCentavos: temImpressora ? centavos(form.precoImpressoraReais) : 1,
    vidaUtilImpressoraHoras: temImpressora ? numeroDeTexto(form.vidaUtilImpressoraHoras) : 1_000_000,
    consumoEletricoKwh: numeroDeTexto(form.consumoEletricoKwh),
    tarifaEnergiaCentavos: centavos(form.tarifaEnergiaReais),
    valorHoraTrabalhoCentavos: centavos(form.valorHoraTrabalhoReais),
    custoEmbalagemCentavos: centavos(form.custoEmbalagemReais),
    custoAcessoriosCentavos:
      form.custoAcessoriosReais.trim() === "" ? 0 : centavos(form.custoAcessoriosReais),
  };
}

/** Converte um `CustoProducao` já salvo (centavos) de volta para o formulário em texto — usado ao editar um produto. */
export function custoProducaoParaFormulario(custo?: CustoProducao): CustoProducaoFormValores {
  if (!custo) return VAZIO_CUSTO_PRODUCAO;

  const reais = (centavos: number) => (centavos / 100).toFixed(2);
  // Preço simbólico (1 centavo) / vida útil gigante = custo salvo sem desgaste.
  const semDesgaste = custo.precoImpressoraCentavos <= 1 || custo.vidaUtilImpressoraHoras >= 1_000_000;

  return {
    pesoPecaGramas: String(custo.pesoPecaGramas),
    tempoImpressaoHoras: String(custo.tempoImpressaoHoras),
    tempoMaoDeObraHoras: String(custo.tempoMaoDeObraHoras),
    precoCarreteReais: reais(custo.precoCarreteCentavos),
    pesoCarreteGramas: String(custo.pesoCarreteGramas),
    margemPerdaPercentual: String(custo.margemPerdaPercentual),
    taxaFalhaPercentual:
      custo.taxaFalhaPercentual ? String(custo.taxaFalhaPercentual) : "",
    precoImpressoraReais: semDesgaste ? "" : reais(custo.precoImpressoraCentavos),
    vidaUtilImpressoraHoras: semDesgaste ? "4000" : String(custo.vidaUtilImpressoraHoras),
    consumoEletricoKwh: String(custo.consumoEletricoKwh),
    tarifaEnergiaReais: reais(custo.tarifaEnergiaCentavos),
    valorHoraTrabalhoReais: reais(custo.valorHoraTrabalhoCentavos),
    custoEmbalagemReais: reais(custo.custoEmbalagemCentavos),
    custoAcessoriosReais: custo.custoAcessoriosCentavos ? reais(custo.custoAcessoriosCentavos) : "",
  };
}
