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
  desativado?: string;
}

/** `true` quando o modo dublê está ligado. Só `"1"` liga, para não ligar por engano. */
export function modoDubleLigado(config: ConfiguracaoConteudo = lerConfiguracao()): boolean {
  return config.mock?.trim() === "1";
}

/** Valores que escondem o painel. Vazio ou ausente mostra. */
const VALORES_DESLIGA = new Set(["true", "1", "yes", "sim"]);

/**
 * `true` quando o painel inteiro — botão e tudo — deve ficar fora da tela.
 *
 * Existe para que o código possa ir para produção antes do serviço de IA: o
 * painel ainda fala com um dublê, e um botão que promete gerar conteúdo e
 * devolve texto inventado não pode aparecer para quem vende de verdade.
 *
 * Ao contrário do modo dublê, aqui vale mais de um valor (`true`, `1`, `yes`,
 * `sim`), e de propósito: errar para o lado de esconder é recuperável — basta
 * limpar a variável —, enquanto errar para o lado de mostrar expõe em produção
 * justamente o que a variável existe para esconder.
 */
export function painelDesativado(config: ConfiguracaoConteudo = lerConfiguracao()): boolean {
  const valor = config.desativado?.trim().toLowerCase();

  return valor !== undefined && VALORES_DESLIGA.has(valor);
}

export function lerConfiguracao(): ConfiguracaoConteudo {
  // Referência literal a `process.env.X` de propósito: o Next troca isso em
  // tempo de build, e só funciona com o nome escrito por extenso.
  return {
    url: process.env.NEXT_PUBLIC_CATALOG_AI_URL,
    mock: process.env.NEXT_PUBLIC_CATALOG_AI_MOCK,
    desativado: process.env.NEXT_PUBLIC_AI_PANEL_DISABLED,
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
