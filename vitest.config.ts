import { defineConfig } from "vitest/config";
import path from "node:path";

const alias = { "@": path.resolve(__dirname, ".") };

/**
 * Dois projetos em vez de um ambiente só (EDI-158): os testes que já existiam
 * rodam em `node`, como sempre, e só os testes novos do painel de conteúdo
 * (`__tests__/`) rodam em `jsdom`, porque precisam de File/Blob/Image do
 * navegador. Trocar a suíte inteira para `jsdom` deixaria os testes de rota e
 * de repositório mais lentos sem motivo.
 */
export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: "node",
          environment: "node",
          include: ["{app,lib,components,scripts}/**/*.test.{ts,tsx}"],
        },
      },
      {
        resolve: { alias },
        test: {
          name: "jsdom",
          environment: "jsdom",
          include: ["__tests__/**/*.test.{ts,tsx}"],
        },
      },
    ],
  },
});
