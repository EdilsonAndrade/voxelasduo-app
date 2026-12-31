/**
 * Baixa de uma vez as fotos do produto que o vendedor marcou na lista do admin.
 *
 * A janela de fotos já deixava baixar uma a uma, clicando em cada miniatura. Isso serve
 * para pegar a capa, mas não para montar um anúncio: o Shopee pede as fotos arquivo por
 * arquivo, e o vendedor não consegue publicar de lá apontando para o site. Marcar as que
 * interessam e mandar tudo para uma pasta é o caminho que ele realmente faz.
 *
 * As fotos moram no armazenamento, não no navegador, então aqui há um passo que o painel
 * de IA não tem: buscar os bytes antes de gravar. Se o armazenamento recusar a busca, a
 * foto vira aviso e as outras seguem — o vendedor fica com as que deram certo e sabe
 * quais faltaram, em vez de ter de adivinhar.
 *
 * Quem escolhe a pasta é `salvarNoComputador.ts`, o mesmo do painel de IA: uma pasta só,
 * um aviso só, o mesmo comportamento nas duas telas.
 */

import {
  abrirDestinoNoComputador,
  motivoDe,
  type AbrirDestino,
  type ResultadoDoDownload,
} from "@/lib/salvarNoComputador";

import { gerarSlug } from "./slug";

/** Como se busca os bytes de uma foto. Injetável para o teste não tocar a rede. */
export type BuscarFoto = (url: string) => Promise<Blob>;

/** A busca de verdade, no armazenamento onde a foto está publicada. */
export const buscarFoto: BuscarFoto = async (url) => {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(`o armazenamento respondeu ${resposta.status}`);
  return resposta.blob();
};

/** As extensões que valem a pena manter; qualquer outra coisa vira jpg. */
const EXTENSOES = new Set(["jpg", "jpeg", "png", "webp", "avif", "gif"]);

function extensaoDe(url: string): string {
  const caminho = url.split("?")[0] ?? "";
  const final = caminho.slice(caminho.lastIndexOf(".") + 1).toLowerCase();
  return EXTENSOES.has(final) ? final : "jpg";
}

/**
 * O nome do arquivo na pasta: o produto e a ordem da foto no anúncio.
 *
 * O nome do armazenamento (`a9f3c1-frente.jpg`) não diz nada na pasta de downloads, onde
 * as fotos de vários produtos se misturam. `vaso-decorativo-1.jpg` diz de quem é e qual
 * é a capa, que é o que o vendedor precisa saber na hora de subir no marketplace.
 */
export function nomeDaFoto(produtoNome: string, url: string, indice: number): string {
  const base = gerarSlug(produtoNome) || "produto";
  return `${base}-${indice + 1}.${extensaoDe(url)}`;
}

/**
 * Baixa as fotos marcadas, uma de cada vez, na ordem em que aparecem no produto.
 *
 * Em série porque a ordem importa: a primeira foto é a capa do anúncio, e é por esse
 * número que o vendedor as reconhece depois, tanto na pasta quanto nos avisos.
 */
export async function baixarFotosSelecionadas(
  produtoNome: string,
  fotos: readonly string[],
  selecionadas: ReadonlySet<number>,
  portas: { abrirDestino?: AbrirDestino; buscar?: BuscarFoto } = {}
): Promise<ResultadoDoDownload> {
  const abrirDestino = portas.abrirDestino ?? abrirDestinoNoComputador;
  const buscar = portas.buscar ?? buscarFoto;

  const escolhidas = fotos
    .map((url, indice) => ({ url, indice }))
    .filter(({ indice }) => selecionadas.has(indice));
  if (escolhidas.length === 0) return { salvas: 0, cancelado: false, falhas: [] };

  const destino = await abrirDestino();
  if (!destino) return { salvas: 0, cancelado: true, falhas: [] };

  const falhas: string[] = [];
  let salvas = 0;

  for (const { url, indice } of escolhidas) {
    try {
      const bytes = await buscar(url);
      const nome = nomeDaFoto(produtoNome, url, indice);
      await destino.salvar(new File([bytes], nome, { type: bytes.type || "image/jpeg" }));
      salvas += 1;
    } catch (erro) {
      falhas.push(`A foto ${indice + 1} não pôde ser baixada: ${motivoDe(erro)}.`);
    }
  }

  return { salvas, pasta: destino.pasta, cancelado: false, falhas };
}
