/**
 * Preparação das fotos no navegador, antes de enviar (EDI-158, FR-025..FR-028).
 *
 * Garante a promessa que o contrato faz ao serviço: **só sai JPEG, PNG ou WebP,
 * com no máximo 5 MB e maior lado de 1568 px**. Foto de celular quase nunca
 * chega assim — vem em HEIC, com 4000 px de lado e vários megabytes — então sem
 * esta etapa boa parte dos envios de verdade seria recusada, e com uma mensagem
 * que o vendedor não teria como resolver.
 *
 * ## Por que a política e o mecanismo estão separados
 *
 * As regras (converter primeiro, depois reduzir, falhar por foto sem derrubar as
 * outras) estão em `prepararFotos`, que recebe as ferramentas por parâmetro. O
 * trabalho com pixel de verdade está em `FERRAMENTAS_DO_NAVEGADOR`, que é fino
 * de propósito.
 *
 * A razão é prática: `createImageBitmap` e `OffscreenCanvas` não existem no
 * jsdom, então um teste que dependesse deles ou não rodaria, ou rodaria contra
 * um mock tão grande que não provaria nada. Assim as regras — que é onde os
 * erros moram — têm teste de verdade, e o mecanismo fica pequeno o bastante para
 * ser conferido no passo a passo manual do quickstart (parte C).
 */

import {
  FORMATOS_ACEITOS,
  MAXIMO_BYTES_FOTO,
  MAXIMO_LADO_FOTO_PX,
  type FormatoAceito,
} from "./tipos";
import { ehHeic } from "./fotos";

/** Uma foto que não deu para preparar, identificada pela posição que o vendedor vê. */
export interface FalhaPreparacao {
  indice: number;
  arquivo: string;
  mensagem: string;
}

export interface ResultadoPreparacao {
  preparadas: File[];
  falhas: FalhaPreparacao[];
}

/** O trabalho com pixel, trocável para poder testar as regras. */
export interface FerramentasPreparacao {
  /** HEIC/HEIF → JPEG. Lança quando o arquivo está corrompido. */
  converterHeic(arquivo: File): Promise<File>;
  /** Reduz para caber nos dois limites. Lança quando não dá para decodificar. */
  reduzir(arquivo: File, ladoMaximo: number, bytesMaximos: number): Promise<File>;
}

function ehFormatoAceito(tipo: string): tipo is FormatoAceito {
  return (FORMATOS_ACEITOS as readonly string[]).includes(tipo);
}

/** `true` quando a foto já cabe nos dois limites e não precisa de redução. */
export function precisaReduzir(arquivo: File, largura?: number, altura?: number): boolean {
  if (arquivo.size > MAXIMO_BYTES_FOTO) return true;
  if (largura === undefined || altura === undefined) return true; // sem medida, confere reduzindo
  return Math.max(largura, altura) > MAXIMO_LADO_FOTO_PX;
}

/** As novas dimensões, mantendo a proporção (PP-2). */
export function calcularReducao(
  largura: number,
  altura: number,
  ladoMaximo = MAXIMO_LADO_FOTO_PX
): { largura: number; altura: number } {
  const maior = Math.max(largura, altura);
  if (maior <= ladoMaximo) return { largura, altura };

  const fator = ladoMaximo / maior;
  return {
    largura: Math.max(1, Math.round(largura * fator)),
    altura: Math.max(1, Math.round(altura * fator)),
  };
}

/**
 * Prepara as fotos escolhidas.
 *
 * A falha é **por foto** (PP-5): uma HEIC corrompida no meio de cinco não pode
 * cancelar as outras quatro, porque o vendedor já fez o trabalho de tirá-las.
 * Quem chama recebe as preparadas e as falhas, e decide o que mostrar.
 */
export async function prepararFotos(
  arquivos: File[],
  ferramentas: FerramentasPreparacao = FERRAMENTAS_DO_NAVEGADOR
): Promise<ResultadoPreparacao> {
  const preparadas: File[] = [];
  const falhas: FalhaPreparacao[] = [];

  for (const [indice, original] of arquivos.entries()) {
    try {
      let arquivo = original;

      // PP-1: converter antes de qualquer outra coisa — o resto do caminho
      // assume um formato que o navegador sabe decodificar.
      if (ehHeic(arquivo)) {
        arquivo = await ferramentas.converterHeic(arquivo);
      }

      if (!ehFormatoAceito(arquivo.type)) {
        throw new Error(`formato "${arquivo.type || "desconhecido"}" não é aceito`);
      }

      // PP-2 e PP-3: reduzir lado e, se preciso, requalificar até caber em 5 MB.
      arquivo = await ferramentas.reduzir(arquivo, MAXIMO_LADO_FOTO_PX, MAXIMO_BYTES_FOTO);

      // PP-4: a promessa que o contrato cobra. Se o mecanismo devolveu algo fora
      // dos limites, é bug nosso, e vale falhar esta foto em vez de mandar.
      if (!ehFormatoAceito(arquivo.type)) {
        throw new Error(`a conversão devolveu "${arquivo.type}"`);
      }
      if (arquivo.size > MAXIMO_BYTES_FOTO) {
        throw new Error("não foi possível reduzir abaixo de 5 MB");
      }

      preparadas.push(arquivo);
    } catch (erro) {
      falhas.push({
        indice,
        arquivo: original.name,
        mensagem: `Não deu para preparar a foto ${indice + 1} ("${original.name}"): ${
          erro instanceof Error ? erro.message : "erro desconhecido"
        }.`,
      });
    }
  }

  return { preparadas, falhas };
}

// ---------------------------------------------------------------------------
// O mecanismo: trabalho com pixel de verdade, só no navegador.
// ---------------------------------------------------------------------------

/** Qualidades tentadas em ordem até o arquivo caber em 5 MB (PP-3). */
const QUALIDADES = [0.92, 0.85, 0.75, 0.65, 0.5, 0.4];

async function desenhar(
  bitmap: ImageBitmap,
  largura: number,
  altura: number
): Promise<OffscreenCanvas | HTMLCanvasElement> {
  if (typeof OffscreenCanvas !== "undefined") {
    const tela = new OffscreenCanvas(largura, altura);
    tela.getContext("2d")?.drawImage(bitmap, 0, 0, largura, altura);
    return tela;
  }

  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  tela.getContext("2d")?.drawImage(bitmap, 0, 0, largura, altura);
  return tela;
}

async function paraBlob(
  tela: OffscreenCanvas | HTMLCanvasElement,
  tipo: string,
  qualidade: number
): Promise<Blob> {
  if ("convertToBlob" in tela) {
    return tela.convertToBlob({ type: tipo, quality: qualidade });
  }

  return new Promise<Blob>((resolve, reject) => {
    tela.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("a tela não gerou imagem"))),
      tipo,
      qualidade
    );
  });
}

export const FERRAMENTAS_DO_NAVEGADOR: FerramentasPreparacao = {
  async converterHeic(arquivo: File): Promise<File> {
    // Import tardio: o decodificador HEIC é WebAssembly e pesa. Quem nunca manda
    // HEIC — a maioria — não deve pagar o download (research.md R-004).
    const { heicTo } = await import("heic-to");

    const convertido = await heicTo({ blob: arquivo, type: "image/jpeg", quality: 0.92 });
    const nome = arquivo.name.replace(/\.(heic|heif)$/i, "") + ".jpg";

    return new File([convertido], nome, { type: "image/jpeg" });
  },

  async reduzir(arquivo: File, ladoMaximo: number, bytesMaximos: number): Promise<File> {
    const bitmap = await createImageBitmap(arquivo);

    try {
      const { largura, altura } = calcularReducao(bitmap.width, bitmap.height, ladoMaximo);
      const jaCabe = largura === bitmap.width && altura === bitmap.height;

      if (jaCabe && arquivo.size <= bytesMaximos) return arquivo;

      // PNG não tem qualidade com perda; reencodar para JPEG é o que de fato
      // reduz o arquivo de uma foto. WebP e JPEG seguem no próprio formato.
      const tipo = arquivo.type === "image/webp" ? "image/webp" : "image/jpeg";
      const tela = await desenhar(bitmap, largura, altura);

      let menor: Blob | undefined;
      for (const qualidade of QUALIDADES) {
        const blob = await paraBlob(tela, tipo, qualidade);
        menor = blob;
        if (blob.size <= bytesMaximos) break;
      }

      if (!menor) throw new Error("a tela não gerou imagem");

      const extensao = tipo === "image/webp" ? ".webp" : ".jpg";
      const nome = arquivo.name.replace(/\.[^.]+$/, "") + extensao;

      return new File([menor], nome, { type: tipo });
    } finally {
      bitmap.close();
    }
  },
};
