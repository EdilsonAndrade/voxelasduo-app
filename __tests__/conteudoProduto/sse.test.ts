import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { interpretarQuadro, lerFluxo, lerQuadros } from "@/lib/conteudoProduto/sse";
import type { Dimensoes, EventoConteudo, Objecoes, Titulos } from "@/lib/conteudoProduto/tipos";

/**
 * O exemplo da seção 5 do contrato, copiado literalmente.
 *
 * O teste `mantém-se igual ao contrato` abaixo compara esta cópia com o arquivo
 * de verdade quando o repositório do serviço está ao lado (é como o CLAUDE.md
 * manda trabalhar). Guardamos a cópia em vez de só ler o arquivo para a suíte
 * do front não quebrar onde o outro repositório não existe.
 */
const EXEMPLO_SECAO_5 = `event: titles
data: {"short":"Suporte de Headset Preto Fosco Impresso em 3D","long":"Suporte de Headset em Impressão 3D Preto Fosco — Base Antiderrapante, Encaixe Universal para Fones Gamer e de Estúdio"}

event: description
data: {"chunk":"Suporte de headset impresso em 3D com acabamento preto fosco. "}

event: description
data: {"chunk":"A base larga mantém o fone estável na mesa e o encaixe aberto serve para modelos gamer e de estúdio."}

event: dimensions
data: {"length_cm":20,"width_cm":15,"height_cm":10,"source":"photo_estimate"}

event: objections
data: {"items":[{"objection":"Será que aguenta o peso de um headset pesado?","answer":"A base larga e o preenchimento interno sustentam fones de até 500 g sem tombar."},{"objection":"O plástico impresso não risca o fone?","answer":"A área de apoio é lisa e arredondada, sem cantos vivos em contato com o arco."},{"objection":"Serve no meu modelo de fone?","answer":"O encaixe é aberto e universal, pensado para arcos de até 4 cm de largura."}]}

event: done
data: {}
`;

const CAMINHO_CONTRATO = path.resolve(
  __dirname,
  "../../../voxelasduo-api/contracts/product-content.md"
);

function fluxoDeTextos(...pedacos: string[]): ReadableStream<Uint8Array> {
  const codificador = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controlador) {
      for (const pedaco of pedacos) controlador.enqueue(codificador.encode(pedaco));
      controlador.close();
    },
  });
}

async function coletar(fluxo: AsyncIterable<EventoConteudo>): Promise<EventoConteudo[]> {
  const eventos: EventoConteudo[] = [];
  for await (const evento of fluxo) eventos.push(evento);
  return eventos;
}

describe("lerQuadros", () => {
  it("lê um fluxo bem formado na ordem em que chegou", () => {
    const quadros = lerQuadros(EXEMPLO_SECAO_5);

    expect(quadros.map((q) => q.nome)).toEqual([
      "titles",
      "description",
      "description",
      "dimensions",
      "objections",
      "done",
    ]);
  });

  it("aceita CRLF do mesmo jeito que LF", () => {
    const comCrlf = EXEMPLO_SECAO_5.replace(/\n/g, "\r\n");

    expect(lerQuadros(comCrlf).map((q) => q.nome)).toEqual(lerQuadros(EXEMPLO_SECAO_5).map((q) => q.nome));
  });

  it("junta várias linhas data: do mesmo quadro", () => {
    const quadros = lerQuadros('event: description\ndata: {"chunk":"a\ndata: b"}\n\n');

    expect(quadros).toHaveLength(1);
    expect(quadros[0].dados).toBe('{"chunk":"a\nb"}');
  });

  it("ignora linhas que não são event: nem data:", () => {
    const quadros = lerQuadros(
      'event: done\n: comentário do padrão SSE\ndata: {}\n\n<connection closes>\n'
    );

    expect(quadros).toHaveLength(1);
    expect(quadros[0].nome).toBe("done");
  });

  it("não inventa quadro para um event: sem data:", () => {
    expect(lerQuadros("event: titles\n\n")).toEqual([]);
  });
});

describe("interpretarQuadro", () => {
  it("devolve o evento tipado", () => {
    const evento = interpretarQuadro({ nome: "titles", dados: '{"short":"a","long":"b"}' });

    expect(evento).toEqual({ nome: "titles", dados: { short: "a", long: "b" } });
  });

  it("descarta um nome de evento que o contrato não prevê", () => {
    expect(interpretarQuadro({ nome: "progresso", dados: "{}" })).toBeUndefined();
  });

  it("descarta dados que não são JSON", () => {
    expect(interpretarQuadro({ nome: "titles", dados: "quase json" })).toBeUndefined();
  });

  it("descarta JSON que não é objeto", () => {
    expect(interpretarQuadro({ nome: "titles", dados: "42" })).toBeUndefined();
  });
});

describe("lerFluxo", () => {
  it("entrega os seis eventos do exemplo do contrato", async () => {
    const eventos = await coletar(lerFluxo(fluxoDeTextos(EXEMPLO_SECAO_5)));

    expect(eventos.map((e) => e.nome)).toEqual([
      "titles",
      "description",
      "description",
      "dimensions",
      "objections",
      "done",
    ]);
  });

  it("remonta um quadro partido entre dois pedaços da rede", async () => {
    // O corte cai no meio do JSON dos títulos: um leitor ingênuo perderia o evento.
    const corte = EXEMPLO_SECAO_5.indexOf("Base Antiderrapante");
    const eventos = await coletar(
      lerFluxo(fluxoDeTextos(EXEMPLO_SECAO_5.slice(0, corte), EXEMPLO_SECAO_5.slice(corte)))
    );

    expect(eventos.map((e) => e.nome)).toEqual([
      "titles",
      "description",
      "description",
      "dimensions",
      "objections",
      "done",
    ]);
    expect((eventos[0].dados as Titulos).long).toContain("Base Antiderrapante");
  });

  it("remonta quadros cortados caractere a caractere", async () => {
    const eventos = await coletar(lerFluxo(fluxoDeTextos(...EXEMPLO_SECAO_5.split(""))));

    expect(eventos).toHaveLength(6);
    expect(eventos[5].nome).toBe("done");
  });

  it("entrega o último quadro mesmo sem linha em branco no fim", async () => {
    const semLinhaFinal = 'event: done\ndata: {}';

    const eventos = await coletar(lerFluxo(fluxoDeTextos(semLinhaFinal)));

    expect(eventos.map((e) => e.nome)).toEqual(["done"]);
  });

  it("não entrega evento nenhum quando o fluxo corta no meio de um quadro", async () => {
    const eventos = await coletar(lerFluxo(fluxoDeTextos('event: titles\ndata: {"short":"a","lo')));

    expect(eventos).toEqual([]);
  });

  it("para de entregar quando o sinal é abortado", async () => {
    const controle = new AbortController();
    controle.abort();

    const eventos = await coletar(lerFluxo(fluxoDeTextos(EXEMPLO_SECAO_5), controle.signal));

    expect(eventos.length).toBeLessThan(6);
  });
});

describe("o exemplo do contrato", () => {
  it("carrega os valores que o painel vai mostrar", async () => {
    const eventos = await coletar(lerFluxo(fluxoDeTextos(EXEMPLO_SECAO_5)));

    const titulos = eventos.find((e) => e.nome === "titles")!.dados as Titulos;
    const dimensoes = eventos.find((e) => e.nome === "dimensions")!.dados as Dimensoes;
    const objecoes = eventos.find((e) => e.nome === "objections")!.dados as Objecoes;
    const descricao = eventos
      .filter((e) => e.nome === "description")
      .map((e) => (e.dados as { chunk: string }).chunk)
      .join("");

    expect(titulos.short.length).toBeLessThanOrEqual(60);
    expect(titulos.long.length).toBeLessThanOrEqual(120);
    expect(dimensoes.source).toBe("photo_estimate");
    expect(objecoes.items.length).toBeGreaterThanOrEqual(3);
    expect(objecoes.items.length).toBeLessThanOrEqual(5);
    expect(descricao).toContain("base larga");
  });

  it.skipIf(!existsSync(CAMINHO_CONTRATO))(
    "mantém-se igual ao bloco da seção 5 do contrato",
    () => {
      // O contrato vem de outro repositório, e no Windows o git entrega o
      // arquivo com CRLF (`core.autocrlf`). Sem normalizar, nenhum bloco casa
      // e o teste acusa "o contrato mudou" quando só a quebra de linha mudou.
      const contrato = readFileSync(CAMINHO_CONTRATO, "utf-8").replace(/\r\n/g, "\n");
      const blocos = [...contrato.matchAll(/^```text\n([\s\S]*?)^```/gm)].map((m) => m[1]);
      // O primeiro fluxo completo é o da seção 5: a 1.1 acrescentou exemplos
      // com imagens, que também terminam em `done` mas não são este.
      const sucesso = blocos.find(
        (b) => b.includes("event: done") && !b.includes("event: image")
      );

      expect(
        sucesso,
        "A seção 5 do contrato não tem mais um bloco de fluxo terminando em `done`."
      ).toBeDefined();
      expect(
        sucesso!.trim(),
        "A cópia do exemplo neste teste divergiu do contrato. Atualize EXEMPLO_SECAO_5."
      ).toBe(EXEMPLO_SECAO_5.trim());
    }
  );
});

// --- Contrato 1.1: os eventos de imagem (EDI-160, T024) ---

describe("os eventos de imagem", () => {
  it("reconhece `image` e entrega os campos do fio", () => {
    const quadro = {
      nome: "image",
      dados: JSON.stringify({
        kind: "scene",
        position: 1,
        media_type: "image/jpeg",
        data_base64: "/9j/abc",
      }),
    };

    expect(interpretarQuadro(quadro)).toEqual({
      nome: "image",
      dados: { kind: "scene", position: 1, media_type: "image/jpeg", data_base64: "/9j/abc" },
    });
  });

  it("reconhece `image_summary`", () => {
    const quadro = {
      nome: "image_summary",
      dados: JSON.stringify({ requested: 3, delivered: 4, measurement_included: true }),
    };

    expect(interpretarQuadro(quadro)?.nome).toBe("image_summary");
  });

  it("segue ignorando um nome que não conhece, sem derrubar a execução", () => {
    expect(interpretarQuadro({ nome: "thumbnail", dados: "{}" })).toBeUndefined();
  });
});
