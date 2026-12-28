/**
 * Escolhe entre o serviço de verdade e o dublê local (EDI-158, FR-010).
 *
 * Este é o único lugar que lê as variáveis de ambiente. O painel recebe um
 * cliente pronto e não sabe qual dos dois é — por isso trocar de um para o
 * outro é só configuração, sem tocar no painel.
 */

import { criarClienteHttp } from "./cliente";
import { criarClienteFalso, type CenarioDuble } from "./clienteFalso";
import type { ClienteConteudoProduto } from "./tipos";

export interface ConfiguracaoConteudo {
  url?: string;
  mock?: string;
}

/** `true` quando o modo dublê está ligado. Só `"1"` liga, para não ligar por engano. */
export function modoDubleLigado(config: ConfiguracaoConteudo = lerConfiguracao()): boolean {
  return config.mock?.trim() === "1";
}

export function lerConfiguracao(): ConfiguracaoConteudo {
  // Referência literal a `process.env.X` de propósito: o Next troca isso em
  // tempo de build, e só funciona com o nome escrito por extenso.
  return {
    url: process.env.NEXT_PUBLIC_CATALOG_AI_URL,
    mock: process.env.NEXT_PUBLIC_CATALOG_AI_MOCK,
  };
}

export function criarClienteConteudoProduto(
  config: ConfiguracaoConteudo = lerConfiguracao(),
  cenario: CenarioDuble = "sucesso"
): ClienteConteudoProduto {
  if (modoDubleLigado(config)) {
    return criarClienteFalso(cenario);
  }

  const url = config.url?.trim();
  if (!url) {
    throw new Error(
      "NEXT_PUBLIC_CATALOG_AI_URL não está configurada. Defina o endereço do serviço de IA " +
        "ou ligue o modo dublê com NEXT_PUBLIC_CATALOG_AI_MOCK=1."
    );
  }

  return criarClienteHttp(url);
}
