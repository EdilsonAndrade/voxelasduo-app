import { expect, test } from "@playwright/test";

import { abrirPainel, escolherCenario, FIXTURES, irParaNovoProduto } from "./apoio";

/**
 * História 5 — toda falha se lê com clareza.
 *
 * Cada cenário do dublê é uma falha do contrato; o que estes casos checam é que
 * cada uma chega à tela com a sua própria mensagem, e que o painel sai da falha
 * sem o vendedor ter de fechar e abrir de novo.
 */

async function rodarCenario(
  page: import("@playwright/test").Page,
  cenario: string,
  fotos: string[] = [FIXTURES.frente]
) {
  await escolherCenario(page, cenario);
  await page.getByTestId("entrada-arquivo").setInputFiles(fotos);
  await page.getByTestId("gerar").click();
}

test.describe("falhas antes do fluxo abrir (caminho A)", () => {
  test("as três falhas nomeadas dão três mensagens diferentes", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);

    const mensagens: string[] = [];

    for (const cenario of ["too_many_photos", "photo_too_large", "provider_failed_pre"]) {
      await rodarCenario(page, cenario);
      const erro = page.getByTestId("erro");
      await expect(erro).toBeVisible({ timeout: 20_000 });
      mensagens.push((await erro.textContent())!.trim());

      // Mexer na entrada libera o próximo envio (FR-023).
      await page.getByTestId("nota").fill(`tentativa ${cenario}`);
    }

    expect(new Set(mensagens).size).toBe(3);
    expect(mensagens[0]).toContain("5 fotos");
    expect(mensagens[1]).toContain("5 MB");
    expect(mensagens[2]).toContain("IA");
  });

  test("a falha de foto aponta qual foto é", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);

    await rodarCenario(page, "photo_too_large");

    await expect(page.getByTestId("erro")).toContainText("foto 3", { timeout: 20_000 });
  });
});

test.describe("falha depois de resultado já ter chegado (caminho B)", () => {
  test("mostra a falha e nunca libera o aplicar (Story 5, cenário 4)", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);

    await rodarCenario(page, "provider_failed_mid");

    // Primeiro os títulos chegam...
    await expect(page.getByTestId("titulo-curto")).toBeVisible({ timeout: 20_000 });
    // ...e depois a falha toma o lugar do resultado em andamento.
    await expect(page.getByTestId("erro")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("erro")).toContainText("IA");
    await expect(page.getByTestId("aplicar")).toBeDisabled();
  });

  test("fluxo cortado sem `done` vira falha, não resultado pronto (FR-024)", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);

    await rodarCenario(page, "truncado");

    await expect(page.getByTestId("erro")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("erro")).toContainText("interrompida");
    await expect(page.getByTestId("aplicar")).toBeDisabled();
  });
});

test.describe("sair da falha", () => {
  test("trocar a foto libera enviar de novo, sem fechar o painel (Story 5, cenário 5)", async ({
    page,
  }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);

    await rodarCenario(page, "provider_failed_pre");
    await expect(page.getByTestId("erro")).toBeVisible({ timeout: 20_000 });

    // Troca o cenário para o sucesso e mexe nas fotos, sem fechar nada.
    await escolherCenario(page, "sucesso");
    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.trena]);

    await expect(page.getByTestId("erro")).toBeHidden();
    await expect(page.getByTestId("gerar")).toBeEnabled();

    await page.getByTestId("gerar").click();
    await expect(page.getByTestId("aplicar")).toBeEnabled({ timeout: 20_000 });
  });

  test("fechar no meio abandona a execução e não aplica nada (SR-3)", async ({ page }) => {
    await irParaNovoProduto(page);
    const painel = await abrirPainel(page);

    await page.getByTestId("entrada-arquivo").setInputFiles([FIXTURES.frente]);
    await page.getByTestId("gerar").click();
    await expect(page.getByTestId("carregando")).toBeVisible();

    // Escopo no painel: o cabeçalho do site também tem um "Fechar".
    await painel.getByRole("button", { name: "Fechar", exact: true }).click();

    // O formulário continua intocado.
    await expect(page.locator("#nome")).toHaveValue("");
    await expect(page.locator("#tituloShopee")).toHaveValue("");

    // E ao reabrir não há resultado pela metade esperando.
    await abrirPainel(page);
    await expect(page.getByTestId("resultado")).toHaveCount(0);
  });
});
