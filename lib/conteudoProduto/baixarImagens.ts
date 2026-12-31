/**
 * Salva no computador as imagens geradas que o vendedor marcou.
 *
 * O painel já sabe subir as marcadas para o produto, mas o anúncio não se faz só pelo
 * site: as mesmas fotos precisam ser enviadas à mão no Shopee e no Mercado Livre, e
 * para isso elas têm de estar em algum lugar do computador. Em vez de salvar o produto,
 * abrir a lista e baixar uma a uma, este módulo grava as marcadas de uma vez.
 *
 * Quem escolhe a pasta e quem escreve a frase do resultado é `salvarNoComputador.ts`,
 * compartilhado com a lista de produtos do admin. Aqui fica só o que é desta tela: as
 * imagens viram arquivos com os mesmos nomes do upload (`ia-cena-1.jpg`,
 * `ia-medidas.jpg`), de propósito — a foto que está na pasta é reconhecível na lista
 * de fotos do produto.
 */

import {
  abrirDestinoNoComputador,
  mensagemDoDownload,
  motivoDe,
  type AbrirDestino,
  type ResultadoDoDownload,
} from "@/lib/salvarNoComputador";

import { comoArquivo } from "./enviarImagens";
import { imagensSelecionadas } from "./selecaoImagens";
import type { ImagemGerada } from "./tipos";

/**
 * Salva as imagens marcadas, uma de cada vez, na ordem de exibição.
 *
 * Em série, como o upload: a ordem da galeria é a ordem em que o vendedor vai subir as
 * fotos no marketplace, e salvar em paralelo embaralharia os nomes na pasta.
 *
 * Uma que falha não derruba as outras, pelo mesmo motivo do envio ao produto — a espera
 * da geração já foi paga, e perder as oito boas por causa da nona cobraria de novo.
 */
export async function baixarImagensSelecionadas(
  imagens: readonly ImagemGerada[],
  selecionadas: ReadonlySet<number>,
  abrirDestino: AbrirDestino = abrirDestinoNoComputador
): Promise<ResultadoDoDownload> {
  const escolhidas = imagensSelecionadas(imagens, selecionadas);
  if (escolhidas.length === 0) return { salvas: 0, cancelado: false, falhas: [] };

  const destino = await abrirDestino();
  if (!destino) return { salvas: 0, cancelado: true, falhas: [] };

  const falhas: string[] = [];
  let salvas = 0;

  for (const imagem of escolhidas) {
    const arquivo = comoArquivo(imagem);
    try {
      await destino.salvar(arquivo);
      salvas += 1;
    } catch (erro) {
      falhas.push(`A imagem ${arquivo.name} não pôde ser salva: ${motivoDe(erro)}.`);
    }
  }

  return { salvas, pasta: destino.pasta, cancelado: false, falhas };
}

export { mensagemDoDownload };
