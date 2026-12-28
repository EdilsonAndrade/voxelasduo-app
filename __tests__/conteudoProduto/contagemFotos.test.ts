import { describe, expect, it } from "vitest";

import {
  adicionarFotos,
  ehHeic,
  ehImagemUtilizavel,
  motivoBloqueioEnvio,
  podeEnviar,
  removerFoto,
} from "@/lib/conteudoProduto/fotos";

function foto(nome: string, tipo = "image/jpeg"): File {
  return new File([new Uint8Array([1, 2, 3])], nome, { type: tipo });
}

function fotos(quantidade: number): File[] {
  return Array.from({ length: quantidade }, (_, i) => foto(`foto-${i}.jpg`));
}

describe("adicionarFotos", () => {
  it("aceita até cinco fotos", () => {
    const { fotos: resultado, recusas } = adicionarFotos([], fotos(5));

    expect(resultado).toHaveLength(5);
    expect(recusas).toEqual([]);
  });

  it("recusa a sexta foto com mensagem legível", () => {
    const { recusas } = adicionarFotos(fotos(5), [foto("sexta.jpg")]);

    expect(recusas).toHaveLength(1);
    expect(recusas[0].motivo).toBe("limite");
    expect(recusas[0].mensagem).toContain("sexta.jpg");
    expect(recusas[0].mensagem).toContain("5");
  });

  it("deixa as cinco que já estavam intactas ao recusar a sexta (FR-014)", () => {
    const atuais = fotos(5);

    const { fotos: resultado } = adicionarFotos(atuais, [foto("sexta.jpg")]);

    expect(resultado).toHaveLength(5);
    expect(resultado.map((f) => f.name)).toEqual(atuais.map((f) => f.name));
  });

  it("aceita o que cabe e recusa só o excedente num lote", () => {
    const { fotos: resultado, recusas } = adicionarFotos(fotos(3), [
      foto("a.jpg"),
      foto("b.jpg"),
      foto("c.jpg"),
    ]);

    expect(resultado).toHaveLength(5);
    expect(recusas).toHaveLength(1);
    expect(recusas[0].arquivo).toBe("c.jpg");
  });

  it("conta foto repetida como mais uma", () => {
    const mesma = foto("igual.jpg");

    const { fotos: resultado } = adicionarFotos([], [mesma, mesma]);

    expect(resultado).toHaveLength(2);
  });

  it("recusa o que não é imagem utilizável", () => {
    const { fotos: resultado, recusas } = adicionarFotos([], [
      foto("documento.pdf", "application/pdf"),
    ]);

    expect(resultado).toEqual([]);
    expect(recusas[0].motivo).toBe("formato");
    expect(recusas[0].mensagem).toContain("documento.pdf");
  });

  it("preserva a ordem em que as fotos entraram", () => {
    // A nota pode dizer "a segunda foto tem uma trena", então a ordem é informação.
    const { fotos: resultado } = adicionarFotos([foto("frente.jpg")], [foto("trena.jpg")]);

    expect(resultado.map((f) => f.name)).toEqual(["frente.jpg", "trena.jpg"]);
  });
});

describe("ehHeic / ehImagemUtilizavel", () => {
  it("reconhece HEIC pelo tipo", () => {
    expect(ehHeic(foto("foto.heic", "image/heic"))).toBe(true);
    expect(ehHeic(foto("foto.heif", "image/heif"))).toBe(true);
  });

  it("reconhece HEIC pela extensão quando o navegador não informa o tipo", () => {
    // Acontece de verdade com arquivo vindo da galeria em alguns Android.
    expect(ehHeic(foto("IMG_0042.HEIC", ""))).toBe(true);
  });

  it("aceita os três formatos do contrato", () => {
    expect(ehImagemUtilizavel(foto("a.jpg", "image/jpeg"))).toBe(true);
    expect(ehImagemUtilizavel(foto("a.png", "image/png"))).toBe(true);
    expect(ehImagemUtilizavel(foto("a.webp", "image/webp"))).toBe(true);
  });

  it("aceita HEIC porque a preparação converte antes de enviar", () => {
    expect(ehImagemUtilizavel(foto("a.heic", "image/heic"))).toBe(true);
  });

  it("recusa o que não é imagem", () => {
    expect(ehImagemUtilizavel(foto("a.pdf", "application/pdf"))).toBe(false);
    expect(ehImagemUtilizavel(foto("a.gif", "image/gif"))).toBe(false);
  });
});

describe("removerFoto", () => {
  it("tira só a foto pedida", () => {
    const atuais = [foto("a.jpg"), foto("b.jpg"), foto("c.jpg")];

    expect(removerFoto(atuais, 1).map((f) => f.name)).toEqual(["a.jpg", "c.jpg"]);
  });

  it("abre espaço para uma nova depois de cheio", () => {
    const { fotos: resultado } = adicionarFotos(removerFoto(fotos(5), 0), [foto("nova.jpg")]);

    expect(resultado).toHaveLength(5);
    expect(resultado.map((f) => f.name)).toContain("nova.jpg");
  });
});

describe("podeEnviar / motivoBloqueioEnvio", () => {
  it("bloqueia sem nenhuma foto (FR-015)", () => {
    expect(podeEnviar([])).toBe(false);
    expect(motivoBloqueioEnvio([])).toContain("pelo menos 1 foto");
  });

  it("libera de uma a cinco fotos", () => {
    for (let n = 1; n <= 5; n += 1) {
      expect(podeEnviar(fotos(n))).toBe(true);
      expect(motivoBloqueioEnvio(fotos(n))).toBeUndefined();
    }
  });

  it("bloqueia acima de cinco", () => {
    expect(podeEnviar(fotos(6))).toBe(false);
    expect(motivoBloqueioEnvio(fotos(6))).toContain("no máximo 5");
  });
});
