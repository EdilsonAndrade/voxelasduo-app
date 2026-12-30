/**
 * O dublê local entrega imagens como o serviço entrega (EDI-160, T026).
 *
 * O que estes testes protegem é o modo offline: o painel inteiro — galeria, seleção,
 * aviso de série curta, falha de imagem — tem de poder ser exercitado sem nenhum
 * serviço no ar (FR-010). Se o dublê parar de seguir o contrato 1.1, o modo offline
 * vira uma demonstração mentirosa, e é isso que falha aqui.
 */

import { describe, expect, it } from "vitest";

import { criarClienteFalso } from "@/lib/conteudoProduto/clienteFalso";
import { FalhaConteudoProduto } from "@/lib/conteudoProduto/cliente";
import type { EventoConteudo, ImagemGerada, PedidoConteudo } from "@/lib/conteudoProduto/tipos";
import { MINIMO_IMAGENS } from "@/lib/conteudoProduto/tipos";

const FOTO = new File([new Uint8Array([1, 2, 3])], "frente.jpg", { type: "image/jpeg" });

function pedido(extra: Partial<PedidoConteudo> = {}): PedidoConteudo {
  return { fotos: [FOTO], gerarImagens: true, ...extra };
}

async function coletar(
  cenario: Parameters<typeof criarClienteFalso>[0] = "sucesso",
  extra: Partial<PedidoConteudo> = {}
): Promise<EventoConteudo[]> {
  const eventos: EventoConteudo[] = [];
  // Sem atraso: estes testes olham a sequência, não o ritmo.
  for await (const evento of criarClienteFalso(cenario, 0).gerar(pedido(extra))) {
    eventos.push(evento);
  }
  return eventos;
}

const nomes = (eventos: EventoConteudo[]) => eventos.map((e) => e.nome);
const imagens = (eventos: EventoConteudo[]): ImagemGerada[] =>
  eventos.filter((e) => e.nome === "image").map((e) => e.dados as ImagemGerada);

describe("o dublê e as imagens (contrato 1.1)", () => {
  it("entrega as cenas mais a imagem de medidas, e fecha com o resumo", async () => {
    const eventos = await coletar();

    expect(nomes(eventos)).toEqual([
      "titles",
      "description",
      "description",
      "description",
      "dimensions",
      "objections",
      "image",
      "image",
      "image",
      "image",
      "image_summary",
      "done",
    ]);
    expect(imagens(eventos).filter((i) => i.kind === "scene")).toHaveLength(MINIMO_IMAGENS);
    expect(imagens(eventos).filter((i) => i.kind === "measurement")).toHaveLength(1);
  });

  it("entrega as cenas fora de ordem, porque é assim que o serviço entrega", async () => {
    const cenas = imagens(await coletar()).filter((i) => i.kind === "scene");
    const posicoes = cenas.map((i) => i.position);

    expect(posicoes).not.toEqual([...posicoes].sort((a, b) => a - b));
    expect([...posicoes].sort((a, b) => a - b)).toEqual([0, 1, 2]);
  });

  it("manda JPEG de verdade, que o navegador consegue decodificar", async () => {
    for (const imagem of imagens(await coletar())) {
      expect(imagem.media_type).toBe("image/jpeg");
      // Os dois primeiros bytes de todo JPEG são FF D8, que em base64 abre com `/9j/`.
      expect(imagem.data_base64.startsWith("/9j/")).toBe(true);
      expect(atob(imagem.data_base64).length).toBeGreaterThan(300);
    }
  });

  it("numera a imagem de medidas depois das cenas, sem gastar uma posição de cena", async () => {
    const todas = imagens(await coletar("sucesso", { quantidadeImagens: 4 }));
    const medidas = todas.find((i) => i.kind === "measurement");

    expect(todas.filter((i) => i.kind === "scene")).toHaveLength(4);
    expect(medidas?.position).toBe(4);
  });

  it("não desenha medidas quando não há medida estabelecida", async () => {
    const eventos = await coletar("dimensoes_desconhecidas");
    const resumo = eventos.find((e) => e.nome === "image_summary");

    expect(imagens(eventos).some((i) => i.kind === "measurement")).toBe(false);
    expect(resumo?.dados).toMatchObject({ measurement_included: false });
  });
});

describe("o dublê e as três chaves", () => {
  it("sem texto, pula títulos e descrição mas ainda traz as medidas", async () => {
    const eventos = await coletar("sucesso", { gerarTexto: false });

    expect(nomes(eventos)).not.toContain("titles");
    expect(nomes(eventos)).not.toContain("description");
    expect(nomes(eventos)).toContain("dimensions");
  });

  it("sem objeções, pula só as objeções", async () => {
    expect(nomes(await coletar("sucesso", { gerarObjecoes: false }))).not.toContain("objections");
  });

  it("sem imagens, não entrega imagem nem resumo", async () => {
    const eventos = await coletar("sucesso", { gerarImagens: false });

    expect(nomes(eventos)).not.toContain("image");
    expect(nomes(eventos)).not.toContain("image_summary");
    expect(nomes(eventos).at(-1)).toBe("done");
  });

  it("só imagens não estabelece medida nenhuma, então não sai imagem de cotas", async () => {
    const eventos = await coletar("sucesso", { gerarTexto: false, gerarObjecoes: false });

    expect(nomes(eventos)).not.toContain("dimensions");
    expect(imagens(eventos).some((i) => i.kind === "measurement")).toBe(false);
  });

  it("recusa um pedido vazio antes de abrir o fluxo", async () => {
    const vazio = criarClienteFalso("sucesso", 0).gerar(
      pedido({ gerarTexto: false, gerarObjecoes: false, gerarImagens: false })
    );

    await expect(async () => {
      for await (const _ of vazio) void _;
    }).rejects.toThrow(FalhaConteudoProduto);
  });

  it("recusa uma contagem fora de 3 a 9", async () => {
    for (const quantidade of [2, 10]) {
      const fora = criarClienteFalso("sucesso", 0).gerar(pedido({ quantidadeImagens: quantidade }));
      await expect(async () => {
        for await (const _ of fora) void _;
      }).rejects.toMatchObject({ erro: { code: "invalid_image_count" } });
    }
  });
});

describe("o dublê e as falhas de imagem", () => {
  it("entrega menos cenas do que o pedido, e o resumo deixa isso contável", async () => {
    const eventos = await coletar("imagens_parciais", { quantidadeImagens: 3 });
    const resumo = eventos.find((e) => e.nome === "image_summary")?.dados as {
      requested: number;
      delivered: number;
      measurement_included: boolean;
    };

    expect(imagens(eventos).filter((i) => i.kind === "scene")).toHaveLength(2);
    // `delivered` conta a de medidas junto, então bate com `requested` mesmo faltando
    // uma cena. Quem quiser saber da falta tem de descontar a de medidas — é o que
    // `avisoDeFaltantes` faz.
    expect(resumo).toMatchObject({ requested: 3, delivered: 3, measurement_included: true });
    expect(resumo.delivered - 1).toBeLessThan(resumo.requested);
  });

  it("quando nenhuma imagem sai, o texto já entregue continua de pé", async () => {
    const eventos = await coletar("imagens_falham");

    expect(nomes(eventos)).toContain("titles");
    expect(nomes(eventos)).toContain("objections");
    expect(eventos.at(-1)).toEqual({
      nome: "error",
      dados: expect.objectContaining({ code: "image_provider_failed" }),
    });
  });
});
