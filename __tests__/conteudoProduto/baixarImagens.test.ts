/**
 * Salvar no computador as imagens marcadas.
 *
 * O que vale afirmar aqui é o comportamento que o vendedor sente: só as marcadas, na
 * ordem da galeria, com os mesmos nomes do upload; desistir não salva nada; e uma que
 * falha não leva as outras. A escolha da pasta tem os seus testes em
 * `__tests__/salvarNoComputador.test.ts`.
 */

import { describe, expect, it, vi } from "vitest";

import { baixarImagensSelecionadas } from "@/lib/conteudoProduto/baixarImagens";
import type { ImagemGerada } from "@/lib/conteudoProduto/tipos";
import type { AbrirDestino } from "@/lib/salvarNoComputador";

const BYTES = btoa("oi");

function imagem(position: number, kind: ImagemGerada["kind"] = "scene"): ImagemGerada {
  return { kind, position, media_type: "image/jpeg", data_base64: BYTES };
}

/** Um destino de mentira que só anota o que foi gravado nele. */
function destinoDeMentira(pasta?: string) {
  const gravados: string[] = [];
  const abrirDestino: AbrirDestino = async () => ({
    pasta,
    salvar: async (arquivo) => void gravados.push(arquivo.name),
  });
  return { abrirDestino, gravados };
}

describe("salvar as imagens marcadas", () => {
  it("grava só as marcadas, na ordem da galeria", async () => {
    const { abrirDestino, gravados } = destinoDeMentira("anuncios");

    const resultado = await baixarImagensSelecionadas(
      [imagem(2), imagem(0), imagem(1)],
      new Set([0, 2]),
      abrirDestino
    );

    expect(gravados).toEqual(["ia-cena-1.jpg", "ia-cena-3.jpg"]);
    expect(resultado).toMatchObject({ salvas: 2, pasta: "anuncios", cancelado: false });
  });

  it("usa os mesmos nomes do upload, a imagem de medidas inclusive", async () => {
    const { abrirDestino, gravados } = destinoDeMentira();

    await baixarImagensSelecionadas([imagem(0), imagem(1, "measurement")], new Set([0, 1]), abrirDestino);

    expect(gravados).toEqual(["ia-cena-1.jpg", "ia-medidas.jpg"]);
  });

  it("uma que falha vira aviso e não derruba as outras", async () => {
    const abrirDestino: AbrirDestino = async () => ({
      pasta: "anuncios",
      salvar: async (arquivo) => {
        if (arquivo.name === "ia-cena-2.jpg") throw new Error("sem espaço no disco");
      },
    });

    const resultado = await baixarImagensSelecionadas(
      [imagem(0), imagem(1), imagem(2)],
      new Set([0, 1, 2]),
      abrirDestino
    );

    expect(resultado.salvas).toBe(2);
    expect(resultado.falhas).toEqual([
      "A imagem ia-cena-2.jpg não pôde ser salva: sem espaço no disco.",
    ]);
  });
});

describe("desistir no meio", () => {
  it("fechar o seletor não salva nada", async () => {
    const resultado = await baixarImagensSelecionadas([imagem(0)], new Set([0]), async () => null);

    expect(resultado).toEqual({ salvas: 0, cancelado: true, falhas: [] });
  });

  it("sem nada marcado nem chega a pedir a pasta", async () => {
    const abrirDestino = vi.fn<AbrirDestino>();

    const resultado = await baixarImagensSelecionadas([imagem(0)], new Set(), abrirDestino);

    expect(abrirDestino).not.toHaveBeenCalled();
    expect(resultado.salvas).toBe(0);
  });
});
