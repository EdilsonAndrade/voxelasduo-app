import { expect, test, type Page } from "@playwright/test";

import { abrirPainel, escolherCenario, FIXTURES, irParaNovoProduto, stubDoUpload } from "./apoio";

/**
 * História 3 — o vendedor escolhe as imagens geradas e leva tudo num clique
 * (EDI-160, FR-035..FR-039).
 *
 * O dublê entrega as cenas fora de ordem de propósito, como o serviço entrega, então
 * estes testes também provam que o painel ordena por `position`.
 */

/** Gera com as imagens ligadas e espera a galeria aparecer. */
async function gerarComImagens(page: Page, quantidade?: number) {
  if (quantidade !== undefined) {
    await page.getByTestId("quantidade-imagens").fill(String(quantidade));
  }
  await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);
  await page.getByTestId("gerar").click();
  await expect(page.getByTestId("galeria")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("aplicar")).toBeEnabled({ timeout: 30_000 });
}

test.describe("escolher e aplicar as imagens", () => {
  test("toda imagem chega marcada e vai para as fotos do produto num clique", async ({ page }) => {
    await irParaNovoProduto(page);
    const enviados = await stubDoUpload(page);
    await abrirPainel(page);
    await gerarComImagens(page);

    const caixas = page.getByTestId("galeria").locator('input[type="checkbox"]');
    const quantas = await caixas.count();
    expect(quantas).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < quantas; i += 1) {
      await expect(caixas.nth(i)).toBeChecked();
    }

    await page.getByTestId("aplicar").click();

    // Uma foto no produto por imagem marcada, o texto junto, e nenhum erro na tela.
    await expect(page.getByTestId("foto-produto")).toHaveCount(quantas, { timeout: 20_000 });
    expect(enviados()).toHaveLength(quantas);
    await expect(page.getByTestId("erro")).toHaveCount(0);
    await expect(page.locator("#nome")).not.toHaveValue("");
    await expect(page.locator("#descricao")).not.toHaveValue("");
  });

  test("as imagens aparecem em ordem, mesmo chegando fora dela", async ({ page }) => {
    await irParaNovoProduto(page);
    await stubDoUpload(page);
    await abrirPainel(page);
    await gerarComImagens(page);

    const rotulos = await page.getByTestId("galeria").locator("li small").allInnerTexts();

    expect(rotulos.slice(0, 3)).toEqual(["Imagem 1", "Imagem 2", "Imagem 3"]);
    // A de medidas tem a última posição, então fecha a lista.
    expect(rotulos.at(-1)).toBe("Medidas");
  });

  test("a última marcada não desmarca (FR-036)", async ({ page }) => {
    await irParaNovoProduto(page);
    await stubDoUpload(page);
    await abrirPainel(page);
    await gerarComImagens(page);

    const caixas = page.getByTestId("galeria").locator('input[type="checkbox"]');
    const quantas = await caixas.count();

    // Desmarca todas menos a primeira.
    for (let i = 1; i < quantas; i += 1) await caixas.nth(i).uncheck();

    await expect(caixas.first()).toBeChecked();
    await expect(caixas.first()).toBeDisabled();
    await expect(page.getByTestId("aviso-ultima-imagem")).toBeVisible();
    // E "Aplicar" segue habilitado: nunca se chega a um estado sem saída.
    await expect(page.getByTestId("aplicar")).toBeEnabled();
  });

  test("sobe só as que ficaram marcadas", async ({ page }) => {
    await irParaNovoProduto(page);
    const enviados = await stubDoUpload(page);
    await abrirPainel(page);
    await gerarComImagens(page);

    await page.getByTestId("imagem-1").uncheck();
    await page.getByTestId("aplicar").click();

    await expect.poll(() => enviados(), { timeout: 20_000 }).not.toContain("ia-cena-2.jpg");
    expect(enviados()).toContain("ia-cena-1.jpg");
  });

  test("as fotos que já estavam continuam lá, e na frente (FR-038)", async ({ page }) => {
    await irParaNovoProduto(page);
    const enviados = await stubDoUpload(page);

    // Uma foto subida à mão antes de abrir o painel: ela é a capa do anúncio.
    await page.locator("#fotos").setInputFiles([FIXTURES.frente]);
    await expect(page.getByTestId("foto-produto")).toHaveCount(1, { timeout: 20_000 });
    const capa = enviados()[0];

    await abrirPainel(page);
    await gerarComImagens(page);
    await page.getByTestId("aplicar").click();

    await expect(page.getByTestId("foto-produto").first()).toBeVisible();
    await expect.poll(() => enviados().length, { timeout: 20_000 }).toBeGreaterThan(1);
    // A primeira continua sendo a que o vendedor subiu.
    expect(enviados()[0]).toBe(capa);
  });

  test("aplicar não salva o produto (FR-030)", async ({ page }) => {
    await irParaNovoProduto(page);
    await stubDoUpload(page);

    const gravacoes: string[] = [];
    page.on("request", (pedido) => {
      const url = pedido.url();
      // O upload da foto é armazenamento, não é salvar o produto: o formulário sempre
      // tratou foto assim, desde antes desta funcionalidade.
      if (
        ["POST", "PATCH", "PUT"].includes(pedido.method()) &&
        url.includes("/api/produtos") &&
        !url.includes("/upload")
      ) {
        gravacoes.push(`${pedido.method()} ${url}`);
      }
    });

    await abrirPainel(page);
    await gerarComImagens(page);
    await page.getByTestId("aplicar").click();
    await expect(page.locator("#nome")).not.toHaveValue("");

    expect(gravacoes).toEqual([]);
  });
});

test.describe("enquanto as imagens ainda vêm", () => {
  test("mostra um lugar reservado por imagem que falta, e some quando acaba", async ({ page }) => {
    await irParaNovoProduto(page);
    await stubDoUpload(page);
    await abrirPainel(page);

    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);
    await page.getByTestId("gerar").click();

    // A galeria abre antes da primeira imagem, com os três lugares reservados.
    await expect(page.getByTestId("galeria")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("imagem-carregando").first()).toBeVisible();

    // E some quando todas chegaram.
    await expect(page.getByTestId("aplicar")).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByTestId("imagem-carregando")).toHaveCount(0);
  });

  test("não deixa lugar reservado pendurado quando faltou uma imagem", async ({ page }) => {
    await irParaNovoProduto(page);
    await stubDoUpload(page);
    await abrirPainel(page);
    await escolherCenario(page, "imagens_parciais");

    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);
    await page.getByTestId("gerar").click();
    await expect(page.getByTestId("aplicar")).toBeEnabled({ timeout: 30_000 });

    // O resumo fechou a parte de imagens: a que faltou não vem mais.
    await expect(page.getByTestId("imagem-carregando")).toHaveCount(0);
    await expect(page.getByTestId("imagens-faltando")).toBeVisible();
  });
});

test.describe("a contagem de imagens (US4)", () => {
  test("começa em 3 e avisa acima de seis, que é o teto do Mercado Livre", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);

    await expect(page.getByTestId("quantidade-imagens")).toHaveValue("3");
    await expect(page.getByTestId("aviso-mercado-livre")).toHaveCount(0);

    await page.getByTestId("quantidade-imagens").fill("7");
    await expect(page.getByTestId("aviso-mercado-livre")).toBeVisible();
  });

  test("prende o pedido no intervalo que o serviço aceita", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);

    const contagem = page.getByTestId("quantidade-imagens");
    await contagem.fill("12");
    await expect(contagem).toHaveValue("9");
    await contagem.fill("1");
    await expect(contagem).toHaveValue("3");
  });

  test("entrega a quantidade pedida", async ({ page }) => {
    await irParaNovoProduto(page);
    await stubDoUpload(page);
    await abrirPainel(page);
    await gerarComImagens(page, 5);

    const cenas = page.getByTestId("galeria").locator("li small", { hasText: /^Imagem / });
    await expect(cenas).toHaveCount(5);
  });
});

test.describe("quando as imagens falham (US6)", () => {
  test("mostra o motivo e deixa o texto ser aplicado assim mesmo", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);
    await escolherCenario(page, "imagens_falham");
    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);
    await page.getByTestId("gerar").click();

    await expect(page.getByTestId("erro")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("texto-ainda-vale")).toBeVisible();
    await expect(page.getByTestId("aplicar")).toBeEnabled();

    await page.getByTestId("aplicar").click();
    await expect(page.locator("#nome")).not.toHaveValue("");
  });

  test("dá para gerar de novo sem recarregar a página", async ({ page }) => {
    await irParaNovoProduto(page);
    await stubDoUpload(page);
    await abrirPainel(page);
    await escolherCenario(page, "imagens_falham");
    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);
    await page.getByTestId("gerar").click();
    await expect(page.getByTestId("erro")).toBeVisible({ timeout: 30_000 });

    await escolherCenario(page, "sucesso");
    await page.getByTestId("gerar").click();

    await expect(page.getByTestId("galeria")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("erro")).toHaveCount(0);
  });

  test("avisa quando chegaram menos imagens do que o pedido", async ({ page }) => {
    await irParaNovoProduto(page);
    await stubDoUpload(page);
    await abrirPainel(page);
    await escolherCenario(page, "imagens_parciais");
    await gerarComImagens(page);

    await expect(page.getByTestId("imagens-faltando")).toBeVisible();
    await expect(page.getByTestId("aplicar")).toBeEnabled();
  });
});

test.describe("no celular de 390 px (FR-037)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("dá para ver, desmarcar e aplicar sem sair da tela", async ({ page }) => {
    await irParaNovoProduto(page);
    const enviados = await stubDoUpload(page);
    await abrirPainel(page);
    await gerarComImagens(page);

    const primeira = page.getByTestId("imagem-0");
    await expect(primeira).toBeVisible();

    // A miniatura tem de caber na largura do painel, sem rolagem lateral.
    const caixa = await page.getByTestId("galeria").boundingBox();
    expect(caixa?.width ?? 0).toBeLessThanOrEqual(390);

    await page.getByTestId("imagem-0").uncheck();
    await expect(primeira).not.toBeChecked();

    await page.getByTestId("aplicar").click();
    await expect.poll(() => enviados().length, { timeout: 20_000 }).toBeGreaterThan(0);
    expect(enviados()).not.toContain("ia-cena-1.jpg");
  });
});
