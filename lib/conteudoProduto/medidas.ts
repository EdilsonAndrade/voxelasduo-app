import type { Dimensoes } from "./tipos";

/** Um número em centímetros como o vendedor escreve: `20 cm`, `20,5 cm`. */
export function emCentimetros(valor: number): string {
  const texto = Number.isInteger(valor) ? String(valor) : String(valor).replace(".", ",");
  return `${texto} cm`;
}

/**
 * As medidas em texto, mostrando só o que foi estabelecido.
 *
 * Desde a versão 1.1 do contrato o serviço pode mandar parte do tamanho: uma nota
 * dizendo "20cm de altura" chega como `height_cm: 20` com os outros dois em `null`.
 * Antes isso virava `unknown`, e o painel dizia ao vendedor que não dava para
 * estabelecer as medidas — na mesma tela em que a descrição citava os 20 cm.
 *
 * Com as três medidas usa a forma compacta `10 × 15 × 20 cm`, que é como as lojas
 * mostram. Com uma ou duas, nomeia cada uma, porque `20 cm` sozinho não diz se é
 * altura ou largura.
 *
 * Devolve `null` quando não há nenhuma medida: aí o painel mostra o aviso de sempre.
 */
export function descreverMedidas(dimensoes: Dimensoes): string | null {
  const { length_cm: comprimento, width_cm: largura, height_cm: altura } = dimensoes;

  if (comprimento !== null && largura !== null && altura !== null) {
    return `${comprimento} × ${largura} × ${altura} cm`;
  }

  const partes = [
    comprimento !== null ? `${emCentimetros(comprimento)} de comprimento` : null,
    largura !== null ? `${emCentimetros(largura)} de largura` : null,
    altura !== null ? `${emCentimetros(altura)} de altura` : null,
  ].filter((parte): parte is string => parte !== null);

  return partes.length > 0 ? partes.join(" × ") : null;
}

/** Quais medidas ainda faltam, para o painel pedir só o que falta. */
export function medidasQueFaltam(dimensoes: Dimensoes): string[] {
  return [
    dimensoes.length_cm === null ? "comprimento" : null,
    dimensoes.width_cm === null ? "largura" : null,
    dimensoes.height_cm === null ? "altura" : null,
  ].filter((nome): nome is string => nome !== null);
}
