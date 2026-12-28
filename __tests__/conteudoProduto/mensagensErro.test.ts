import { describe, expect, it } from "vitest";

import {
  MENSAGEM_FORA_DE_ORDEM,
  MENSAGEM_INCOMPLETA,
  mensagemDeErro,
} from "@/lib/conteudoProduto/mensagensErro";
import type { CodigoErro } from "@/lib/conteudoProduto/tipos";

const TODOS: CodigoErro[] = [
  "no_photo",
  "too_many_photos",
  "unsupported_format",
  "photo_too_large",
  "provider_failed",
];

describe("mensagemDeErro", () => {
  it.each(TODOS)("dá mensagem em português para o código %s", (code) => {
    const mensagem = mensagemDeErro({ code, message: "cru" });

    expect(mensagem.length).toBeGreaterThan(10);
    expect(mensagem).not.toBe("cru");
  });

  it("dá mensagens distintas às três falhas nomeadas (FR-022)", () => {
    const fotos = mensagemDeErro({ code: "too_many_photos", message: "" });
    const tamanho = mensagemDeErro({ code: "photo_too_large", message: "" });
    const servico = mensagemDeErro({ code: "provider_failed", message: "" });

    expect(new Set([fotos, tamanho, servico]).size).toBe(3);
  });

  it("fala de quantidade de fotos, de tamanho e de serviço, cada uma na sua", () => {
    expect(mensagemDeErro({ code: "too_many_photos", message: "" })).toContain("5 fotos");
    expect(mensagemDeErro({ code: "photo_too_large", message: "" })).toContain("5 MB");
    expect(mensagemDeErro({ code: "provider_failed", message: "" })).toContain("IA");
  });

  it("aponta qual foto, em número que bate com a miniatura", () => {
    // photo_index é base 0 no fio; o vendedor conta a partir de 1.
    const mensagem = mensagemDeErro({ code: "photo_too_large", message: "", photo_index: 2 });

    expect(mensagem).toContain("foto 3");
  });

  it("não cita foto nenhuma quando o erro não aponta uma", () => {
    expect(mensagemDeErro({ code: "provider_failed", message: "" })).not.toContain("foto ");
  });

  it("dá a mesma mensagem nos dois caminhos de entrega", () => {
    // Para quem olha a tela, se a falha veio antes ou depois do fluxo abrir
    // não muda nada; só o código importa.
    const antes = mensagemDeErro({ code: "provider_failed", message: "" });
    const durante = mensagemDeErro({ code: "provider_failed", message: "", status: 502 });

    expect(antes).toBe(durante);
  });

  it("cai na mensagem do serviço para um código desconhecido", () => {
    const mensagem = mensagemDeErro({
      code: "disk_full" as CodigoErro,
      message: "Sem espaço em disco.",
    });

    expect(mensagem).toBe("Sem espaço em disco.");
  });
});

describe("mensagens que não vêm de um código", () => {
  it("distingue fluxo incompleto e fora de ordem das falhas nomeadas", () => {
    const nomeadas = TODOS.map((code) => mensagemDeErro({ code, message: "" }));

    expect(nomeadas).not.toContain(MENSAGEM_INCOMPLETA);
    expect(nomeadas).not.toContain(MENSAGEM_FORA_DE_ORDEM);
    expect(MENSAGEM_INCOMPLETA).not.toBe(MENSAGEM_FORA_DE_ORDEM);
  });
});
