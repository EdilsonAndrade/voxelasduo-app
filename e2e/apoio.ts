import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Apoio comum dos testes de ponta a ponta do painel de conteúdo (EDI-158).
 *
 * As credenciais vêm do ambiente, nunca do repositório: `e2e/global-setup.ts`
 * sobe um MongoDB em memória, semeia nele uma administradora com e-mail e senha
 * gerados na hora, e exporta os dois em `E2E_ADMIN_EMAIL` e `E2E_ADMIN_SENHA`.
 * Rode sempre por `npx playwright test`, para que esse setup aconteça.
 */

const DIR_FIXTURES = path.resolve(__dirname, "fixtures");

export const FIXTURES = {
  /** Foto comum: já dentro dos dois limites, passa pela preparação intacta. */
  frente: path.join(DIR_FIXTURES, "frente.jpg"),
  /** "A segunda foto tem uma trena": serve ao cenário de medida estimada. */
  trena: path.join(DIR_FIXTURES, "trena.jpg"),
  /** Maior lado 1700 px e mais de 5 MB: exercita as duas reduções. */
  grande: path.join(DIR_FIXTURES, "grande.jpg"),
  /** PNG para o caminho de reencode. */
  grandePng: path.join(DIR_FIXTURES, "grande.png"),
  /** HEIC com conteúdo corrompido: a conversão tem de falhar só nela. */
  quebrada: path.join(DIR_FIXTURES, "quebrada.heic"),
  /** Não é imagem: recusada antes de qualquer envio. */
  documento: path.join(DIR_FIXTURES, "documento.pdf"),
} as const;

export function credenciais(): { email: string; senha: string } {
  const email = process.env.E2E_ADMIN_EMAIL;
  const senha = process.env.E2E_ADMIN_SENHA;

  if (!email || !senha) {
    throw new Error(
      "Defina E2E_ADMIN_EMAIL e E2E_ADMIN_SENHA com um administrador do banco de " +
        "desenvolvimento (npm run seed:admin) antes de rodar os testes de ponta a ponta."
    );
  }

  return { email, senha };
}

export async function entrarComoAdmin(page: Page): Promise<void> {
  const { email, senha } = credenciais();

  await page.goto("/admin/login");
  await page.locator("#email").fill(email);
  await page.locator("#senha").fill(senha);
  await page.getByRole("button", { name: /entrar/i }).click();
  await page.waitForURL(/\/admin(?!\/login)/, { timeout: 30_000 });
}

export async function irParaNovoProduto(page: Page): Promise<void> {
  await entrarComoAdmin(page);
  await page.goto("/admin/produtos/novo");
  await expect(page.locator("#nome")).toBeVisible({ timeout: 30_000 });
}

/** Abre o painel e devolve o seu diálogo, já visível. */
export async function abrirPainel(page: Page): Promise<Locator> {
  await page.getByTestId("abrir-painel-ia").click();

  const painel = page.getByRole("dialog", { name: /gerar conteúdo com ia/i });
  await expect(painel).toBeVisible();

  return painel;
}

/** Escolhe um cenário do dublê (só aparece com NEXT_PUBLIC_CATALOG_AI_MOCK=1). */
export async function escolherCenario(page: Page, cenario: string): Promise<void> {
  await page.getByTestId("seletor-cenario").locator("select").selectOption(cenario);
}

/** Roda uma geração completa e espera o resultado ficar pronto. */
export async function gerarComSucesso(page: Page, fotos: string[] = [FIXTURES.frente]) {
  await page.getByTestId("entrada-arquivo").setInputFiles(fotos);
  await page.getByTestId("gerar").click();
  await expect(page.getByTestId("aplicar")).toBeEnabled({ timeout: 20_000 });
}

/**
 * O produto que `global-setup.ts` grava sem a chave `tituloShopee` — o caso dos
 * produtos cadastrados antes desta feature (FR-034).
 */
export function produtoSemTituloLongo(): string {
  const id = process.env.E2E_PRODUTO_SEM_TITULO_LONGO;

  if (!id) {
    throw new Error(
      "E2E_PRODUTO_SEM_TITULO_LONGO não está no ambiente: rode pelo playwright.config.ts, " +
        "que sobe o banco em memória em e2e/global-setup.ts."
    );
  }

  return id;
}
