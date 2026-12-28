import { expect, test } from "@playwright/test";

import {
  abrirPainel,
  entrarComoAdmin,
  FIXTURES,
  gerarComSucesso,
  irParaNovoProduto,
  produtoSemTituloLongo,
} from "./apoio";

/**
 * História 4 — o vendedor leva o rascunho para o formulário, e o título longo
 * agora tem campo próprio (EDI-158, FR-029..FR-036).
 */

test.describe("aplicar ao produto", () => {
  test("preenche os quatro grupos de campo com o que está na tela", async ({ page }) => {
    await irParaNovoProduto(page);
    await abrirPainel(page);
    await gerarComSucesso(page);

    // Edita no painel antes de aplicar: é o valor editado que tem de chegar (AR-2).
    await page.getByTestId("titulo-curto").fill("Título que eu reescrevi");
    const longoEsperado = await page.getByTestId("titulo-longo").inputValue();
    const descricaoEsperada = await page.getByTestId("descricao").inputValue();

    await page.getByTestId("aplicar").click();

    await expect(page.locator("#nome")).toHaveValue("Título que eu reescrevi");
    await expect(page.locator("#tituloShopee")).toHaveValue(longoEsperado);
    await expect(page.locator("#descricao")).toHaveValue(descricaoEsperada);
    await expect(page.locator("#embalagemComprimento")).toHaveValue("20");
    await expect(page.locator("#embalagemLargura")).toHaveValue("15");
    await expect(page.locator("#embalagemAltura")).toHaveValue("10");
  });

  test("não salva nada ao aplicar (FR-030)", async ({ page }) => {
    await irParaNovoProduto(page);

    const gravacoes: string[] = [];
    page.on("request", (pedido) => {
      const metodo = pedido.method();
      if (["POST", "PATCH", "PUT"].includes(metodo) && pedido.url().includes("/api/produtos")) {
        gravacoes.push(`${metodo} ${pedido.url()}`);
      }
    });

    await abrirPainel(page);
    await gerarComSucesso(page);
    await page.getByTestId("aplicar").click();
    await expect(page.locator("#nome")).not.toHaveValue("");

    expect(gravacoes).toEqual([]);
  });

  test("medidas desconhecidas não apagam o que o vendedor digitou (AR-1)", async ({ page }) => {
    await irParaNovoProduto(page);

    await page.locator("#embalagemComprimento").fill("30");
    await page.locator("#embalagemLargura").fill("20");
    await page.locator("#embalagemAltura").fill("12");

    await abrirPainel(page);
    await page.getByTestId("seletor-cenario").locator("select").selectOption("dimensoes_desconhecidas");
    await gerarComSucesso(page);
    await page.getByTestId("aplicar").click();

    await expect(page.locator("#embalagemComprimento")).toHaveValue("30");
    await expect(page.locator("#embalagemLargura")).toHaveValue("20");
    await expect(page.locator("#embalagemAltura")).toHaveValue("12");
    // Mas o título e a descrição chegaram assim mesmo.
    await expect(page.locator("#nome")).not.toHaveValue("");
  });

  test("o contador do campo Shopee conta até 120", async ({ page }) => {
    await irParaNovoProduto(page);

    await page.locator("#tituloShopee").fill("a".repeat(120));
    await expect(page.getByText("120/120 — limite da Shopee")).toBeVisible();
  });
});

test.describe("o título longo sobrevive ao salvamento (FR-033, LT-5, SC-010)", () => {
  test("salva, reabre e o título continua lá", async ({ page }) => {
    const nome = `Teste EDI-158 ${Date.now()}`;
    const tituloLongo = "Título longo da Shopee para o teste de ida e volta do EDI-158";

    await irParaNovoProduto(page);
    await page.locator("#nome").fill(nome);
    await page.locator("#tituloShopee").fill(tituloLongo);
    await page.locator("#descricao").fill("Descrição do produto de teste.");
    await page.locator("#preco").fill("49,90");
    await page.locator("#estoque").fill("3");

    await page.getByRole("button", { name: /salvar|cadastrar/i }).first().click();

    // Salvar leva direto para a edição do produto criado. Recarregar é a ida e
    // volta de verdade: o valor vem do banco, não do estado da tela.
    await page.waitForURL(/\/admin\/produtos\/[0-9a-f]{24}\/editar/, { timeout: 30_000 });
    await page.reload();

    await expect(page.locator("#tituloShopee")).toHaveValue(tituloLongo, { timeout: 30_000 });
  });

  test("limpar o campo e salvar deixa o produto sem o título, e abre vazio (LT-3)", async ({
    page,
  }) => {
    const nome = `Teste EDI-158 limpar ${Date.now()}`;

    await irParaNovoProduto(page);
    await page.locator("#nome").fill(nome);
    await page.locator("#tituloShopee").fill("Vai ser apagado");
    await page.locator("#descricao").fill("Descrição.");
    await page.locator("#preco").fill("19,90");
    await page.locator("#estoque").fill("1");
    await page.getByRole("button", { name: /salvar|cadastrar/i }).first().click();
    await page.waitForURL(/\/admin\/produtos\/[0-9a-f]{24}\/editar/, { timeout: 30_000 });
    await page.reload();
    await expect(page.locator("#tituloShopee")).toHaveValue("Vai ser apagado", { timeout: 30_000 });

    await page.locator("#tituloShopee").fill("");
    await page.getByRole("button", { name: /salvar/i }).first().click();

    // Esperar a gravação terminar antes de recarregar: o aviso de sucesso é o
    // sinal que a tela dá.
    await expect(page.getByText("Produto salvo.")).toBeVisible({ timeout: 30_000 });
    await page.reload();

    await expect(page.locator("#tituloShopee")).toHaveValue("");
  });
});

test.describe("produto salvo antes do campo existir (FR-034, SC-009)", () => {
  test("abre, edita e salva sem precisar preencher o título", async ({ page }) => {
    await entrarComoAdmin(page);

    // O produto que `e2e/global-setup.ts` grava sem a chave `tituloShopee`, do
    // jeito que os produtos anteriores a esta feature estão no banco.
    await page.goto(`/admin/produtos/${produtoSemTituloLongo()}/editar`);

    const campo = page.locator("#tituloShopee");
    await expect(campo).toBeVisible({ timeout: 30_000 });

    // Vazio, e o formulário salva mesmo assim.
    await expect(campo).toHaveValue("");
    await page.getByRole("button", { name: /salvar/i }).first().click();

    // Afirmar o sucesso, e não a ausência de "erro": o produto antigo salva sem
    // o campo novo, sem migração nenhuma.
    await expect(page.getByText("Produto salvo.")).toBeVisible({ timeout: 30_000 });
  });
});
