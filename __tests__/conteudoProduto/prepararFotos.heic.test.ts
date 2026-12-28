import { describe, expect, it, vi } from "vitest";

import { prepararFotos } from "@/lib/conteudoProduto/prepararFotos";
import type { FerramentasPreparacao } from "@/lib/conteudoProduto/prepararFotos";

function arquivo(nome: string, tipo: string, bytes = 1024): File {
  return new File([new Uint8Array(bytes)], nome, { type: tipo });
}

/** Ferramentas que registram o que foi chamado, para provar a ordem dos passos. */
function ferramentas(
  sobrescrever: Partial<FerramentasPreparacao> = {}
): FerramentasPreparacao & { chamadas: string[] } {
  const chamadas: string[] = [];

  return {
    chamadas,
    async converterHeic(entrada) {
      chamadas.push(`converter:${entrada.name}`);
      return arquivo(entrada.name.replace(/\.heic$/i, ".jpg"), "image/jpeg");
    },
    async reduzir(entrada) {
      chamadas.push(`reduzir:${entrada.name}`);
      return entrada;
    },
    ...sobrescrever,
  };
}

describe("conversão de HEIC (PP-1, FR-025)", () => {
  it("converte HEIC para JPEG antes de enviar", async () => {
    const { preparadas, falhas } = await prepararFotos(
      [arquivo("IMG_0042.heic", "image/heic")],
      ferramentas()
    );

    expect(falhas).toEqual([]);
    expect(preparadas).toHaveLength(1);
    expect(preparadas[0].type).toBe("image/jpeg");
  });

  it("converte antes de reduzir, nunca o contrário", async () => {
    // Reduzir primeiro falharia: o navegador não decodifica HEIC.
    const ferr = ferramentas();

    await prepararFotos([arquivo("foto.heic", "image/heic")], ferr);

    expect(ferr.chamadas).toEqual(["converter:foto.heic", "reduzir:foto.jpg"]);
  });

  it("não tenta converter o que já é um formato aceito", async () => {
    const ferr = ferramentas();

    await prepararFotos([arquivo("foto.jpg", "image/jpeg")], ferr);

    expect(ferr.chamadas).toEqual(["reduzir:foto.jpg"]);
  });

  it("reconhece HEIC pela extensão quando o navegador não informa o tipo", async () => {
    const ferr = ferramentas();

    await prepararFotos([arquivo("IMG_0042.HEIC", "")], ferr);

    expect(ferr.chamadas[0]).toBe("converter:IMG_0042.HEIC");
  });
});

describe("HEIC que não dá para converter (PP-5, FR-028)", () => {
  it("aponta a foto e deixa as outras seguirem", async () => {
    const ferr = ferramentas({
      async converterHeic(entrada) {
        if (entrada.name === "quebrada.heic") throw new Error("arquivo corrompido");
        return arquivo("ok.jpg", "image/jpeg");
      },
    });

    const { preparadas, falhas } = await prepararFotos(
      [
        arquivo("frente.jpg", "image/jpeg"),
        arquivo("quebrada.heic", "image/heic"),
        arquivo("verso.jpg", "image/jpeg"),
      ],
      ferr
    );

    expect(preparadas.map((f) => f.name)).toEqual(["frente.jpg", "verso.jpg"]);
    expect(falhas).toHaveLength(1);
    expect(falhas[0].arquivo).toBe("quebrada.heic");
  });

  it("numera a foto como o vendedor a vê, a partir de 1", async () => {
    const ferr = ferramentas({
      async converterHeic() {
        throw new Error("corrompido");
      },
    });

    const { falhas } = await prepararFotos(
      [arquivo("a.jpg", "image/jpeg"), arquivo("ruim.heic", "image/heic")],
      ferr
    );

    expect(falhas[0].indice).toBe(1);
    expect(falhas[0].mensagem).toContain("foto 2");
    expect(falhas[0].mensagem).toContain("ruim.heic");
  });

  it("devolve nenhuma foto preparada quando todas falham (PP-6)", async () => {
    const ferr = ferramentas({
      async converterHeic() {
        throw new Error("corrompido");
      },
    });

    const { preparadas, falhas } = await prepararFotos(
      [arquivo("a.heic", "image/heic"), arquivo("b.heic", "image/heic")],
      ferr
    );

    expect(preparadas).toEqual([]);
    expect(falhas).toHaveLength(2);
  });
});

describe("formato que não dá para enviar", () => {
  it("falha a foto quando sobra um formato fora dos três aceitos", async () => {
    const { preparadas, falhas } = await prepararFotos(
      [arquivo("animacao.gif", "image/gif")],
      ferramentas()
    );

    expect(preparadas).toEqual([]);
    expect(falhas[0].mensagem).toContain("image/gif");
  });

  it("falha quando a conversão devolve um formato inesperado", async () => {
    // Defesa contra bug nosso: melhor falhar a foto que quebrar a promessa do contrato.
    const ferr = ferramentas({
      async reduzir() {
        return arquivo("saida.bmp", "image/bmp");
      },
    });

    const { preparadas, falhas } = await prepararFotos(
      [arquivo("foto.jpg", "image/jpeg")],
      ferr
    );

    expect(preparadas).toEqual([]);
    expect(falhas[0].mensagem).toContain("image/bmp");
  });

  it("carrega o decodificador HEIC só quando aparece um HEIC (research.md R-004)", async () => {
    const converterHeic = vi.fn(async () => arquivo("x.jpg", "image/jpeg"));

    await prepararFotos(
      [arquivo("a.jpg", "image/jpeg"), arquivo("b.png", "image/png")],
      ferramentas({ converterHeic })
    );

    expect(converterHeic).not.toHaveBeenCalled();
  });
});
