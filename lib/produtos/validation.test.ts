import { describe, expect, it } from "vitest";
import { validarProduto } from "./validation";

const payloadValido = {
  nome: "Vaso Voronoi",
  descricao: "Vaso decorativo impresso em 3D.",
  preco: 4990,
  estoque: 10,
  categoria: "decoracao",
  fotos: ["https://blob.example/vaso.jpg"],
};

describe("validarProduto", () => {
  it("aceita um payload completo e válido", () => {
    expect(validarProduto(payloadValido)).toEqual({});
  });

  it("rejeita preço zero ou negativo", () => {
    expect(validarProduto({ ...payloadValido, preco: 0 })).toHaveProperty("preco");
    expect(validarProduto({ ...payloadValido, preco: -100 })).toHaveProperty("preco");
  });

  it("rejeita estoque negativo", () => {
    expect(validarProduto({ ...payloadValido, estoque: -1 })).toHaveProperty("estoque");
  });

  it("rejeita campo obrigatório ausente", () => {
    const { nome, ...semNome } = payloadValido;
    void nome;
    expect(validarProduto(semNome)).toHaveProperty("nome");
  });

  it("aceita fotos vazio — rascunho pode ficar sem foto; a cobrança é na hora de publicar", () => {
    expect(validarProduto({ ...payloadValido, fotos: [] })).toEqual({});
  });

  it("rejeita fotos que não sejam uma lista de textos", () => {
    expect(validarProduto({ ...payloadValido, fotos: "foto.jpg" })).toHaveProperty("fotos");
    expect(validarProduto({ ...payloadValido, fotos: [""] })).toHaveProperty("fotos");
    expect(validarProduto({ ...payloadValido, fotos: [1] })).toHaveProperty("fotos");
  });

  it("aceita publicado booleano e rejeita qualquer outro tipo", () => {
    expect(validarProduto({ ...payloadValido, publicado: false })).toEqual({});
    expect(validarProduto({ ...payloadValido, publicado: true })).toEqual({});
    expect(validarProduto({ ...payloadValido, publicado: "sim" })).toHaveProperty("publicado");
  });

  it("no modo parcial, ignora campos ausentes e valida só os presentes", () => {
    expect(validarProduto({ preco: 100 }, { parcial: true })).toEqual({});
    expect(validarProduto({ preco: -1 }, { parcial: true })).toHaveProperty("preco");
  });

  const custoProducaoValido = {
    pesoPecaGramas: 120,
    tempoImpressaoHoras: 4.5,
    tempoMaoDeObraHoras: 0.25,
    precoCarreteCentavos: 10000,
    pesoCarreteGramas: 1000,
    margemPerdaPercentual: 10,
    precoImpressoraCentavos: 457000,
    vidaUtilImpressoraHoras: 4000,
    consumoEletricoKwh: 0.15,
    tarifaEnergiaCentavos: 90,
    valorHoraTrabalhoCentavos: 3000,
    custoEmbalagemCentavos: 350,
  };

  it("aceita produto sem custoProducao (campo opcional)", () => {
    expect(validarProduto(payloadValido)).toEqual({});
  });

  it("aceita custoProducao completo e válido", () => {
    expect(validarProduto({ ...payloadValido, custoProducao: custoProducaoValido })).toEqual({});
  });

  it("aceita margemPerdaPercentual igual a zero", () => {
    expect(
      validarProduto({
        ...payloadValido,
        custoProducao: { ...custoProducaoValido, margemPerdaPercentual: 0 },
      })
    ).toEqual({});
  });

  it("rejeita custoProducao com campo obrigatório ausente", () => {
    const { pesoPecaGramas, ...semPeso } = custoProducaoValido;
    void pesoPecaGramas;
    expect(
      validarProduto({ ...payloadValido, custoProducao: semPeso })
    ).toHaveProperty("custoProducao");
  });

  it("rejeita custoProducao com campo zero ou negativo", () => {
    expect(
      validarProduto({
        ...payloadValido,
        custoProducao: { ...custoProducaoValido, pesoCarreteGramas: 0 },
      })
    ).toHaveProperty("custoProducao");
    expect(
      validarProduto({
        ...payloadValido,
        custoProducao: { ...custoProducaoValido, precoImpressoraCentavos: -1 },
      })
    ).toHaveProperty("custoProducao");
  });

  it("rejeita margemPerdaPercentual negativa", () => {
    expect(
      validarProduto({
        ...payloadValido,
        custoProducao: { ...custoProducaoValido, margemPerdaPercentual: -5 },
      })
    ).toHaveProperty("custoProducao");
  });

  it("rejeita custoProducao em formato inválido", () => {
    expect(validarProduto({ ...payloadValido, custoProducao: "não é objeto" })).toHaveProperty(
      "custoProducao"
    );
  });

  const embalagemEnvioValida = {
    pesoGramas: 250,
    alturaCm: 10,
    larguraCm: 15,
    comprimentoCm: 20,
  };

  it("aceita produto sem embalagemEnvio (campo opcional)", () => {
    expect(validarProduto(payloadValido)).toEqual({});
  });

  it("aceita embalagemEnvio completo e válido", () => {
    expect(validarProduto({ ...payloadValido, embalagemEnvio: embalagemEnvioValida })).toEqual({});
  });

  it("rejeita embalagemEnvio com campo obrigatório ausente", () => {
    const { pesoGramas, ...semPeso } = embalagemEnvioValida;
    void pesoGramas;
    expect(validarProduto({ ...payloadValido, embalagemEnvio: semPeso })).toHaveProperty(
      "embalagemEnvio"
    );
  });

  it("rejeita embalagemEnvio com campo zero ou negativo", () => {
    expect(
      validarProduto({ ...payloadValido, embalagemEnvio: { ...embalagemEnvioValida, pesoGramas: 0 } })
    ).toHaveProperty("embalagemEnvio");
    expect(
      validarProduto({
        ...payloadValido,
        embalagemEnvio: { ...embalagemEnvioValida, alturaCm: -1 },
      })
    ).toHaveProperty("embalagemEnvio");
  });

  it("rejeita embalagemEnvio em formato inválido", () => {
    expect(validarProduto({ ...payloadValido, embalagemEnvio: "não é objeto" })).toHaveProperty(
      "embalagemEnvio"
    );
  });

  it("aceita produto sem fichaTecnica (campo opcional)", () => {
    expect(validarProduto(payloadValido)).toEqual({});
  });

  it("aceita fichaTecnica vazia ({})", () => {
    expect(validarProduto({ ...payloadValido, fichaTecnica: {} })).toEqual({});
  });

  it("aceita fichaTecnica preenchida parcialmente (só material)", () => {
    expect(
      validarProduto({ ...payloadValido, fichaTecnica: { material: "PLA" } })
    ).toEqual({});
  });

  it("aceita fichaTecnica com todos os campos preenchidos e válidos", () => {
    expect(
      validarProduto({
        ...payloadValido,
        fichaTecnica: {
          alturaCm: 20,
          larguraCm: 15,
          comprimentoCm: 10,
          pesoGramas: 250,
          material: "PLA",
          itensInclusos: ["1 vaso", "1 prato"],
          modelo: "Estrela Led 15cm",
          corCabo: "Branco",
        },
      })
    ).toEqual({});
  });

  it("rejeita alturaCm/larguraCm/comprimentoCm/pesoGramas zero ou negativo quando presentes", () => {
    expect(
      validarProduto({ ...payloadValido, fichaTecnica: { alturaCm: 0 } })
    ).toHaveProperty("fichaTecnica");
    expect(
      validarProduto({ ...payloadValido, fichaTecnica: { larguraCm: -5 } })
    ).toHaveProperty("fichaTecnica");
    expect(
      validarProduto({ ...payloadValido, fichaTecnica: { comprimentoCm: 0 } })
    ).toHaveProperty("fichaTecnica");
    expect(
      validarProduto({ ...payloadValido, fichaTecnica: { pesoGramas: -1 } })
    ).toHaveProperty("fichaTecnica");
  });

  it("rejeita material vazio quando presente", () => {
    expect(
      validarProduto({ ...payloadValido, fichaTecnica: { material: "" } })
    ).toHaveProperty("fichaTecnica");
  });

  it("rejeita modelo vazio quando presente", () => {
    expect(
      validarProduto({ ...payloadValido, fichaTecnica: { modelo: "" } })
    ).toHaveProperty("fichaTecnica");
  });

  it("rejeita corCabo vazio quando presente", () => {
    expect(
      validarProduto({ ...payloadValido, fichaTecnica: { corCabo: "" } })
    ).toHaveProperty("fichaTecnica");
  });

  it("rejeita itensInclusos com item vazio quando presente", () => {
    expect(
      validarProduto({ ...payloadValido, fichaTecnica: { itensInclusos: ["1 vaso", ""] } })
    ).toHaveProperty("fichaTecnica");
  });

  it("rejeita fichaTecnica em formato inválido", () => {
    expect(validarProduto({ ...payloadValido, fichaTecnica: "não é objeto" })).toHaveProperty(
      "fichaTecnica"
    );
  });

  describe("taxa de falha e taxas dos canais (EDI-106)", () => {
    const custo = {
      pesoPecaGramas: 100,
      tempoImpressaoHoras: 2,
      tempoMaoDeObraHoras: 1,
      precoCarreteCentavos: 10000,
      pesoCarreteGramas: 1000,
      margemPerdaPercentual: 0,
      precoImpressoraCentavos: 400000,
      vidaUtilImpressoraHoras: 4000,
      consumoEletricoKwh: 0.15,
      tarifaEnergiaCentavos: 90,
      valorHoraTrabalhoCentavos: 100,
      custoEmbalagemCentavos: 500,
    };

    it("aceita custoProducao sem taxa de falha e com taxa válida", () => {
      expect(validarProduto({ ...payloadValido, custoProducao: custo })).toEqual({});
      expect(
        validarProduto({ ...payloadValido, custoProducao: { ...custo, taxaFalhaPercentual: 10 } })
      ).toEqual({});
    });

    it("rejeita taxa de falha negativa ou >= 100", () => {
      for (const taxaFalhaPercentual of [-1, 100, 150, "10"]) {
        expect(
          validarProduto({ ...payloadValido, custoProducao: { ...custo, taxaFalhaPercentual } })
        ).toHaveProperty("custoProducao");
      }
    });

    it("aceita custoProducao com custo de acessórios válido (EDI-108)", () => {
      expect(
        validarProduto({ ...payloadValido, custoProducao: { ...custo, custoAcessoriosCentavos: 163 } })
      ).toEqual({});
      expect(
        validarProduto({ ...payloadValido, custoProducao: { ...custo, custoAcessoriosCentavos: 0 } })
      ).toEqual({});
    });

    it("rejeita custo de acessórios negativo ou não numérico", () => {
      for (const custoAcessoriosCentavos of [-1, "163"]) {
        expect(
          validarProduto({ ...payloadValido, custoProducao: { ...custo, custoAcessoriosCentavos } })
        ).toHaveProperty("custoProducao");
      }
    });

    it("aceita taxasCanais vazio e parcial", () => {
      expect(validarProduto({ ...payloadValido, taxasCanais: {} })).toEqual({});
      expect(
        validarProduto({ ...payloadValido, taxasCanais: { shopeeTaxaPercentual: 20 } })
      ).toEqual({});
    });

    it("valida o anúncio pago em taxasCanais (EDI-137)", () => {
      expect(validarProduto({ ...payloadValido, taxasCanais: { anuncio: { ativo: true, roasMeta: 8 } } })).toEqual({});
      expect(validarProduto({ ...payloadValido, taxasCanais: { anuncio: { ativo: true, roasMeta: 0 } } })).toEqual({
        taxasCanais: "Anúncio pago: ROAS meta inválido (maior que 0 e até 100).",
      });
    });

    it("rejeita taxasCanais com percentual fora do intervalo ou taxa fixa negativa", () => {
      expect(validarProduto({ ...payloadValido, taxasCanais: { shopeeTaxaPercentual: 100 } })).toHaveProperty("taxasCanais");
      expect(validarProduto({ ...payloadValido, taxasCanais: { siteTaxaPercentual: -1 } })).toHaveProperty("taxasCanais");
      expect(validarProduto({ ...payloadValido, taxasCanais: { siteTaxaFixaCentavos: -5 } })).toHaveProperty("taxasCanais");
      expect(validarProduto({ ...payloadValido, taxasCanais: "x" })).toHaveProperty("taxasCanais");
    });

    it("aceita override de margemMinimaPercentual em % do preço e rejeita negativo ou >= 100", () => {
      expect(
        validarProduto({ ...payloadValido, taxasCanais: { margemMinimaPercentual: 25 } })
      ).toEqual({});
      expect(
        validarProduto({ ...payloadValido, taxasCanais: { margemMinimaPercentual: 100 } })
      ).toHaveProperty("taxasCanais");
      expect(
        validarProduto({ ...payloadValido, taxasCanais: { margemMinimaPercentual: -1 } })
      ).toHaveProperty("taxasCanais");
    });

    it("aceita override de margemDesejadaPercentual em % do preço e rejeita negativo ou >= 100", () => {
      expect(
        validarProduto({ ...payloadValido, taxasCanais: { margemDesejadaPercentual: 40 } })
      ).toEqual({});
      expect(
        validarProduto({ ...payloadValido, taxasCanais: { margemDesejadaPercentual: 115 } })
      ).toHaveProperty("taxasCanais");
      expect(
        validarProduto({ ...payloadValido, taxasCanais: { margemDesejadaPercentual: -1 } })
      ).toHaveProperty("taxasCanais");
    });

    it("aceita precosCanais vazio e parcial", () => {
      expect(validarProduto({ ...payloadValido, precosCanais: {} })).toEqual({});
      expect(
        validarProduto({ ...payloadValido, precosCanais: { mercadoLivre: 5490 } })
      ).toEqual({});
    });

    it("rejeita precosCanais com valor zero, negativo, não inteiro ou formato inválido", () => {
      expect(validarProduto({ ...payloadValido, precosCanais: { mercadoLivre: 0 } })).toHaveProperty("precosCanais");
      expect(validarProduto({ ...payloadValido, precosCanais: { shopee: -100 } })).toHaveProperty("precosCanais");
      expect(validarProduto({ ...payloadValido, precosCanais: { mercadoLivre: 10.5 } })).toHaveProperty("precosCanais");
      expect(validarProduto({ ...payloadValido, precosCanais: "x" })).toHaveProperty("precosCanais");
    });
  });

  describe("publicação no catálogo da Meta (EDI-109)", () => {
    it("aceita metaCatalogo com e sem textos próprios", () => {
      expect(validarProduto({ ...payloadValido, metaCatalogo: { publicar: true } })).toEqual({});
      expect(
        validarProduto({
          ...payloadValido,
          metaCatalogo: { publicar: false, titulo: "Chaveiro 🔥", descricao: "A partir de R$ 39,90" },
        })
      ).toEqual({});
    });

    it("exige publicar booleano e formato de objeto", () => {
      expect(validarProduto({ ...payloadValido, metaCatalogo: {} })).toHaveProperty("metaCatalogo");
      expect(validarProduto({ ...payloadValido, metaCatalogo: { publicar: "sim" } })).toHaveProperty("metaCatalogo");
      expect(validarProduto({ ...payloadValido, metaCatalogo: [] })).toHaveProperty("metaCatalogo");
    });

    it("rejeita título acima de 200 e descrição acima de 9999 caracteres", () => {
      expect(
        validarProduto({ ...payloadValido, metaCatalogo: { publicar: true, titulo: "a".repeat(201) } })
      ).toHaveProperty("metaCatalogo");
      expect(
        validarProduto({ ...payloadValido, metaCatalogo: { publicar: true, titulo: "a".repeat(200) } })
      ).toEqual({});
      expect(
        validarProduto({ ...payloadValido, metaCatalogo: { publicar: true, descricao: "a".repeat(10000) } })
      ).toHaveProperty("metaCatalogo");
    });
  });

  describe("caminho do arquivo .3mf no computador", () => {
    it("aceita caminho de disco, de rede e o campo vazio", () => {
      expect(
        validarProduto({ ...payloadValido, caminhoArquivo3mf: "G:\\Meu Drive\\3D\\dragão.3mf" })
      ).toEqual({});
      expect(
        validarProduto({ ...payloadValido, caminhoArquivo3mf: "\\\\nas\\3d\\dragao.3mf" })
      ).toEqual({});
      expect(validarProduto({ ...payloadValido, caminhoArquivo3mf: "" })).toEqual({});
    });

    it("rejeita caminho relativo, com aspas, longo demais ou que não seja texto", () => {
      expect(validarProduto({ ...payloadValido, caminhoArquivo3mf: "3D\\dragao.3mf" })).toHaveProperty(
        "caminhoArquivo3mf"
      );
      expect(
        validarProduto({ ...payloadValido, caminhoArquivo3mf: '"D:\\3D\\dragao.3mf"' })
      ).toHaveProperty("caminhoArquivo3mf");
      expect(
        validarProduto({ ...payloadValido, caminhoArquivo3mf: "D:\\" + "a".repeat(500) })
      ).toHaveProperty("caminhoArquivo3mf");
      expect(validarProduto({ ...payloadValido, caminhoArquivo3mf: 42 })).toHaveProperty(
        "caminhoArquivo3mf"
      );
    });
  });

  describe("link do modelo 3D de origem", () => {
    it("aceita um endereço http(s) e o campo vazio", () => {
      expect(
        validarProduto({
          ...payloadValido,
          linkModelo3d: "https://makerworld.com/pt/models/1670898-dragao",
        })
      ).toEqual({});
      expect(validarProduto({ ...payloadValido, linkModelo3d: "" })).toEqual({});
    });

    it("rejeita endereço sem http(s), com espaço ou que não seja texto", () => {
      expect(
        validarProduto({ ...payloadValido, linkModelo3d: "makerworld.com/modelo" })
      ).toHaveProperty("linkModelo3d");
      expect(
        validarProduto({ ...payloadValido, linkModelo3d: "https://exemplo.com/a b" })
      ).toHaveProperty("linkModelo3d");
      expect(validarProduto({ ...payloadValido, linkModelo3d: 42 })).toHaveProperty("linkModelo3d");
    });

    it("rejeita endereço acima de 500 caracteres", () => {
      const base = "https://makerworld.com/";
      expect(
        validarProduto({ ...payloadValido, linkModelo3d: base + "a".repeat(501 - base.length) })
      ).toHaveProperty("linkModelo3d");
      expect(
        validarProduto({ ...payloadValido, linkModelo3d: base + "a".repeat(500 - base.length) })
      ).toEqual({});
    });
  });
});

describe("título longo da Shopee (EDI-158)", () => {
  it("aceita o payload sem o campo — ele é opcional", () => {
    expect(validarProduto(payloadValido)).toEqual({});
  });

  it("aceita o campo vazio, que é o estado de todo produto salvo antes dele existir", () => {
    expect(validarProduto({ ...payloadValido, tituloShopee: "" })).toEqual({});
  });

  it("aceita exatamente 120 caracteres", () => {
    expect(validarProduto({ ...payloadValido, tituloShopee: "a".repeat(120) })).toEqual({});
  });

  it("recusa 121 caracteres citando a Shopee", () => {
    const erros = validarProduto({ ...payloadValido, tituloShopee: "a".repeat(121) });

    expect(erros.tituloShopee).toContain("Shopee");
    expect(erros.tituloShopee).toContain("120");
  });

  it("conta caracteres e não bytes, para título acentuado caber", () => {
    // 120 "ã" são 240 bytes em UTF-8; contar bytes recusaria um título válido.
    expect(validarProduto({ ...payloadValido, tituloShopee: "ã".repeat(120) })).toEqual({});
  });

  it("recusa um valor que não é texto", () => {
    expect(validarProduto({ ...payloadValido, tituloShopee: 42 })).toHaveProperty("tituloShopee");
  });

  it("na edição parcial, segue opcional", () => {
    expect(validarProduto({ preco: 1000 }, { parcial: true })).toEqual({});
    expect(validarProduto({ tituloShopee: "" }, { parcial: true })).toEqual({});
  });
});
