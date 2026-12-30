/**
 * O envio das imagens escolhidas para o armazenamento do produto (EDI-160, T028).
 */

import { describe, expect, it, vi } from "vitest";

import {
  comoArquivo,
  enviarImagensSelecionadas,
  type Enviar,
} from "@/lib/conteudoProduto/enviarImagens";
import type { ImagemGerada } from "@/lib/conteudoProduto/tipos";

/** "oi" em base64, que é tudo o que o teste precisa decodificar. */
const BYTES = btoa("oi");

function imagem(position: number, kind: ImagemGerada["kind"] = "scene"): ImagemGerada {
  return { kind, position, media_type: "image/jpeg", data_base64: BYTES };
}

const sucesso: Enviar = async (arquivo) => `https://blob.exemplo/${arquivo.name}`;

describe("os bytes viram arquivo", () => {
  it("decodifica o base64 e mantém o tipo", async () => {
    const arquivo = comoArquivo(imagem(0));

    expect(arquivo.type).toBe("image/jpeg");
    expect(await arquivo.text()).toBe("oi");
  });

  it("numera as cenas a partir de 1, para o vendedor ler", () => {
    expect(comoArquivo(imagem(0)).name).toBe("ia-cena-1.jpg");
    expect(comoArquivo(imagem(4)).name).toBe("ia-cena-5.jpg");
  });

  it("dá à imagem de medidas um nome que se reconhece na lista de fotos", () => {
    expect(comoArquivo(imagem(3, "measurement")).name).toBe("ia-medidas.jpg");
  });
});

describe("o envio da série", () => {
  it("sobe só as marcadas", async () => {
    const enviar = vi.fn(sucesso);

    const { urls } = await enviarImagensSelecionadas(
      [imagem(0), imagem(1), imagem(2)],
      new Set([0, 2]),
      enviar
    );

    expect(enviar).toHaveBeenCalledTimes(2);
    expect(urls).toEqual(["https://blob.exemplo/ia-cena-1.jpg", "https://blob.exemplo/ia-cena-3.jpg"]);
  });

  it("devolve as URLs na ordem de exibição, não na ordem de chegada", async () => {
    const { urls } = await enviarImagensSelecionadas(
      [imagem(2), imagem(0), imagem(1)],
      new Set([0, 1, 2]),
      sucesso
    );

    expect(urls).toEqual([
      "https://blob.exemplo/ia-cena-1.jpg",
      "https://blob.exemplo/ia-cena-2.jpg",
      "https://blob.exemplo/ia-cena-3.jpg",
    ]);
  });

  it("sobe uma de cada vez, porque a ordem das fotos é a ordem da galeria", async () => {
    const emVoo: number[] = [];
    let simultaneas = 0;
    const lento: Enviar = async (arquivo) => {
      simultaneas += 1;
      emVoo.push(simultaneas);
      await new Promise((r) => setTimeout(r, 1));
      simultaneas -= 1;
      return arquivo.name;
    };

    await enviarImagensSelecionadas([imagem(0), imagem(1), imagem(2)], new Set([0, 1, 2]), lento);

    expect(Math.max(...emVoo)).toBe(1);
  });

  it("uma que falha não derruba as outras", async () => {
    const meioQuebrado: Enviar = async (arquivo) => {
      if (arquivo.name === "ia-cena-2.jpg") throw new Error("o armazenamento recusou");
      return arquivo.name;
    };

    const { urls, falhas } = await enviarImagensSelecionadas(
      [imagem(0), imagem(1), imagem(2)],
      new Set([0, 1, 2]),
      meioQuebrado
    );

    expect(urls).toEqual(["ia-cena-1.jpg", "ia-cena-3.jpg"]);
    expect(falhas).toEqual(["A imagem 2 não pôde ser salva: o armazenamento recusou."]);
  });

  it("nomeia a imagem de medidas no aviso em vez de dar um número", async () => {
    const quebrado: Enviar = async () => {
      throw new Error("sem token");
    };

    const { falhas } = await enviarImagensSelecionadas(
      [imagem(3, "measurement")],
      new Set([3]),
      quebrado
    );

    expect(falhas).toEqual(["A imagem com as medidas não pôde ser salva: sem token."]);
  });

  it("não chama a rota quando não há imagem marcada", async () => {
    const enviar = vi.fn(sucesso);

    const { urls, falhas } = await enviarImagensSelecionadas([imagem(0)], new Set(), enviar);

    expect(enviar).not.toHaveBeenCalled();
    expect(urls).toEqual([]);
    expect(falhas).toEqual([]);
  });
});
