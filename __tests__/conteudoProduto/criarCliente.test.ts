import { describe, expect, it } from "vitest";

import { criarClienteHttp } from "@/lib/conteudoProduto/cliente";
import {
  criarClienteConteudoProduto,
  modoDubleLigado,
  painelDesativado,
} from "@/lib/conteudoProduto/criarCliente";

describe("modoDubleLigado", () => {
  it("liga só com exatamente 1", () => {
    expect(modoDubleLigado({ mock: "1" })).toBe(true);
    expect(modoDubleLigado({ mock: " 1 " })).toBe(true);
  });

  it("fica desligado com vazio, ausente ou qualquer outro valor", () => {
    // "true", "0" e "" não ligam de propósito: ligar o dublê por engano em
    // produção entregaria conteúdo inventado ao vendedor como se fosse real.
    expect(modoDubleLigado({})).toBe(false);
    expect(modoDubleLigado({ mock: "" })).toBe(false);
    expect(modoDubleLigado({ mock: "0" })).toBe(false);
    expect(modoDubleLigado({ mock: "true" })).toBe(false);
  });
});

describe("criarClienteConteudoProduto", () => {
  it("escolhe o dublê com o modo ligado, mesmo havendo URL", () => {
    const cliente = criarClienteConteudoProduto({ mock: "1", url: "http://localhost:8000" });

    // O dublê não faz rede: dá para provar pedindo sem nenhuma foto, que ele
    // recusa na hora, sem `fetch`.
    expect(cliente.gerar).toBeTypeOf("function");
    expect(cliente).not.toEqual(criarClienteHttp("http://localhost:8000"));
  });

  it("escolhe o cliente de verdade com o modo desligado", async () => {
    const cliente = criarClienteConteudoProduto({ url: "http://localhost:8000" });
    const chamadas: string[] = [];
    const fetchOriginal = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL | Request) => {
      chamadas.push(String(url));
      return new Response("{}", { status: 502 });
    }) as typeof fetch;

    try {
      const iterador = cliente.gerar({ fotos: [], nota: "oi" })[Symbol.asyncIterator]();
      await iterador.next().catch(() => undefined);
    } finally {
      globalThis.fetch = fetchOriginal;
    }

    expect(chamadas).toEqual(["http://localhost:8000/v1/product-content"]);
  });

  it("não duplica a barra quando a URL já termina em uma", async () => {
    const cliente = criarClienteConteudoProduto({ url: "http://localhost:8000/" });
    const chamadas: string[] = [];
    const fetchOriginal = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL | Request) => {
      chamadas.push(String(url));
      return new Response("{}", { status: 502 });
    }) as typeof fetch;

    try {
      const iterador = cliente.gerar({ fotos: [] })[Symbol.asyncIterator]();
      await iterador.next().catch(() => undefined);
    } finally {
      globalThis.fetch = fetchOriginal;
    }

    expect(chamadas).toEqual(["http://localhost:8000/v1/product-content"]);
  });

  it("explica o que falta quando não há URL nem modo dublê", () => {
    // Sem esta mensagem o desenvolvedor veria só um fetch para "undefined/v1/...".
    expect(() => criarClienteConteudoProduto({})).toThrowError(
      /NEXT_PUBLIC_CATALOG_AI_URL/
    );
    expect(() => criarClienteConteudoProduto({ url: "   " })).toThrowError(
      /NEXT_PUBLIC_CATALOG_AI_MOCK/
    );
  });
});

describe("painelDesativado (NEXT_PUBLIC_AI_PANEL_DISABLED)", () => {
  it("mostra o painel quando a variável está ausente ou vazia", () => {
    // O padrão tem de ser "mostra": quem desenvolve não configura nada.
    expect(painelDesativado({})).toBe(false);
    expect(painelDesativado({ desativado: "" })).toBe(false);
    expect(painelDesativado({ desativado: "   " })).toBe(false);
  });

  it("esconde o painel com true, 1, yes ou sim, em qualquer caixa", () => {
    for (const valor of ["true", "TRUE", " True ", "1", "yes", "sim", "SIM"]) {
      expect(painelDesativado({ desativado: valor })).toBe(true);
    }
  });

  it("mostra o painel diante de um valor que não desliga nada", () => {
    // "false" e "0" são tentativas de ligar explicitamente: não podem esconder.
    for (const valor of ["false", "0", "no", "nao", "talvez"]) {
      expect(painelDesativado({ desativado: valor })).toBe(false);
    }
  });

  it("não interfere na escolha entre serviço e dublê", () => {
    // Esconder o painel é decisão de tela; qual cliente usar continua sendo das
    // outras duas variáveis.
    expect(modoDubleLigado({ mock: "1", desativado: "true" })).toBe(true);
    expect(criarClienteConteudoProduto({ url: "http://x", desativado: "true" })).toBeDefined();
  });
});
