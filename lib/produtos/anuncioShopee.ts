/**
 * Regra dos 4× da Shopee: num mesmo anúncio, o preço cheio da variação mais
 * cara dividido pelo da mais barata não pode passar de um limite (4 hoje).
 * Estourar isso faz a Shopee recusar o anúncio inteiro com
 * "O preço da variação mais cara dividido pelo preço da variação mais barata
 * excede o limite: 4 vezes" — sem dizer onde cortar (specs/041).
 */
export const LIMITE_VARIACAO_SHOPEE = 4;

/** Uma variação candidata a entrar num anúncio: o tamanho do kit e o preço cheio dele. */
export interface VariacaoAnuncio {
  unidades: number;
  precoCentavos: number;
}

/** Um anúncio: as variações que cabem juntas e a razão entre a mais cara e a mais barata. */
export interface GrupoAnuncio {
  variacoes: VariacaoAnuncio[];
  menorCentavos: number;
  maiorCentavos: number;
  razao: number;
}

/**
 * Divide as variações no menor número de anúncios que respeita o limite.
 * Varre do mais barato para o mais caro e só abre um anúncio novo quando a
 * variação não cabe no atual — assim cada anúncio fica o mais completo
 * possível, que é o que ajuda o comprador a subir de kit.
 */
export function agruparPorLimiteShopee(
  variacoes: VariacaoAnuncio[],
  limite = LIMITE_VARIACAO_SHOPEE
): GrupoAnuncio[] {
  const validas = variacoes.filter((v) => v.precoCentavos > 0).sort((a, b) => a.precoCentavos - b.precoCentavos);
  if (validas.length === 0) return [];

  const grupos: GrupoAnuncio[] = [];
  let atual: VariacaoAnuncio[] = [];

  const fechar = () => {
    if (atual.length === 0) return;
    const menorCentavos = atual[0].precoCentavos;
    const maiorCentavos = atual[atual.length - 1].precoCentavos;
    grupos.push({ variacoes: atual, menorCentavos, maiorCentavos, razao: maiorCentavos / menorCentavos });
    atual = [];
  };

  for (const variacao of validas) {
    if (atual.length > 0 && variacao.precoCentavos / atual[0].precoCentavos > limite) fechar();
    atual.push(variacao);
  }
  fechar();
  return grupos;
}

/**
 * Menor preço cheio que a variação mais barata precisa ter para TUDO caber num
 * anúncio só. É o que os concorrentes fazem: inflam o "de" da variação pequena
 * e compensam com um desconto maior nela, já que a comissão incide sobre o que
 * o cliente paga, não sobre o preço cheio.
 */
export function menorCheioParaUmAnuncio(maiorCentavos: number, limite = LIMITE_VARIACAO_SHOPEE): number {
  return Math.ceil(maiorCentavos / limite);
}

/**
 * Escada de tamanhos para encher um anúncio: um anúncio com uma variação só
 * não ajuda ninguém a subir de kit. Dada a variação mais cara, devolve os
 * tamanhos que cabem junto com ela no limite (preço ≥ maior ÷ limite),
 * espalhados para o comprador ver degraus — é o 5/15/30 que a concorrência usa.
 *
 * `candidatas` são todos os tamanhos possíveis com o preço já calculado.
 * Devolve sempre a mais cara; `[]` se ela não estiver entre as candidatas.
 */
export function sugerirEscadaDoAnuncio(
  candidatas: VariacaoAnuncio[],
  maiorCentavos: number,
  degraus = 3,
  limite = LIMITE_VARIACAO_SHOPEE
): VariacaoAnuncio[] {
  const maior = candidatas.find((c) => c.precoCentavos === maiorCentavos);
  if (!maior || degraus < 1) return [];

  const piso = menorCheioParaUmAnuncio(maiorCentavos, limite);
  const elegiveis = candidatas
    .filter((c) => c.precoCentavos >= piso && c.precoCentavos < maiorCentavos)
    .sort((a, b) => a.precoCentavos - b.precoCentavos);
  if (elegiveis.length === 0 || degraus === 1) return [maior];

  const escolhidas = [elegiveis[0]];
  // Degraus do meio pela média geométrica: espaçamento parecido aos olhos.
  for (let i = 1; i < degraus - 1 && escolhidas.length < elegiveis.length; i += 1) {
    const alvo = Math.sqrt(escolhidas[escolhidas.length - 1].precoCentavos * maiorCentavos);
    const proxima = elegiveis
      .filter((c) => !escolhidas.includes(c))
      .reduce<VariacaoAnuncio | null>(
        (melhor, c) => (melhor === null || Math.abs(c.precoCentavos - alvo) < Math.abs(melhor.precoCentavos - alvo) ? c : melhor),
        null
      );
    if (!proxima) break;
    escolhidas.push(proxima);
  }

  return [...escolhidas, maior].sort((a, b) => a.unidades - b.unidades);
}

/**
 * Desconto que a variação mais barata precisaria mostrar para, com o preço
 * cheio inflado, o cliente continuar pagando o mesmo. `null` = o preço cheio
 * já é maior que o necessário (não precisa inflar nada).
 */
export function descontoParaCheioInflado(pagoCentavos: number, cheioInfladoCentavos: number): number | null {
  if (!(cheioInfladoCentavos > 0) || pagoCentavos >= cheioInfladoCentavos) return null;
  return ((cheioInfladoCentavos - pagoCentavos) / cheioInfladoCentavos) * 100;
}
