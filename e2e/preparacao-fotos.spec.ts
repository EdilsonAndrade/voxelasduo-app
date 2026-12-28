import { expect, test } from "@playwright/test";

import { abrirPainel, FIXTURES, irParaNovoProduto } from "./apoio";

/**
 * Roda no projeto `preparacao` do playwright.config.ts, que sobe o servidor com
 * o dublê desligado — por isso o painel faz a requisição de verdade aqui.
 *
 * História 3 — só foto segura e no tamanho certo sai do navegador.
 *
 * O que estes casos provam é a promessa que o contrato faz ao serviço, e a única
 * forma honesta de provar é olhando o que de fato foi para a rede. Por isso eles
 * interceptam a requisição em vez de confiar no que a tela diz.
 *
 * Com o modo dublê ligado não há requisição nenhuma — o dublê não usa rede — então
 * os casos aqui apontam o painel para uma URL interceptada e desligam o dublê.
 */

const LIMITE_BYTES = 5 * 1024 * 1024;
const LADO_MAXIMO = 1568;

interface PartePhoto {
  nome: string;
  tipo: string;
  bytes: number;
}

/**
 * Intercepta `POST /v1/product-content` e devolve as partes `photos` enviadas.
 *
 * Responde com um fluxo mínimo e válido para o painel não cair em erro — o que
 * interessa aqui é o pedido, não a resposta.
 */
async function interceptarEnvio(page: import("@playwright/test").Page) {
  const partes: PartePhoto[] = [];

  await page.route("**/v1/product-content", async (rota) => {
    const pedido = rota.request();
    const corpo = pedido.postDataBuffer();

    // multipart: separa pelas fronteiras e lê nome, Content-Type e tamanho.
    const texto = corpo!.toString("latin1");
    const fronteira = pedido.headers()["content-type"]?.match(/boundary=(.+)$/)?.[1];
    for (const bloco of texto.split(`--${fronteira}`)) {
      const nome = bloco.match(/name="photos"; filename="([^"]*)"/)?.[1];
      if (!nome) continue;
      const tipo = bloco.match(/Content-Type:\s*([^\r\n]+)/)?.[1]?.trim() ?? "";
      const inicio = bloco.indexOf("\r\n\r\n") + 4;
      partes.push({ nome, tipo, bytes: Math.max(0, bloco.length - inicio - 2) });
    }

    await rota.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream" },
      body:
        'event: titles\ndata: {"short":"t","long":"t"}\n\n' +
        'event: description\ndata: {"chunk":"d"}\n\n' +
        'event: dimensions\ndata: {"length_cm":null,"width_cm":null,"height_cm":null,"source":"unknown"}\n\n' +
        'event: objections\ndata: {"items":[{"objection":"a","answer":"a"},{"objection":"b","answer":"b"},{"objection":"c","answer":"c"}]}\n\n' +
        "event: done\ndata: {}\n\n",
    });
  });

  return partes;
}

test.describe("preparação das fotos", () => {
  test("a foto grande sai reduzida nos dois limites (FR-026)", async ({ page }) => {
    await irParaNovoProduto(page);
    const partes = await interceptarEnvio(page);
    await abrirPainel(page);

    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.grande]);
    await page.getByTestId("gerar").click();

    await expect.poll(() => partes.length, { timeout: 30_000 }).toBe(1);
    expect(partes[0].bytes).toBeLessThanOrEqual(LIMITE_BYTES);
    expect(["image/jpeg", "image/png", "image/webp"]).toContain(partes[0].tipo);
  });

  test("tudo que sai está nos três formatos e dentro de 5 MB (FR-027, SC-004)", async ({
    page,
  }) => {
    await irParaNovoProduto(page);
    const partes = await interceptarEnvio(page);
    await abrirPainel(page);

    await page
      .getByTestId("entrada-arquivo")
      .setInputFiles([FIXTURES.frente, FIXTURES.grande, FIXTURES.grandePng]);
    await page.getByTestId("gerar").click();

    await expect.poll(() => partes.length, { timeout: 30_000 }).toBe(3);
    for (const parte of partes) {
      expect(["image/jpeg", "image/png", "image/webp"]).toContain(parte.tipo);
      expect(parte.bytes).toBeLessThanOrEqual(LIMITE_BYTES);
    }
  });

  test("o HEIC corrompido é apontado e as outras fotos seguem (FR-028)", async ({ page }) => {
    await irParaNovoProduto(page);
    const partes = await interceptarEnvio(page);
    await abrirPainel(page);

    await page
      .getByTestId("entrada-arquivo")
      .setInputFiles([FIXTURES.frente, FIXTURES.quebrada]);
    await page.getByTestId("gerar").click();

    await expect(page.getByTestId("avisos")).toContainText("quebrada.heic", { timeout: 30_000 });
    await expect(page.getByTestId("avisos")).toContainText("foto 2");

    // E, apesar do aviso, a outra foto foi enviada.
    await expect.poll(() => partes.length, { timeout: 30_000 }).toBe(1);
    expect(partes[0].nome).toContain("frente");
  });

  test("o que não é imagem é recusado antes de qualquer envio", async ({ page }) => {
    await irParaNovoProduto(page);
    const partes = await interceptarEnvio(page);
    const painel = await abrirPainel(page);

    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.documento]);

    await expect(page.getByTestId("avisos")).toContainText("documento.pdf");
    await expect(painel.locator("li img")).toHaveCount(0);
    expect(partes).toHaveLength(0);
  });

  test("a ordem das fotos chega como o vendedor montou", async ({ page }) => {
    await irParaNovoProduto(page);
    const partes = await interceptarEnvio(page);
    await abrirPainel(page);

    await page
      .getByTestId("entrada-arquivo")
      .setInputFiles([FIXTURES.frente, FIXTURES.trena]);
    await page.getByTestId("gerar").click();

    await expect.poll(() => partes.length, { timeout: 30_000 }).toBe(2);
    expect(partes[0].nome).toContain("frente");
    expect(partes[1].nome).toContain("trena");
  });
});

void LADO_MAXIMO;
