import { describe, expect, it } from "vitest";

import { criarClienteHttp } from "@/lib/conteudoProduto/cliente";

/** Captura o `FormData` que o cliente envia, sem subir nada de rede. */
async function corpoEnviado(nota?: string): Promise<FormData> {
  const fetchOriginal = globalThis.fetch;
  let enviado: FormData | undefined;

  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    enviado = init?.body as FormData;
    // 400 encerra o fluxo logo, sem precisar simular um stream inteiro.
    return new Response(JSON.stringify({ code: "no_photo", message: "sem foto" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  try {
    const cliente = criarClienteHttp("http://localhost:8000");
    const foto = new File([new Uint8Array([0xff, 0xd8, 0xff])], "frente.jpg", {
      type: "image/jpeg",
    });
    for await (const _ of cliente.gerar({ fotos: [foto], nota })) {
      // o 400 acima interrompe antes de qualquer evento
    }
  } catch {
    // a falha é esperada: o que interessa é o corpo que chegou a ser montado
  } finally {
    globalThis.fetch = fetchOriginal;
  }

  if (!enviado) throw new Error("o cliente não chegou a montar um corpo");
  return enviado;
}

describe("o corpo do pedido", () => {
  it("desliga as imagens explicitamente", async () => {
    // No contrato 1.1 a ausência de `generate_images` significa `true`. Enquanto
    // o painel de seleção (EDI-160, fase D) não existe, omitir o campo faria o
    // vendedor pagar por três imagens a cada geração sem poder vê-las nem
    // desligá-las. Este teste existe para que o campo não suma por descuido.
    const corpo = await corpoEnviado();

    expect(corpo.get("generate_images")).toBe("false");
  });

  it("manda a foto e a nota como o serviço espera", async () => {
    const corpo = await corpoEnviado("Suporte de headset preto fosco.");

    expect(corpo.getAll("photos")).toHaveLength(1);
    expect(corpo.get("note")).toBe("Suporte de headset preto fosco.");
  });

  it("omite a nota quando ela está em branco", async () => {
    const corpo = await corpoEnviado("   ");

    expect(corpo.get("note")).toBeNull();
  });
});
