import { describe, expect, it } from "vitest";
import { URL_WIDGET_CHAT, widgetChatLigado } from "./widgetChat";

describe("widgetChatLigado", () => {
  it("liga no deploy de produção", () => {
    expect(widgetChatLigado("production")).toBe(true);
  });

  it("não liga em preview — o domínio do deploy não está na lista da Interasis", () => {
    expect(widgetChatLigado("preview")).toBe(false);
  });

  it("não liga em desenvolvimento", () => {
    expect(widgetChatLigado("development")).toBe(false);
  });

  it("não liga fora da Vercel, onde a variável não existe", () => {
    expect(widgetChatLigado(undefined)).toBe(false);
  });

  it("não liga com valor inesperado — só 'production' exato vale", () => {
    expect(widgetChatLigado("Production")).toBe(false);
    expect(widgetChatLigado("")).toBe(false);
  });
});

describe("URL_WIDGET_CHAT", () => {
  it("aponta para o widget do tenant VoxelasDuo", () => {
    expect(URL_WIDGET_CHAT).toBe("https://interasisai.com.br/widget/VoxelasDuo");
  });
});
