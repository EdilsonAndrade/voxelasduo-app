import { describe, expect, it } from "vitest";

import {
  aplicarAoFormulario,
  camposQueSeraoSobrescritos,
} from "@/lib/conteudoProduto/aplicarAoFormulario";
import type {
  CamposPreenchiveis,
  RascunhoAplicavel,
} from "@/lib/conteudoProduto/aplicarAoFormulario";

const VAZIO: CamposPreenchiveis = {
  nome: "",
  tituloShopee: "",
  descricao: "",
  embalagemEnvio: { comprimentoCm: "", larguraCm: "", alturaCm: "" },
  fotos: [],
};

const RASCUNHO: RascunhoAplicavel = {
  titulos: {
    short: "Suporte de Headset Preto Fosco",
    long: "Suporte de Headset em Impressão 3D Preto Fosco — Base Antiderrapante",
  },
  descricao: "Suporte de headset impresso em 3D.",
  dimensoes: { length_cm: 20, width_cm: 15, height_cm: 10, source: "photo_estimate" },
};

describe("aplicarAoFormulario", () => {
  it("leva cada campo do resultado ao campo certo do formulário", () => {
    const resultado = aplicarAoFormulario(VAZIO, RASCUNHO);

    expect(resultado.nome).toBe("Suporte de Headset Preto Fosco");
    expect(resultado.descricao).toBe("Suporte de headset impresso em 3D.");
    expect(resultado.embalagemEnvio).toEqual({
      comprimentoCm: "20",
      larguraCm: "15",
      alturaCm: "10",
    });
  });

  it("leva o título longo ao campo da Shopee (EDI-158)", () => {
    const resultado = aplicarAoFormulario(VAZIO, RASCUNHO);

    expect(resultado.tituloShopee).toBe(
      "Suporte de Headset em Impressão 3D Preto Fosco — Base Antiderrapante"
    );
  });

  it("escreve as medidas como texto que o campo decimal aceita", () => {
    const resultado = aplicarAoFormulario(VAZIO, RASCUNHO);

    // "20", não "20.0" nem 20: o input é texto.
    expect(resultado.embalagemEnvio.comprimentoCm).toBe("20");
    expect(typeof resultado.embalagemEnvio.larguraCm).toBe("string");
  });

  it("aceita medida fracionada", () => {
    const resultado = aplicarAoFormulario(VAZIO, {
      ...RASCUNHO,
      dimensoes: { length_cm: 20.5, width_cm: 15, height_cm: 9.25, source: "prompt" },
    });

    expect(resultado.embalagemEnvio.comprimentoCm).toBe("20.5");
    expect(resultado.embalagemEnvio.alturaCm).toBe("9.25");
  });

  it("não toca em campo nenhum fora dos que preenche", () => {
    const comExtras = { ...VAZIO, preco: "99,90", estoque: "7" };

    const resultado = aplicarAoFormulario(comExtras, RASCUNHO);

    expect(resultado.preco).toBe("99,90");
    expect(resultado.estoque).toBe("7");
  });

  it("não muta o objeto recebido", () => {
    const atuais = { ...VAZIO, embalagemEnvio: { ...VAZIO.embalagemEnvio } };

    aplicarAoFormulario(atuais, RASCUNHO);

    expect(atuais.nome).toBe("");
    expect(atuais.embalagemEnvio.comprimentoCm).toBe("");
  });

  it("preserva o peso, que o painel não gera", () => {
    const comPeso = {
      ...VAZIO,
      embalagemEnvio: { ...VAZIO.embalagemEnvio, pesoGramas: "850" },
    };

    const resultado = aplicarAoFormulario(comPeso, RASCUNHO);

    expect(resultado.embalagemEnvio.pesoGramas).toBe("850");
  });
});

describe("medidas desconhecidas deixam os campos como estavam (AR-1)", () => {
  const desconhecidas: RascunhoAplicavel = {
    ...RASCUNHO,
    dimensoes: { length_cm: null, width_cm: null, height_cm: null, source: "unknown" },
  };

  it("não apaga medida que o vendedor já tinha digitado", () => {
    const preenchido: CamposPreenchiveis = {
      ...VAZIO,
      embalagemEnvio: { comprimentoCm: "30", larguraCm: "20", alturaCm: "12" },
    };

    const resultado = aplicarAoFormulario(preenchido, desconhecidas);

    expect(resultado.embalagemEnvio).toEqual({
      comprimentoCm: "30",
      larguraCm: "20",
      alturaCm: "12",
    });
  });

  it("deixa os campos vazios quando já estavam vazios", () => {
    const resultado = aplicarAoFormulario(VAZIO, desconhecidas);

    expect(resultado.embalagemEnvio).toEqual({
      comprimentoCm: "",
      larguraCm: "",
      alturaCm: "",
    });
  });

  it("ainda aplica título e descrição", () => {
    const resultado = aplicarAoFormulario(VAZIO, desconhecidas);

    expect(resultado.nome).toBe("Suporte de Headset Preto Fosco");
    expect(resultado.descricao).toBe("Suporte de headset impresso em 3D.");
  });
});

describe("aplica o que está na tela, com as edições do vendedor (AR-2)", () => {
  it("usa o título editado no painel, não o que a IA mandou", () => {
    // O painel entrega o rascunho já editado; este teste prova que nada aqui
    // volta ao valor original.
    const editado: RascunhoAplicavel = {
      ...RASCUNHO,
      titulos: { short: "Meu título à mão", long: "Meu título longo à mão" },
    };

    const resultado = aplicarAoFormulario(VAZIO, editado);

    expect(resultado.nome).toBe("Meu título à mão");
    expect(resultado.tituloShopee).toBe("Meu título longo à mão");
  });

  it("usa a descrição editada", () => {
    const resultado = aplicarAoFormulario(VAZIO, {
      ...RASCUNHO,
      descricao: "Descrição que eu reescrevi.",
    });

    expect(resultado.descricao).toBe("Descrição que eu reescrevi.");
  });

  it("mantém o que havia quando o rascunho não traz aquele pedaço", () => {
    const preenchido = { ...VAZIO, nome: "Nome que eu pus", descricao: "Minha descrição" };

    const resultado = aplicarAoFormulario(preenchido, { descricao: "" });

    expect(resultado.nome).toBe("Nome que eu pus");
    expect(resultado.descricao).toBe("Minha descrição");
  });
});

describe("camposQueSeraoSobrescritos", () => {
  it("não avisa nada quando o formulário está vazio", () => {
    expect(camposQueSeraoSobrescritos(VAZIO, RASCUNHO)).toEqual([]);
  });

  it("lista o que o vendedor já tinha escrito", () => {
    const preenchido: CamposPreenchiveis = {
      nome: "Suporte",
      tituloShopee: "Suporte longo",
      descricao: "Minha descrição",
      embalagemEnvio: { comprimentoCm: "30", larguraCm: "", alturaCm: "" },
      fotos: [],
    };

    expect(camposQueSeraoSobrescritos(preenchido, RASCUNHO)).toEqual([
      "Nome",
      "Título Shopee",
      "Descrição",
      "medidas da embalagem",
    ]);
  });

  it("não avisa sobre medidas quando a origem é desconhecida, porque elas ficam", () => {
    const preenchido: CamposPreenchiveis = {
      ...VAZIO,
      embalagemEnvio: { comprimentoCm: "30", larguraCm: "20", alturaCm: "12" },
    };

    const avisos = camposQueSeraoSobrescritos(preenchido, {
      ...RASCUNHO,
      dimensoes: { length_cm: null, width_cm: null, height_cm: null, source: "unknown" },
    });

    expect(avisos).not.toContain("medidas da embalagem");
  });
});
