/**
 * Sobe as imagens escolhidas para o armazenamento do produto (EDI-160, T028).
 *
 * As imagens chegam do serviço como bytes num evento, e o formulário de produto guarda
 * fotos como URL. Este módulo é a ponte: decodifica, sobe pela rota que o formulário já
 * usa (`/api/produtos/upload`) e devolve as URLs na ordem de exibição.
 *
 * Fica fora do componente por dois motivos. O primeiro é teste: a regra de "uma que
 * falha não derruba as outras" é regra de negócio e tem de ser afirmada sem montar o
 * painel. O segundo é que reusar a rota existente, em vez de inventar uma, mantém um
 * caminho só para foto de produto — mesma validação, mesmo armazenamento, mesma conta.
 */

import { comoDataUrl, imagensSelecionadas } from "./selecaoImagens";
import type { ImagemGerada } from "./tipos";

/** O resultado de subir uma série: o que entrou e o que não entrou. */
export interface EnvioDeImagens {
  /** As URLs já salvas, na ordem de exibição. */
  urls: string[];
  /** Uma frase por imagem que não subiu, pronta para a lista de avisos do painel. */
  falhas: string[];
}

/** Como a imagem se chama no armazenamento. O nome aparece no painel de fotos. */
function nomeDoArquivo(imagem: ImagemGerada): string {
  const extensao = imagem.media_type === "image/png" ? "png" : "jpg";
  return imagem.kind === "measurement"
    ? `ia-medidas.${extensao}`
    : `ia-cena-${imagem.position + 1}.${extensao}`;
}

/** Transforma os bytes do evento num `File`, que é o que a rota de upload recebe. */
export function comoArquivo(imagem: ImagemGerada): File {
  const binario = atob(imagem.data_base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);

  return new File([bytes], nomeDoArquivo(imagem), { type: imagem.media_type });
}

/** Como o painel chama a rota. Injetável para o teste não tocar a rede. */
export type Enviar = (arquivo: File) => Promise<string>;

/** O envio de verdade, pela rota que o formulário de produto já usa. */
export const enviarPelaRota: Enviar = async (arquivo) => {
  const corpo = new FormData();
  corpo.append("arquivo", arquivo);

  const resposta = await fetch("/api/produtos/upload", { method: "POST", body: corpo });
  const dados: unknown = await resposta.json().catch(() => ({}));
  const url = (dados as { url?: unknown }).url;

  if (!resposta.ok || typeof url !== "string") {
    const erro = (dados as { erro?: unknown }).erro;
    throw new Error(
      typeof erro === "string" ? erro : `não foi possível enviar a imagem (erro ${resposta.status})`
    );
  }

  return url;
};

/**
 * Sobe as imagens marcadas, uma de cada vez, e devolve as URLs na ordem de exibição.
 *
 * Uma que falha não derruba as outras: o vendedor acabou de esperar a geração inteira,
 * e perder as cinco que deram certo por causa da sexta seria cobrar essa espera de novo.
 * As que falharam viram aviso, e o texto continua aplicável.
 *
 * Em série, e não em paralelo, de propósito: a ordem das fotos no produto é a ordem da
 * galeria e do anúncio, e subir em paralelo entregaria as URLs fora de ordem.
 */
export async function enviarImagensSelecionadas(
  imagens: readonly ImagemGerada[],
  selecionadas: ReadonlySet<number>,
  enviar: Enviar = enviarPelaRota
): Promise<EnvioDeImagens> {
  const urls: string[] = [];
  const falhas: string[] = [];

  for (const imagem of imagensSelecionadas(imagens, selecionadas)) {
    try {
      urls.push(await enviar(comoArquivo(imagem)));
    } catch (erro) {
      const motivo = erro instanceof Error ? erro.message : String(erro);
      falhas.push(
        imagem.kind === "measurement"
          ? `A imagem com as medidas não pôde ser salva: ${motivo}.`
          : `A imagem ${imagem.position + 1} não pôde ser salva: ${motivo}.`
      );
    }
  }

  return { urls, falhas };
}

export { comoDataUrl };
