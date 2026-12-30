/**
 * Leva o rascunho do painel para os campos do formulário (EDI-158, FR-029).
 *
 * Só escreve em estado de formulário: nada é salvo aqui (FR-030, AR-3). Salvar
 * continua sendo um ato explícito do vendedor, depois de ele reler o que a IA
 * escreveu — é esse o desenho da funcionalidade inteira.
 */

import type { Dimensoes, Titulos } from "./tipos";

/** Só a parte do formulário que o painel preenche. */
export interface CamposPreenchiveis {
  nome: string;
  tituloShopee: string;
  descricao: string;
  embalagemEnvio: {
    comprimentoCm: string;
    larguraCm: string;
    alturaCm: string;
  };
  /** As fotos já salvas no produto, na ordem da galeria e do anúncio. */
  fotos: string[];
}

/** O que o painel tem na tela na hora de aplicar, já com as edições do vendedor. */
export interface RascunhoAplicavel {
  titulos?: Titulos;
  descricao: string;
  dimensoes?: Dimensoes;
  /** URLs das imagens geradas que o vendedor marcou, já salvas no armazenamento. */
  fotosGeradas?: string[];
}

/**
 * Os campos de medida do formulário são texto (`inputMode="decimal"`), então o
 * número vira string aqui. `20` precisa virar `"20"`, e não `"20.0"`.
 */
function medidaParaCampo(valor: number | null | undefined): string | undefined {
  if (valor == null) return undefined;
  return String(valor);
}

/**
 * Devolve os campos com o rascunho aplicado.
 *
 * Não muta: recebe os valores atuais e devolve novos, como o resto do formulário
 * espera.
 *
 * Quando a origem das medidas é `unknown`, os três campos de medida ficam como
 * estavam (AR-1). O vendedor pode tê-los preenchido à mão antes de abrir o
 * painel, e apagar isso porque a IA não soube medir seria perder trabalho dele.
 *
 * As imagens geradas **somam** às fotos que já estavam, no fim e nessa ordem (FR-038).
 * Substituir seria destruir as fotos de verdade do produto — justamente as que o
 * serviço usou como base — e a primeira foto é a capa do anúncio, então entrar por
 * cima mudaria a capa sem o vendedor pedir.
 */
export function aplicarAoFormulario<T extends CamposPreenchiveis>(
  atuais: T,
  rascunho: RascunhoAplicavel
): T {
  const medidasConhecidas =
    rascunho.dimensoes !== undefined && rascunho.dimensoes.source !== "unknown";

  return {
    ...atuais,
    fotos: [...atuais.fotos, ...(rascunho.fotosGeradas ?? [])],
    nome: rascunho.titulos?.short ?? atuais.nome,
    tituloShopee: rascunho.titulos?.long ?? atuais.tituloShopee,
    descricao: rascunho.descricao || atuais.descricao,
    embalagemEnvio: {
      ...atuais.embalagemEnvio,
      comprimentoCm: medidasConhecidas
        ? medidaParaCampo(rascunho.dimensoes?.length_cm) ?? atuais.embalagemEnvio.comprimentoCm
        : atuais.embalagemEnvio.comprimentoCm,
      larguraCm: medidasConhecidas
        ? medidaParaCampo(rascunho.dimensoes?.width_cm) ?? atuais.embalagemEnvio.larguraCm
        : atuais.embalagemEnvio.larguraCm,
      alturaCm: medidasConhecidas
        ? medidaParaCampo(rascunho.dimensoes?.height_cm) ?? atuais.embalagemEnvio.alturaCm
        : atuais.embalagemEnvio.alturaCm,
    },
  };
}

/** Quais campos "Aplicar ao produto" sobrescreve, para avisar antes (edge case da spec). */
export function camposQueSeraoSobrescritos(
  atuais: CamposPreenchiveis,
  rascunho: RascunhoAplicavel
): string[] {
  const campos: string[] = [];

  if (rascunho.titulos && atuais.nome.trim()) campos.push("Nome");
  if (rascunho.titulos && atuais.tituloShopee.trim()) campos.push("Título Shopee");
  if (rascunho.descricao && atuais.descricao.trim()) campos.push("Descrição");

  const medidasConhecidas =
    rascunho.dimensoes !== undefined && rascunho.dimensoes.source !== "unknown";
  const temMedida =
    atuais.embalagemEnvio.comprimentoCm.trim() ||
    atuais.embalagemEnvio.larguraCm.trim() ||
    atuais.embalagemEnvio.alturaCm.trim();
  if (medidasConhecidas && temMedida) campos.push("medidas da embalagem");

  return campos;
}
