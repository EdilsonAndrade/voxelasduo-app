import path from "node:path";
import { expect, test } from "@playwright/test";

import { abrirPainel, FIXTURES, irParaNovoProduto } from "./apoio";

/**
 * História 2 — o vendedor recebe o rascunho a partir das fotos e da nota.
 *
 * Roda contra o dublê (`NEXT_PUBLIC_CATALOG_AI_MOCK=1`, posto pelo
 * `playwright.config.ts`), então nenhum serviço precisa estar no ar (AC6).
 */

test.describe("painel de conteúdo com IA", () => {
  test("abre como folha de fundo no celular e mostra o resultado inteiro", async ({
    page,
    viewport,
  }) => {
    test.skip(viewport!.width > 500, "este caso é o do celular, a 375 px");

    await irParaNovoProduto(page);
    const painel = await abrirPainel(page);

    // Folha de fundo: encostada na parte de baixo da tela.
    const caixa = (await painel.boundingBox())!;
    expect(caixa.y + caixa.height).toBeGreaterThan(viewport!.height - 8);
    expect(caixa.width).toBeGreaterThan(viewport!.width - 8);

    await page
      .getByTestId("entrada-arquivo")
      .setInputFiles([FIXTURES.frente, FIXTURES.trena]);
    await expect(painel.locator("li img")).toHaveCount(2);

    await page.getByTestId("nota").fill("A segunda foto tem uma trena do lado.\nPreto fosco.");
    await page.getByTestId("gerar").click();

    // Estado de carregamento desde o envio até o primeiro resultado (FR-017).
    await expect(page.getByTestId("carregando")).toBeVisible();

    await expect(page.getByTestId("titulo-curto")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("contagem-curto")).toHaveText(/^\d+\/60$/);
    await expect(page.getByTestId("contagem-longo")).toHaveText(/^\d+\/120$/);

    await expect(page.getByTestId("dimensoes")).toContainText("20 × 15 × 10 cm");
    await expect(page.getByTestId("dimensoes")).toContainText("estimado pela foto");

    // As objeções são o último resultado antes do `done`: só dá para contá-las
    // depois que a execução termina, e é o botão "Aplicar" que marca isso.
    await expect(page.getByTestId("aplicar")).toBeEnabled({ timeout: 15_000 });
    await expect(page.getByTestId("carregando")).toBeHidden();

    const objecoes = page.getByTestId("objecoes").locator("dt");
    expect(await objecoes.count()).toBeGreaterThanOrEqual(3);
    expect(await objecoes.count()).toBeLessThanOrEqual(5);
  });

  test("a descrição cresce em pedaços, e não de uma vez (FR-019)", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);
    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);
    await page.getByTestId("gerar").click();

    const descricao = page.getByTestId("descricao");
    await expect(descricao).toBeVisible({ timeout: 15_000 });

    // Amostra o campo enquanto chega: tem de passar por pelo menos dois tamanhos
    // diferentes, senão o painel está esperando tudo e mostrando de uma vez.
    const tamanhos = new Set<number>();
    for (let i = 0; i < 20; i += 1) {
      tamanhos.add(((await descricao.inputValue()) ?? "").length);
      if (tamanhos.size > 2) break;
      await page.waitForTimeout(120);
    }

    expect(tamanhos.size).toBeGreaterThan(1);
  });

  test("os títulos nunca aparecem acima do limite do marketplace", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);
    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);
    await page.getByTestId("gerar").click();

    await expect(page.getByTestId("titulo-curto")).toBeVisible({ timeout: 15_000 });

    expect([...(await page.getByTestId("titulo-curto").inputValue())].length).toBeLessThanOrEqual(60);
    expect([...(await page.getByTestId("titulo-longo").inputValue())].length).toBeLessThanOrEqual(120);
  });

  test("recusa a sexta foto e mantém as cinco já escolhidas", async ({ page }) => {
    await irParaNovoProduto(page);
    const painel = await abrirPainel(page);

    await page
      .getByTestId("entrada-arquivo")
      .setInputFiles([
        FIXTURES.frente,
        FIXTURES.trena,
        FIXTURES.grandePng,
        FIXTURES.frente,
        FIXTURES.trena,
      ]);
    await expect(painel.locator("li img")).toHaveCount(5);

    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);

    await expect(page.getByTestId("avisos")).toContainText("5 fotos");
    await expect(painel.locator("li img")).toHaveCount(5);
  });

  test("não envia sem foto nenhuma (FR-015)", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);

    await page.getByTestId("nota").fill("Só a observação, sem foto.");

    await expect(page.getByTestId("gerar")).toBeDisabled();
  });

  test("o botão de enviar continua alcançável com o campo de observação em foco", async ({
    page,
    viewport,
  }) => {
    test.skip(viewport!.width > 500, "regra de celular (FR-016)");

    await irParaNovoProduto(page);
    await abrirPainel(page);
    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);

    await page.getByTestId("nota").click();
    await page.getByTestId("nota").fill("linha um\nlinha dois\nlinha três");

    // O rodapé é sticky: o botão fica dentro da janela mesmo com o campo em foco.
    await expect(page.getByTestId("gerar")).toBeInViewport();
  });

  test("medidas desconhecidas aparecem como desconhecidas, sem número (Story 2, cenário 8)", async ({
    page,
  }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);
    await page.getByTestId("seletor-cenario").locator("select").selectOption("dimensoes_desconhecidas");
    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);
    await page.getByTestId("gerar").click();

    await expect(page.getByTestId("dimensoes-desconhecidas")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("dimensoes")).not.toContainText("cm");
  });
});

test.describe("no desktop", () => {
  test.skip(({ viewport }) => viewport!.width < 900, "casos de desktop");

  test("abre encostado na lateral, não embaixo", async ({ page, viewport }) => {
    await irParaNovoProduto(page);
    const painel = await abrirPainel(page);

    const caixa = (await painel.boundingBox())!;
    expect(caixa.x + caixa.width).toBeGreaterThan(viewport!.width - 8);
    expect(caixa.width).toBeLessThan(viewport!.width / 2);
    expect(caixa.height).toBeGreaterThan(viewport!.height * 0.8);
  });

  test("arrastar e soltar adiciona a foto igual ao seletor de arquivo", async ({ page }) => {
    await irParaNovoProduto(page);
    const painel = await abrirPainel(page);

    const bytes = (await import("node:fs")).readFileSync(FIXTURES.frente).toString("base64");
    await page.evaluate(async (base64) => {
      const resposta = await fetch(`data:image/jpeg;base64,${base64}`);
      const arquivo = new File([await resposta.blob()], "arrastada.jpg", { type: "image/jpeg" });
      const dados = new DataTransfer();
      dados.items.add(arquivo);
      const area = document.querySelector('[data-testid="area-fotos"]')!;
      area.dispatchEvent(new DragEvent("drop", { dataTransfer: dados, bubbles: true }));
    }, bytes);

    await expect(painel.locator("li img")).toHaveCount(1);
  });
});

void path;
