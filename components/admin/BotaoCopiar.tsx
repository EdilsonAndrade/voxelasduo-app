"use client";

import { useState } from "react";
import styles from "./admin.module.css";

/**
 * Copia um texto para a área de transferência com plano B.
 *
 * `navigator.clipboard` só existe em contexto seguro (HTTPS ou localhost).
 * Abrindo o admin por IP da rede local em HTTP ele vem `undefined` e o copiar
 * falha calado — era o que acontecia. O plano B usa um textarea escondido com
 * `document.execCommand("copy")`, que funciona em HTTP.
 */
export async function copiarTexto(texto: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(texto);
      return true;
    } catch {
      // Permissão negada: ainda vale tentar o plano B.
    }
  }

  try {
    const area = document.createElement("textarea");
    area.value = texto;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, texto.length);
    const copiou = document.execCommand("copy");
    document.body.removeChild(area);
    return copiou;
  } catch {
    return false;
  }
}

/** Centavos no formato que os campos de preço dos canais aceitam: "27,94". */
export function textoParaColar(centavos: number): string {
  return (centavos / 100).toFixed(2).replace(".", ",");
}

/**
 * Botão de copiar o valor de um campo para colar no painel do canal. Copia só
 * o número em formato brasileiro, sem "R$". Falhou, o botão mostra e explica —
 * não fica mudo.
 */
export default function BotaoCopiar({ centavos, oQue }: { centavos: number; oQue: string }) {
  const [estado, setEstado] = useState<"parado" | "copiado" | "falhou">("parado");
  const texto = textoParaColar(centavos);

  async function copiar() {
    const copiou = await copiarTexto(texto);
    setEstado(copiou ? "copiado" : "falhou");
    window.setTimeout(() => setEstado("parado"), copiou ? 1500 : 4000);
  }

  const titulo =
    estado === "falhou"
      ? `O navegador bloqueou a cópia (acontece fora de HTTPS). Selecione ${texto} na tela e copie à mão.`
      : `Copiar ${texto} (${oQue})`;

  return (
    <button
      type="button"
      className={estado === "copiado" ? styles.copiarFeito : estado === "falhou" ? styles.copiarErro : styles.copiar}
      onClick={copiar}
      title={titulo}
      aria-label={estado === "falhou" ? titulo : `Copiar ${texto}, ${oQue}`}
    >
      {estado === "copiado" ? "✓" : estado === "falhou" ? "!" : "⧉"}
    </button>
  );
}
