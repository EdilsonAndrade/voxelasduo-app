import { describe, expect, it } from "vitest";

import {
  ESTADO_INICIAL,
  emAndamento,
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
