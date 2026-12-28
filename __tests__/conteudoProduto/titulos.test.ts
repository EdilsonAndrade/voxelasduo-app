import { describe, expect, it } from "vitest";

import {
  avisoDeExcesso,
  contarCaracteres,
  contarTitulo,
  recortarParaLimite,
} from "@/lib/conteudoProduto/titulos";

describe("contarCaracteres", () => {
  it("conta caracteres, não bytes", () => {
    // "ç" ocupa 2 bytes em UTF-8. Contar bytes recusaria um título que cabe.
    const texto = "ç".repeat(60);

    expect(contarCaracteres(texto)).toBe(60);
    expect(new TextEncoder().encode(texto).length).toBe(120);
  });

  it("conta um emoji fora do plano básico como um caractere só", () => {
    // "🪑".length === 2 em JavaScript, mas é um caractere para quem escreve.
    expect(contarCaracteres("🪑")).toBe(1);
    expect("🪑".length).toBe(2);
  });
});

describe("contarTitulo", () => {
  it("mostra o rótulo que vai ao lado do campo", () => {
    expect(contarTitulo("Suporte de headset", "curto").rotulo).toBe("18/60");
    expect(contarTitulo("Suporte de headset", "longo").rotulo).toBe("18/120");
  });

  it("não acusa excesso exatamente no limite", () => {
    expect(contarTitulo("a".repeat(60), "curto").estourou).toBe(false);
    expect(contarTitulo("a".repeat(120), "longo").estourou).toBe(false);
  });

  it("acusa excesso um caractere acima do limite", () => {
    expect(contarTitulo("a".repeat(61), "curto").estourou).toBe(true);
    expect(contarTitulo("a".repeat(121), "longo").estourou).toBe(true);
  });

  it("aceita 60 caracteres acentuados no título curto", () => {
    const acentuado = "ã".repeat(60);

    expect(contarTitulo(acentuado, "curto")).toMatchObject({
      caracteres: 60,
      estourou: false,
      restante: 0,
    });
  });

  it("informa quanto falta e quanto passou", () => {
    expect(contarTitulo("abc", "curto").restante).toBe(57);
    expect(contarTitulo("a".repeat(65), "curto").restante).toBe(-5);
  });

  it("aplica o limite do marketplace certo a cada tipo", () => {
    const texto = "a".repeat(100);

    expect(contarTitulo(texto, "curto").estourou).toBe(true);
    expect(contarTitulo(texto, "longo").estourou).toBe(false);
  });
});

describe("recortarParaLimite", () => {
  it("devolve o texto inteiro quando cabe", () => {
    expect(recortarParaLimite("Suporte de headset", "curto")).toBe("Suporte de headset");
  });

  it("nunca devolve texto acima do limite do tipo (FR-018)", () => {
    expect(contarCaracteres(recortarParaLimite("a".repeat(200), "curto"))).toBe(60);
    expect(contarCaracteres(recortarParaLimite("a".repeat(200), "longo"))).toBe(120);
  });

  it("corta por caractere, sem partir um emoji ao meio", () => {
    const recortado = recortarParaLimite("🪑".repeat(80), "curto");

    expect(contarCaracteres(recortado)).toBe(60);
    expect(recortado).not.toContain("\ufffd");
  });
});

describe("avisoDeExcesso", () => {
  it("fica calado quando o título cabe", () => {
    expect(avisoDeExcesso("Suporte de headset", "curto")).toBeUndefined();
  });

  it("nomeia o marketplace e os números quando estoura", () => {
    const aviso = avisoDeExcesso("a".repeat(61), "curto");

    expect(aviso).toContain("Mercado Livre");
    expect(aviso).toContain("61");
    expect(aviso).toContain("60");
  });

  it("nomeia a Shopee no título longo", () => {
    expect(avisoDeExcesso("a".repeat(121), "longo")).toContain("Shopee");
  });

  it("dá avisos diferentes para os dois títulos", () => {
    expect(avisoDeExcesso("a".repeat(121), "curto")).not.toBe(
      avisoDeExcesso("a".repeat(121), "longo")
    );
  });
});
