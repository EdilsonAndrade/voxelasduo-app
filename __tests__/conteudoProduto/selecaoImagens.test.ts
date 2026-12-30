/**
 * As regras de seleção das imagens geradas (EDI-160, US3, T025).
 */

import { describe, expect, it } from "vitest";

import {
  alternar,
  avisoDeFaltantes,
  comoDataUrl,
  imagensSelecionadas,
  ordenarImagens,
  podeDesmarcar,
} from "@/lib/conteudoProduto/selecaoImagens";
import type { ImagemGerada } from "@/lib/conteudoProduto/tipos";

function imagem(position: number, kind: ImagemGerada["kind"] = "scene"): ImagemGerada {
  return { kind, position, media_type: "image/jpeg", data_base64: `bytes-${position}` };
}

describe("a ordem em que o vendedor vê as imagens", () => {
  it("ordena por position, não pela ordem de chegada", () => {
    const chegada = [imagem(2), imagem(0), imagem(1)];

    expect(ordenarImagens(chegada).map((i) => i.position)).toEqual([0, 1, 2]);
  });

  it("deixa a imagem de medidas no fim, porque a posição dela é a última", () => {
    const chegada = [imagem(3, "measurement"), imagem(1), imagem(0), imagem(2)];

    expect(ordenarImagens(chegada).at(-1)?.kind).toBe("measurement");
  });

  it("não altera a lista recebida", () => {
    const chegada = [imagem(2), imagem(0)];
    ordenarImagens(chegada);

    expect(chegada.map((i) => i.position)).toEqual([2, 0]);
  });
});

describe("desmarcar a última é impossível (FR-036)", () => {
  it("deixa desmarcar enquanto sobrar outra marcada", () => {
    expect(podeDesmarcar(new Set([0, 1]), 0)).toBe(true);
    expect(alternar(new Set([0, 1]), 0)).toEqual(new Set([1]));
  });

  it("recusa desmarcar quando ela é a única", () => {
    expect(podeDesmarcar(new Set([2]), 2)).toBe(false);
    expect(alternar(new Set([2]), 2)).toEqual(new Set([2]));
  });

  it("marca de volta o que estava desmarcado", () => {
    expect(alternar(new Set([0]), 1)).toEqual(new Set([0, 1]));
  });
});

describe("quais imagens vão para o produto", () => {
  it("devolve só as marcadas, já na ordem de exibição", () => {
    const todas = [imagem(2), imagem(0), imagem(1)];

    expect(imagensSelecionadas(todas, new Set([2, 0])).map((i) => i.position)).toEqual([0, 2]);
  });

  it("devolve vazio quando a execução não gerou imagem nenhuma", () => {
    expect(imagensSelecionadas([], new Set())).toEqual([]);
  });
});

describe("o aviso de série curta", () => {
  it("cala quando veio tudo o que foi pedido", () => {
    expect(
      avisoDeFaltantes({ requested: 3, delivered: 3, measurement_included: false })
    ).toBeNull();
  });

  it("cala quando a de medidas fez `delivered` passar de `requested`", () => {
    expect(avisoDeFaltantes({ requested: 3, delivered: 4, measurement_included: true })).toBeNull();
  });

  it("acusa a cena que faltou mesmo quando a de medidas mascara a conta", () => {
    // 3 pedidas, 2 cenas + 1 de medidas: `delivered` bate com `requested` e ainda
    // assim faltou uma cena. Descontar a de medidas é o que revela.
    expect(avisoDeFaltantes({ requested: 3, delivered: 3, measurement_included: true })).toBe(
      "1 imagem não ficou pronta. As outras estão abaixo e podem ser aplicadas."
    );
  });

  it("concorda no plural quando faltou mais de uma", () => {
    expect(avisoDeFaltantes({ requested: 5, delivered: 3, measurement_included: false })).toBe(
      "2 imagens não ficaram prontas. As outras estão abaixo e podem ser aplicadas."
    );
  });

  it("cala quando ainda não houve resumo", () => {
    expect(avisoDeFaltantes(undefined)).toBeNull();
  });
});

describe("o endereço que a <img> recebe", () => {
  it("monta o data URL com o tipo e os bytes que vieram", () => {
    expect(comoDataUrl(imagem(0))).toBe("data:image/jpeg;base64,bytes-0");
  });
});
