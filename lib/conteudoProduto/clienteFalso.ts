/**
 * Dublê local do serviço de conteúdo (EDI-158).
 *
 * Existe para que o painel rode inteiro — streaming e falhas — sem nenhum
 * serviço no ar (AC6). Segue o contrato
 * `../voxelasduo-api/contracts/product-content.md` à risca: os mesmos cinco
 * eventos, na mesma ordem, a descrição em pedaços, e as falhas nos dois
 * caminhos de entrega.
 *
 * É um módulo que implementa a mesma interface do cliente de verdade, e não um
 * interceptador de rede: não precisa de dependência nova nem de service worker,
 * e roda igual no navegador e nos testes (research.md R-006).
 *
 * O preço dessa escolha é que o dublê não exercita o leitor de SSE de verdade.
 * Por isso o leitor tem testes próprios alimentados com o texto de exemplo do
 * próprio contrato (`sse.test.ts`).
 */

import { FalhaConteudoProduto } from "./cliente";
import type {
  ClienteConteudoProduto,
  ErroConteudoProduto,
  EventoConteudo,
  PedidoConteudo,
} from "./tipos";
import { MAXIMO_FOTOS } from "./tipos";

/** Os roteiros que o seletor de cenário do painel oferece com o modo dublê ligado. */
export type CenarioDuble =
  | "sucesso"
  | "dimensoes_desconhecidas"
  | "no_photo"
  | "too_many_photos"
  | "photo_too_large"
  | "provider_failed_pre"
  | "provider_failed_mid"
  | "truncado";

export const CENARIOS: readonly CenarioDuble[] = [
  "sucesso",
  "dimensoes_desconhecidas",
  "no_photo",
  "too_many_photos",
  "photo_too_large",
  "provider_failed_pre",
  "provider_failed_mid",
  "truncado",
];

/** Rótulos em português para o seletor de cenário. */
export const ROTULO_CENARIO: Record<CenarioDuble, string> = {
  sucesso: "Sucesso",
  dimensoes_desconhecidas: "Sucesso, sem medidas",
  no_photo: "Erro: nenhuma foto",
  too_many_photos: "Erro: fotos demais",
  photo_too_large: "Erro: foto grande demais",
  provider_failed_pre: "Erro: falha antes de começar",
  provider_failed_mid: "Erro: falha no meio",
  truncado: "Erro: fluxo cortado",
};

const TITULO_CURTO = "Suporte de Headset Preto Fosco Impresso em 3D";
const TITULO_LONGO =
  "Suporte de Headset em Impressão 3D Preto Fosco — Base Antiderrapante, " +
  "Encaixe Universal para Fones Gamer e de Estúdio";

const PEDACOS_DESCRICAO = [
  "Suporte de headset impresso em 3D com acabamento preto fosco. ",
  "A base larga mantém o fone estável na mesa ",
  "e o encaixe aberto serve para modelos gamer e de estúdio.",
];

const OBJECOES = [
  {
    objection: "Será que aguenta o peso de um headset pesado?",
    answer: "A base larga e o preenchimento interno sustentam fones de até 500 g sem tombar.",
  },
  {
    objection: "O plástico impresso não risca o fone?",
    answer: "A área de apoio é lisa e arredondada, sem cantos vivos em contato com o arco.",
  },
  {
    objection: "Serve no meu modelo de fone?",
    answer: "O encaixe é aberto e universal, pensado para arcos de até 4 cm de largura.",
  },
];

const FALHAS: Record<string, ErroConteudoProduto> = {
  no_photo: { code: "no_photo", message: "Envie pelo menos 1 foto do produto.", status: 400 },
  too_many_photos: {
    code: "too_many_photos",
    message: `Envie no máximo ${MAXIMO_FOTOS} fotos.`,
    status: 400,
  },
  photo_too_large: {
    code: "photo_too_large",
    message: "A foto 3 passa de 5 MB.",
    status: 413,
    photo_index: 2,
  },
  provider_failed: {
    code: "provider_failed",
    message: "A geração falhou. Tente de novo em alguns instantes.",
    status: 502,
  },
};

/** Atraso curto, só para a chegada em fluxo ficar visível a olho nu. */
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function semStatus(erro: ErroConteudoProduto): ErroConteudoProduto {
  // Antes do fluxo abrir, quem carrega o status é a linha de status, não o corpo.
  const { status: _status, ...resto } = erro;
  void _status;
  return resto;
}

export function criarClienteFalso(
  cenario: CenarioDuble = "sucesso",
  atrasoMs = 220
): ClienteConteudoProduto {
  return {
    async *gerar(pedido: PedidoConteudo, sinal?: AbortSignal): AsyncIterable<EventoConteudo> {
      const abortado = () => sinal?.aborted === true;

      // --- Caminho A: falhas julgadas antes do fluxo abrir ---
      if (pedido.fotos.length === 0) {
        throw new FalhaConteudoProduto(semStatus(FALHAS.no_photo));
      }
      if (cenario === "no_photo" || cenario === "too_many_photos" || cenario === "photo_too_large") {
        await esperar(atrasoMs);
        throw new FalhaConteudoProduto(semStatus(FALHAS[cenario]));
      }
      if (cenario === "provider_failed_pre") {
        await esperar(atrasoMs);
        throw new FalhaConteudoProduto(semStatus(FALHAS.provider_failed));
      }

      // --- O fluxo abre a partir daqui ---
      await esperar(atrasoMs);
      if (abortado()) return;
      yield { nome: "titles", dados: { short: TITULO_CURTO, long: TITULO_LONGO } };

      for (const [indice, chunk] of PEDACOS_DESCRICAO.entries()) {
        await esperar(atrasoMs);
        if (abortado()) return;

        // Caminho B: falha depois de já ter saído resultado.
        if (cenario === "provider_failed_mid" && indice === 1) {
          yield { nome: "error", dados: FALHAS.provider_failed };
          return;
        }
        if (cenario === "truncado" && indice === 1) {
          return; // acaba sem `done` e sem `error` — execução incompleta
        }

        yield { nome: "description", dados: { chunk } };
      }

      await esperar(atrasoMs);
      if (abortado()) return;
      yield {
        nome: "dimensions",
        dados:
          cenario === "dimensoes_desconhecidas"
            ? { length_cm: null, width_cm: null, height_cm: null, source: "unknown" }
            : { length_cm: 20, width_cm: 15, height_cm: 10, source: "photo_estimate" },
      };

      await esperar(atrasoMs);
      if (abortado()) return;
      yield { nome: "objections", dados: { items: OBJECOES } };

      await esperar(atrasoMs);
      if (abortado()) return;
      yield { nome: "done", dados: {} };
    },
  };
}
