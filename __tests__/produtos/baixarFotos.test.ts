/**
 * Baixar de uma vez as fotos marcadas na lista do admin.
 *
 * As regras que importam: só as marcadas, na ordem do produto, com nome que se reconhece
 * na pasta; uma foto que o armazenamento recusa vira aviso sem derrubar as outras; e
 * fechar o seletor de pasta não baixa nada.
 */

import { describe, expect, it, vi } from "vitest";

import {
  baixarFotosSelecionadas,
  nomeDaFoto,
  type BuscarFoto,
} from "@/lib/produtos/baixarFotos";
import type { AbrirDestino } from "@/lib/salvarNoComputador";

const FOTOS = [
  "https://abc.public.blob.vercel-storage.com/produtos/a1-frente.jpg",
  "https://abc.public.blob.vercel-storage.com/produtos/b2-lado.png",
  "https://abc.public.blob.vercel-storage.com/produtos/c3-topo.webp",
];

const buscaCerta: BuscarFoto = async () => new Blob(["bytes"], { type: "image/jpeg" });

/** Um destino de mentira que anota nome e conteúdo do que foi gravado. */
function destinoDeMentira(pasta?: string) {
  const gravados: string[] = [];
  const abrirDestino: AbrirDestino = async () => ({
    pasta,
    salvar: async (arquivo) => void gravados.push(arquivo.name),
  });
  return { abrirDestino, gravados };
}

describe("o nome do arquivo na pasta", () => {
  it("junta o produto e a ordem da foto no anúncio", () => {
    expect(nomeDaFoto("Vaso Decorativo", FOTOS[0], 0)).toBe("vaso-decorativo-1.jpg");
    expect(nomeDaFoto("Vaso Decorativo", FOTOS[1], 1)).toBe("vaso-decorativo-2.png");
  });

  it("tira acento e pontuação, que atrapalham na pasta", () => {
    expect(nomeDaFoto("Luminária Coração 3D", FOTOS[2], 4)).toBe("luminaria-coracao-3d-5.webp");
  });

  it("ignora o que vem depois do ? e cai no jpg quando não dá para saber", () => {
    expect(nomeDaFoto("Vaso", `${FOTOS[0]}?download=1`, 0)).toBe("vaso-1.jpg");
    expect(nomeDaFoto("Vaso", "https://abc.public.blob.vercel-storage.com/produtos/sem-ponto", 0)).toBe(
      "vaso-1.jpg"
    );
  });

  it("não deixa o arquivo sem nome quando o produto ainda não tem nenhum", () => {
    expect(nomeDaFoto("", FOTOS[0], 0)).toBe("produto-1.jpg");
  });
});

describe("baixar as marcadas", () => {
  it("baixa só as marcadas, na ordem do produto", async () => {
    const { abrirDestino, gravados } = destinoDeMentira("anuncios");
    const buscar = vi.fn(buscaCerta);

    const resultado = await baixarFotosSelecionadas("Vaso", FOTOS, new Set([2, 0]), {
      abrirDestino,
      buscar,
    });

    expect(gravados).toEqual(["vaso-1.jpg", "vaso-3.webp"]);
    expect(buscar).toHaveBeenCalledTimes(2);
    expect(resultado).toMatchObject({ salvas: 2, pasta: "anuncios", cancelado: false });
  });

  it("a foto que o armazenamento recusa vira aviso, e as outras seguem", async () => {
    const { abrirDestino, gravados } = destinoDeMentira("anuncios");
    const buscar: BuscarFoto = async (url) => {
      if (url === FOTOS[1]) throw new Error("o armazenamento respondeu 404");
      return new Blob(["bytes"], { type: "image/jpeg" });
    };

    const resultado = await baixarFotosSelecionadas("Vaso", FOTOS, new Set([0, 1, 2]), {
      abrirDestino,
      buscar,
    });

    expect(gravados).toEqual(["vaso-1.jpg", "vaso-3.webp"]);
    expect(resultado.salvas).toBe(2);
    expect(resultado.falhas).toEqual([
      "A foto 2 não pôde ser baixada: o armazenamento respondeu 404.",
    ]);
  });

  it("fechar o seletor de pasta não baixa nada", async () => {
    const buscar = vi.fn(buscaCerta);

    const resultado = await baixarFotosSelecionadas("Vaso", FOTOS, new Set([0]), {
      abrirDestino: async () => null,
      buscar,
    });

    expect(buscar).not.toHaveBeenCalled();
    expect(resultado).toEqual({ salvas: 0, cancelado: true, falhas: [] });
  });

  it("sem nada marcado nem chega a pedir a pasta", async () => {
    const abrirDestino = vi.fn<AbrirDestino>();

    const resultado = await baixarFotosSelecionadas("Vaso", FOTOS, new Set(), { abrirDestino });

    expect(abrirDestino).not.toHaveBeenCalled();
    expect(resultado.salvas).toBe(0);
  });
});
