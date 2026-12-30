import { describe, expect, it } from "vitest";

import {
  ESTADO_INICIAL,
  emAndamento,
  imagensAindaVindo,
  podeAplicar,
  reduzir,
} from "@/lib/conteudoProduto/estadoExecucao";
import type { AcaoExecucao, EstadoExecucao } from "@/lib/conteudoProduto/estadoExecucao";
import { MENSAGEM_FORA_DE_ORDEM, MENSAGEM_INCOMPLETA } from "@/lib/conteudoProduto/mensagensErro";
import type { EventoConteudo } from "@/lib/conteudoProduto/tipos";

const TITULOS: EventoConteudo = {
  nome: "titles",
  dados: { short: "Suporte de headset", long: "Suporte de headset impresso em 3D" },
};
const DIMENSOES: EventoConteudo = {
  nome: "dimensions",
  dados: { length_cm: 20, width_cm: 15, height_cm: 10, source: "photo_estimate" },
};
const OBJECOES: EventoConteudo = {
  nome: "objections",
  dados: {
    items: [
      { objection: "a?", answer: "a." },
      { objection: "b?", answer: "b." },
      { objection: "c?", answer: "c." },
    ],
  },
};
const FEITO: EventoConteudo = { nome: "done", dados: {} };
const pedaco = (chunk: string): EventoConteudo => ({ nome: "description", dados: { chunk } });

function aplicar(acoes: AcaoExecucao[], inicial = ESTADO_INICIAL): EstadoExecucao {
  return acoes.reduce(reduzir, inicial);
}

function execucaoCompleta(): EstadoExecucao {
  return aplicar([
    { tipo: "enviar" },
    { tipo: "evento", evento: TITULOS },
    { tipo: "evento", evento: pedaco("Suporte ") },
    { tipo: "evento", evento: pedaco("de headset.") },
    { tipo: "evento", evento: DIMENSOES },
    { tipo: "evento", evento: OBJECOES },
    { tipo: "evento", evento: FEITO },
  ]);
}

describe("o caminho feliz", () => {
  it("passa por enviando, recebendo e completo", () => {
    expect(reduzir(ESTADO_INICIAL, { tipo: "enviar" }).fase).toBe("enviando");
    expect(execucaoCompleta().fase).toBe("completo");
  });

  it("junta os pedaços da descrição sem nada no meio (FR-019)", () => {
    expect(execucaoCompleta().descricao).toBe("Suporte de headset.");
  });

  it("guarda títulos, dimensões e objeções", () => {
    const estado = execucaoCompleta();

    expect(estado.titulos?.short).toBe("Suporte de headset");
    expect(estado.dimensoes?.source).toBe("photo_estimate");
    expect(estado.objecoes).toHaveLength(3);
  });

  it("limpa o resultado anterior ao enviar de novo", () => {
    const estado = reduzir(execucaoCompleta(), { tipo: "enviar" });

    expect(estado.titulos).toBeUndefined();
    expect(estado.descricao).toBe("");
    expect(estado.fase).toBe("enviando");
  });
});

describe("só `done` completa (SR-1)", () => {
  it("um fluxo que acaba calado vira falha, não resultado pronto", () => {
    const estado = aplicar([
      { tipo: "enviar" },
      { tipo: "evento", evento: TITULOS },
      { tipo: "evento", evento: pedaco("metade da frase") },
      { tipo: "fluxoAcabou" },
    ]);

    expect(estado.fase).toBe("falhou");
    expect(estado.erro).toBe(MENSAGEM_INCOMPLETA);
  });

  it("não deixa aplicar um resultado pela metade", () => {
    const estado = aplicar([
      { tipo: "enviar" },
      { tipo: "evento", evento: TITULOS },
      { tipo: "fluxoAcabou" },
      { tipo: "aplicar" },
    ]);

    expect(podeAplicar(estado)).toBe(false);
    expect(estado.fase).toBe("falhou");
  });

  it("não desfaz uma execução que já tinha terminado", () => {
    const estado = reduzir(execucaoCompleta(), { tipo: "fluxoAcabou" });

    expect(estado.fase).toBe("completo");
  });
});

describe("fora de ordem é falha (SR-2)", () => {
  it("recusa dimensões antes dos títulos", () => {
    const estado = aplicar([{ tipo: "enviar" }, { tipo: "evento", evento: DIMENSOES }]);

    expect(estado.fase).toBe("falhou");
    expect(estado.erro).toBe(MENSAGEM_FORA_DE_ORDEM);
  });

  it("recusa um evento que volta atrás", () => {
    const estado = aplicar([
      { tipo: "enviar" },
      { tipo: "evento", evento: TITULOS },
      { tipo: "evento", evento: DIMENSOES },
      { tipo: "evento", evento: pedaco("tarde demais") },
    ]);

    expect(estado.fase).toBe("falhou");
    expect(estado.erro).toBe(MENSAGEM_FORA_DE_ORDEM);
  });

  it("recusa títulos repetidos", () => {
    const estado = aplicar([
      { tipo: "enviar" },
      { tipo: "evento", evento: TITULOS },
      { tipo: "evento", evento: TITULOS },
    ]);

    expect(estado.fase).toBe("falhou");
  });

  it("aceita description repetido, que o contrato permite", () => {
    const estado = aplicar([
      { tipo: "enviar" },
      { tipo: "evento", evento: TITULOS },
      { tipo: "evento", evento: pedaco("um ") },
      { tipo: "evento", evento: pedaco("dois ") },
      { tipo: "evento", evento: pedaco("três") },
    ]);

    expect(estado.fase).toBe("recebendo");
    expect(estado.descricao).toBe("um dois três");
  });

  it("recusa um fluxo que começa por qualquer coisa que não titles", () => {
    expect(aplicar([{ tipo: "enviar" }, { tipo: "evento", evento: FEITO }]).fase).toBe("falhou");
  });
});

describe("o evento error encerra a execução (ER-1, ER-2)", () => {
  it("falha mesmo depois de resultado já ter chegado", () => {
    const estado = aplicar([
      { tipo: "enviar" },
      { tipo: "evento", evento: TITULOS },
      { tipo: "evento", evento: pedaco("acabamento ") },
      {
        tipo: "evento",
        evento: {
          nome: "error",
          dados: { code: "provider_failed", message: "falhou", status: 502 },
        },
      },
    ]);

    expect(estado.fase).toBe("falhou");
    expect(estado.erro).toContain("IA");
  });

  it("não deixa aplicar depois de falhar no meio (Story 5 cenário 4)", () => {
    const estado = aplicar([
      { tipo: "enviar" },
      { tipo: "evento", evento: TITULOS },
      { tipo: "evento", evento: { nome: "error", dados: { code: "provider_failed", message: "x" } } },
      { tipo: "aplicar" },
    ]);

    expect(podeAplicar(estado)).toBe(false);
  });

  it("mantém na tela o que já tinha chegado, para o vendedor entender onde parou", () => {
    const estado = aplicar([
      { tipo: "enviar" },
      { tipo: "evento", evento: TITULOS },
      { tipo: "evento", evento: { nome: "error", dados: { code: "provider_failed", message: "x" } } },
    ]);

    expect(estado.titulos?.short).toBe("Suporte de headset");
  });
});

describe("aplicar e reiniciar", () => {
  it("só aplica a partir de completo", () => {
    expect(reduzir(execucaoCompleta(), { tipo: "aplicar" }).fase).toBe("aplicado");
    expect(reduzir(ESTADO_INICIAL, { tipo: "aplicar" }).fase).toBe("ocioso");
  });

  it("continua deixando aplicar depois de já ter aplicado uma vez", () => {
    const estado = reduzir(execucaoCompleta(), { tipo: "aplicar" });

    expect(podeAplicar(estado)).toBe(true);
  });

  it("reiniciar volta tudo ao início, para o vendedor mandar de novo (FR-023)", () => {
    const estado = reduzir(execucaoCompleta(), { tipo: "reiniciar" });

    expect(estado).toEqual(ESTADO_INICIAL);
  });
});

describe("emAndamento", () => {
  it("é verdade só enquanto a execução roda", () => {
    expect(emAndamento(ESTADO_INICIAL)).toBe(false);
    expect(emAndamento(reduzir(ESTADO_INICIAL, { tipo: "enviar" }))).toBe(true);
    expect(emAndamento(execucaoCompleta())).toBe(false);
  });
});

// --- Imagens (EDI-160, contrato 1.1) ---

const imagem = (position: number, kind: "scene" | "measurement" = "scene"): EventoConteudo => ({
  nome: "image",
  dados: { kind, position, media_type: "image/jpeg", data_base64: `bytes-${position}` },
});
const RESUMO: EventoConteudo = {
  nome: "image_summary",
  dados: { requested: 3, delivered: 3, measurement_included: false },
};

function comImagens(eventos: EventoConteudo[]): EstadoExecucao {
  return aplicar([
    { tipo: "enviar" },
    { tipo: "evento", evento: TITULOS },
    { tipo: "evento", evento: pedaco("Suporte.") },
    { tipo: "evento", evento: DIMENSOES },
    { tipo: "evento", evento: OBJECOES },
    ...eventos.map((evento) => ({ tipo: "evento" as const, evento })),
  ]);
}

describe("as imagens que chegam", () => {
  it("guarda cada imagem conforme ela chega, já ordenada por position", () => {
    const estado = comImagens([imagem(2), imagem(0), imagem(1)]);

    expect(estado.imagens.map((i) => i.position)).toEqual([0, 1, 2]);
  });

  it("deixa toda imagem que chega marcada (FR-035)", () => {
    const estado = comImagens([imagem(1), imagem(0)]);

    expect(estado.selecionadas).toEqual(new Set([0, 1]));
  });

  it("aceita a imagem de medidas depois das cenas", () => {
    const estado = comImagens([imagem(0), imagem(1), imagem(2), imagem(3, "measurement")]);

    expect(estado.imagens.at(-1)?.kind).toBe("measurement");
    expect(estado.selecionadas.has(3)).toBe(true);
  });

  it("guarda o resumo e ainda fecha em completo", () => {
    const estado = comImagens([imagem(0), RESUMO, FEITO]);

    expect(estado.resumoImagens).toEqual({
      requested: 3,
      delivered: 3,
      measurement_included: false,
    });
    expect(estado.fase).toBe("completo");
  });

  it("não deixa uma imagem voltar depois do resumo (SR-2)", () => {
    const estado = comImagens([imagem(0), RESUMO, imagem(1)]);

    expect(estado.fase).toBe("falhou");
    expect(estado.erro).toBe(MENSAGEM_FORA_DE_ORDEM);
  });

  it("começa sem imagem nenhuma e sem nada marcado", () => {
    expect(ESTADO_INICIAL.imagens).toEqual([]);
    expect(ESTADO_INICIAL.selecionadas.size).toBe(0);
  });

  it("limpa as imagens da execução anterior ao enviar de novo", () => {
    const denovo = reduzir(comImagens([imagem(0), RESUMO, FEITO]), { tipo: "enviar" });

    expect(denovo.imagens).toEqual([]);
    expect(denovo.selecionadas.size).toBe(0);
    expect(denovo.resumoImagens).toBeUndefined();
  });
});

describe("a ordem depende do que foi pedido (contrato 1.1 § 2.1)", () => {
  it("aceita abrir com dimensions quando o texto foi desligado", () => {
    const estado = aplicar([
      { tipo: "enviar", pediu: { texto: false, objecoes: true, imagens: true, quantidade: 3 } },
      { tipo: "evento", evento: DIMENSOES },
    ]);

    expect(estado.fase).toBe("recebendo");
  });

  it("aceita abrir com image quando só imagens foram pedidas", () => {
    const estado = aplicar([
      { tipo: "enviar", pediu: { texto: false, objecoes: false, imagens: true, quantidade: 3 } },
      { tipo: "evento", evento: imagem(0) },
    ]);

    expect(estado.fase).toBe("recebendo");
    expect(estado.imagens).toHaveLength(1);
  });

  it("ainda recusa abrir com dimensions quando o texto foi pedido", () => {
    const estado = aplicar([
      { tipo: "enviar", pediu: { texto: true, objecoes: true, imagens: true, quantidade: 3 } },
      { tipo: "evento", evento: DIMENSOES },
    ]);

    expect(estado.fase).toBe("falhou");
    expect(estado.erro).toBe(MENSAGEM_FORA_DE_ORDEM);
  });

  it("recusa abrir com image quando as imagens vinham depois do texto pedido", () => {
    const estado = aplicar([
      { tipo: "enviar", pediu: { texto: false, objecoes: true, imagens: true, quantidade: 3 } },
      { tipo: "evento", evento: imagem(0) },
    ]);

    expect(estado.fase).toBe("falhou");
  });

  it("nunca aceita done como primeiro evento", () => {
    for (const pediu of [
      { texto: true, objecoes: true, imagens: true, quantidade: 3 },
      { texto: false, objecoes: false, imagens: true, quantidade: 3 },
    ]) {
      expect(aplicar([{ tipo: "enviar", pediu }, { tipo: "evento", evento: FEITO }]).fase).toBe(
        "falhou"
      );
    }
  });
});

describe("uma falha de imagem não leva o texto junto (FR-039, T042)", () => {
  const FALHA_IMAGEM: EventoConteudo = {
    nome: "error",
    dados: { code: "image_provider_failed", message: "falhou", status: 502 },
  };

  it("deixa aplicar o texto que já tinha chegado", () => {
    const estado = comImagens([FALHA_IMAGEM]);

    expect(estado.fase).toBe("falhou");
    expect(podeAplicar(estado)).toBe(true);
    expect(estado.titulos).toBeDefined();
    expect(estado.objecoes).toHaveLength(3);
  });

  it("guarda o código, não só a frase", () => {
    expect(comImagens([FALHA_IMAGEM]).codigoErro).toBe("image_provider_failed");
  });

  it("aplica de verdade, chegando em aplicado", () => {
    const estado = reduzir(comImagens([FALHA_IMAGEM]), { tipo: "aplicar" });

    expect(estado.fase).toBe("aplicado");
  });

  it("não deixa aplicar quando a falha foi do próprio texto", () => {
    const estado = aplicar([
      { tipo: "enviar" },
      { tipo: "evento", evento: TITULOS },
      {
        tipo: "evento",
        evento: { nome: "error", dados: { code: "provider_failed", message: "x", status: 502 } },
      },
    ]);

    expect(podeAplicar(estado)).toBe(false);
  });

  it("não deixa aplicar quando as imagens falharam sem nenhum texto ter saído", () => {
    const estado = aplicar([
      { tipo: "enviar", pediu: { texto: false, objecoes: false, imagens: true, quantidade: 3 } },
      { tipo: "evento", evento: FALHA_IMAGEM },
    ]);

    expect(podeAplicar(estado)).toBe(false);
  });
});

describe("quantas imagens ainda estão vindo", () => {
  function emGeracao(eventos: EventoConteudo[], quantidade = 3): EstadoExecucao {
    return aplicar([
      { tipo: "enviar", pediu: { texto: true, objecoes: true, imagens: true, quantidade } },
      { tipo: "evento", evento: TITULOS },
      { tipo: "evento", evento: pedaco("Suporte.") },
      { tipo: "evento", evento: DIMENSOES },
      { tipo: "evento", evento: OBJECOES },
      ...eventos.map((evento) => ({ tipo: "evento" as const, evento })),
    ]);
  }

  it("conta todas as pedidas antes de a primeira chegar", () => {
    expect(imagensAindaVindo(emGeracao([]))).toBe(3);
  });

  it("desconta cada uma que chega", () => {
    expect(imagensAindaVindo(emGeracao([imagem(0)]))).toBe(2);
    expect(imagensAindaVindo(emGeracao([imagem(0), imagem(1)]))).toBe(1);
  });

  it("chega a zero quando todas chegaram", () => {
    expect(imagensAindaVindo(emGeracao([imagem(0), imagem(1), imagem(2)]))).toBe(0);
  });

  it("não conta a imagem de medidas como uma das pedidas", () => {
    // Ela vem por cima do pedido, então não pode abater um lugar reservado de cena.
    const estado = emGeracao([imagem(0), imagem(3, "measurement")]);

    expect(imagensAindaVindo(estado)).toBe(2);
  });

  it("para de prometer assim que o resumo fecha a parte de imagens", () => {
    // Duas das três vieram e o resumo chegou: a terceira não vem mais.
    const estado = emGeracao([
      imagem(0),
      imagem(1),
      { nome: "image_summary", dados: { requested: 3, delivered: 2, measurement_included: false } },
    ]);

    expect(imagensAindaVindo(estado)).toBe(0);
  });

  it("não promete nada quando a execução acabou", () => {
    const estado = emGeracao([imagem(0), RESUMO, FEITO]);

    expect(imagensAindaVindo(estado)).toBe(0);
  });

  it("não promete nada quando a execução falhou", () => {
    const estado = emGeracao([
      { nome: "error", dados: { code: "image_provider_failed", message: "x", status: 502 } },
    ]);

    expect(imagensAindaVindo(estado)).toBe(0);
  });

  it("não promete nada quando as imagens não foram pedidas", () => {
    const estado = aplicar([
      { tipo: "enviar", pediu: { texto: true, objecoes: true, imagens: false, quantidade: 3 } },
      { tipo: "evento", evento: TITULOS },
    ]);

    expect(imagensAindaVindo(estado)).toBe(0);
  });

  it("acompanha a quantidade que o vendedor pediu, não um número fixo", () => {
    expect(imagensAindaVindo(emGeracao([], 7))).toBe(7);
  });
});
