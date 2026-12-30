/**
 * A regra de seleção das imagens geradas (EDI-160, US3).
 *
 * Fora do componente porque é regra, e regra tem teste. Duas decisões valem o módulo:
 *
 * - **Tudo começa marcado** (FR-035). O caminho comum é querer as imagens que você
 *   acabou de pedir; quem não quiser uma desmarca. Começar tudo desmarcado faria o
 *   vendedor clicar em "Aplicar" e receber um erro por não ter escolhido nada — que
 *   foi exatamente o que o pedido original mandou evitar: "por padrão todas as imagens
 *   vêm selecionadas, então o usuário clica direto sem mensagem de erro".
 * - **Nunca dá para desmarcar todas** (FR-036). Se desmarcar a última fosse possível,
 *   "Aplicar" teria de recusar ou aplicar só o texto, e qualquer um dos dois surpreende
 *   quem só queria trocar de foto. Em vez de recusar depois, a última não desmarca.
 *
 * O "nunca dá para desmarcar todas" vale enquanto existe ao menos uma imagem. Sem
 * nenhuma imagem a seleção é vazia e isso é normal — a execução não gerou imagens.
 */

import type { ImagemGerada } from "./tipos";

/** As imagens na ordem em que o vendedor deve vê-las. */
export function ordenarImagens(imagens: readonly ImagemGerada[]): ImagemGerada[] {
  // Elas chegam conforme ficam prontas, não na ordem pedida: `position` é a ordem.
  // A imagem de medidas tem a última posição, então cai naturalmente no fim.
  return [...imagens].sort((a, b) => a.position - b.position);
}

/** `true` quando desmarcar esta imagem ainda deixaria alguma marcada (FR-036). */
export function podeDesmarcar(selecionadas: ReadonlySet<number>, position: number): boolean {
  return !(selecionadas.size === 1 && selecionadas.has(position));
}

/**
 * A seleção depois de clicar nesta imagem.
 *
 * Devolve a mesma seleção, sem alterar nada, quando a jogada seria desmarcar a última —
 * assim o componente não precisa saber a regra, só desenhar o resultado.
 */
export function alternar(
  selecionadas: ReadonlySet<number>,
  position: number
): ReadonlySet<number> {
  if (!selecionadas.has(position)) {
    const comEla = new Set(selecionadas);
    comEla.add(position);
    return comEla;
  }

  if (!podeDesmarcar(selecionadas, position)) return selecionadas;

  const semEla = new Set(selecionadas);
  semEla.delete(position);
  return semEla;
}

/** As imagens marcadas, na ordem de exibição. */
export function imagensSelecionadas(
  imagens: readonly ImagemGerada[],
  selecionadas: ReadonlySet<number>
): ImagemGerada[] {
  return ordenarImagens(imagens).filter((imagem) => selecionadas.has(imagem.position));
}

/**
 * O aviso de que chegaram menos imagens do que o pedido, ou `null` quando não há o que dizer.
 *
 * Sai daqui e não do componente porque é a tradução de um fato do contrato (`requested` vs
 * `delivered`) para uma frase, e a frase tem teste.
 *
 * `requested` conta só cenas e `delivered` conta tudo, a imagem de medidas inclusive
 * (contrato 1.1 § 2.7). Subtrair um do outro direto esconderia uma cena perdida sempre
 * que a imagem de medidas saísse: 3 pedidas, 2 cenas + 1 de medidas dá `delivered: 3` e
 * pareceria completo. Por isso o desconto vem primeiro.
 */
export function avisoDeFaltantes(resumo?: {
  requested: number;
  delivered: number;
  measurement_included: boolean;
}): string | null {
  if (!resumo) return null;

  const cenas = resumo.delivered - (resumo.measurement_included ? 1 : 0);
  const faltaram = resumo.requested - cenas;
  if (faltaram <= 0) return null;

  return faltaram === 1
    ? "1 imagem não ficou pronta. As outras estão abaixo e podem ser aplicadas."
    : `${faltaram} imagens não ficaram prontas. As outras estão abaixo e podem ser aplicadas.`;
}

/** O endereço de dados da imagem, para `<img src>`. */
export function comoDataUrl(imagem: ImagemGerada): string {
  return `data:${imagem.media_type};base64,${imagem.data_base64}`;
}
