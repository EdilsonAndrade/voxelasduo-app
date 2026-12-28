import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright entra no projeto com o painel de conteúdo com IA (EDI-158): o painel
 * é a parte da história que só dá para provar num navegador de verdade
 * (princípio II da constituição; specs/002-product-content-contract/plan.md).
 *
 * ## Por que dois servidores, em duas execuções
 *
 * `NEXT_PUBLIC_CATALOG_AI_MOCK` é trocada em tempo de build pelo Next, então não
 * dá para ligar e desligar o dublê por teste. Quase todos os casos querem o
 * dublê ligado (é o que AC6 pede: painel inteiro sem serviço no ar), mas os de
 * preparação de foto precisam inspecionar a requisição que vai para a rede — e o
 * dublê não usa rede.
 *
 * A alternativa seria o código de produção olhar uma variável de teste em
 * `window`, o que colocaria caminho de teste dentro do app. Dois servidores em
 * portas diferentes é mais barato que isso.
 *
 * Só que o Next 16 não deixa dois `next dev` conviverem no mesmo diretório, por
 * isso os dois servidores não sobem juntos: `npm run e2e` roda
 * `celular` + `desktop` numa execução e `preparacao` noutra, cada uma com o seu
 * servidor e o seu banco em memória.
 *
 * `celular` roda a 375 px, a largura que a especificação cita, porque é do
 * celular que o vendedor trabalha na maior parte do tempo.
 *
 * ## Por que os servidores estão dentro dos projetos
 *
 * `globalSetup` sobe o MongoDB em memória e põe a `MONGODB_URI` dele em
 * `process.env` (ver `e2e/global-setup.ts`). Um `webServer` no topo da
 * configuração sobe **antes** do `globalSetup` e herdaria a URI do Atlas; um
 * `webServer` por projeto sobe depois. É isso que mantém a promessa de que o
 * banco da loja não é tocado.
 */

// Portas altas, só dos testes: um `next dev` do dia a dia na 3000 não é
// confundido com o dos testes — aquele aponta para o Atlas.
const PORTA_DUBLE = 3100;
const PORTA_SEM_DUBLE = 3101;

/**
 * Servidor de desenvolvimento com o dublê ligado ou desligado.
 *
 * `reuseExistingServer` fica ligado porque `celular` e `desktop` compartilham a
 * mesma porta: o Playwright cria um plugin de servidor por projeto, e o segundo
 * tem de aproveitar o que o primeiro subiu. É também a única saída possível —
 * o Next 16 recusa um segundo `next dev` no mesmo diretório ("Another next dev
 * server is already running").
 */
function servidor(porta: number, duble: boolean) {
  return {
    command: `npm run dev -- --port ${porta}`,
    url: `http://localhost:${porta}`,
    reuseExistingServer: true,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_CATALOG_AI_MOCK: duble ? "1" : "",
      NEXT_PUBLIC_CATALOG_AI_URL: "http://localhost:8000",
    },
  };
}

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { trace: "on-first-retry" },
  globalSetup: "./e2e/global-setup.ts",
  projects: [
    {
      name: "celular",
      testIgnore: /preparacao-fotos/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 375, height: 812 },
        hasTouch: true,
        baseURL: `http://localhost:${PORTA_DUBLE}`,
      },
      webServer: servidor(PORTA_DUBLE, true),
    },
    {
      name: "desktop",
      testIgnore: /preparacao-fotos/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        baseURL: `http://localhost:${PORTA_DUBLE}`,
      },
      webServer: servidor(PORTA_DUBLE, true),
    },
    {
      // Só a preparação de fotos: precisa do painel falando com a rede. O dublê
      // não usa rede, então aqui ele fica desligado de propósito.
      name: "preparacao",
      testMatch: /preparacao-fotos/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
        baseURL: `http://localhost:${PORTA_SEM_DUBLE}`,
      },
      webServer: servidor(PORTA_SEM_DUBLE, false),
    },
  ],
});
