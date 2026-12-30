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
 *
 * Desde o contrato 1.1 (EDI-160) o dublê também entrega imagens. Elas chegam
 * **fora de ordem** de propósito: é assim no serviço de verdade, que roda as
 * cenas em paralelo e entrega cada uma assim que fica pronta, e é a única forma
 * de o painel provar na mão que ordena por `position`.
 */

import { FalhaConteudoProduto } from "./cliente";
import type {
  ClienteConteudoProduto,
  ErroConteudoProduto,
  EventoConteudo,
  PedidoConteudo,
} from "./tipos";
import { CENAS_DO_DUBLE, MEDIDAS_DO_DUBLE } from "./imagensDoDuble";
import { MAXIMO_FOTOS, MAXIMO_IMAGENS, MINIMO_IMAGENS } from "./tipos";

/** Os roteiros que o seletor de cenário do painel oferece com o modo dublê ligado. */
export type CenarioDuble =
  | "sucesso"
  | "dimensoes_desconhecidas"
  | "no_photo"
  | "too_many_photos"
  | "photo_too_large"
  | "provider_failed_pre"
  | "provider_failed_mid"
  | "truncado"
  // Contrato 1.1 (EDI-160).
  | "imagens_parciais"
  | "imagens_falham";

export const CENARIOS: readonly CenarioDuble[] = [
  "sucesso",
  "dimensoes_desconhecidas",
  "no_photo",
  "too_many_photos",
  "photo_too_large",
  "provider_failed_pre",
  "provider_failed_mid",
  "truncado",
  "imagens_parciais",
  "imagens_falham",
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
  imagens_parciais: "Sucesso, com menos imagens",
  imagens_falham: "Erro: nenhuma imagem saiu",
};

// Sem citar o processo de fabricação, como manda a v2 das instruções: o vendedor pediu
// isso em 2026-12-30 porque "impresso em 3D" afasta comprador. O dublê mostra o texto
// que o serviço realmente escreve hoje — senão a demonstração ensina o formato errado.
const TITULO_CURTO = "Suporte de Headset Preto Fosco com Base Antiderrapante";
const TITULO_LONGO =
  "Suporte de Headset Preto Fosco — Base Antiderrapante, " +
  "Encaixe Universal para Fones Gamer e de Estúdio";

const PEDACOS_DESCRICAO = [
  "Suporte de headset preto fosco com base larga. ",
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
  nothing_requested: {
    code: "nothing_requested",
    message: "Escolha ao menos uma coisa para gerar: imagens, texto ou objeções.",
    status: 400,
  },
  invalid_image_count: {
    code: "invalid_image_count",
    message: `Peça de ${MINIMO_IMAGENS} a ${MAXIMO_IMAGENS} imagens.`,
    status: 400,
  },
  image_provider_failed: {
    code: "image_provider_failed",
    message: "Nenhuma imagem pôde ser gerada. O texto continua valendo.",
    status: 502,
  },
};

/**
 * As posições na ordem embaralhada em que o dublê entrega.
 *
 * Troca a primeira com a segunda e deixa o resto: é o bastante para o painel ter de
 * ordenar de verdade, e previsível o bastante para um teste afirmar o resultado.
 */
function foraDeOrdem(quantas: number): number[] {
  const posicoes = Array.from({ length: quantas }, (_, i) => i);
  if (posicoes.length >= 2) [posicoes[0], posicoes[1]] = [posicoes[1], posicoes[0]];
  return posicoes;
}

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

      // O serviço lê a ausência de cada chave como `true`; o painel manda todas.
      const quer = {
        texto: pedido.gerarTexto ?? true,
        objecoes: pedido.gerarObjecoes ?? true,
        imagens: pedido.gerarImagens ?? true,
      };
      const quantidade = pedido.quantidadeImagens ?? MINIMO_IMAGENS;
      // Sem chamada de fatos não há medida estabelecida, e sem medida não há imagem
      // de cotas — é a consequência deliberada de pedir só imagens.
      const temFatos = quer.texto || quer.objecoes;
      const temMedidas = temFatos && cenario !== "dimensoes_desconhecidas";

      // --- Caminho A: falhas julgadas antes do fluxo abrir ---
      if (!quer.texto && !quer.objecoes && !quer.imagens) {
        throw new FalhaConteudoProduto(semStatus(FALHAS.nothing_requested));
      }
      if (quer.imagens && (quantidade < MINIMO_IMAGENS || quantidade > MAXIMO_IMAGENS)) {
        throw new FalhaConteudoProduto(semStatus(FALHAS.invalid_image_count));
      }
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
      if (quer.texto) {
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
      }

      // As medidas acompanham a chamada de fatos, não a chave do texto: elas saem
      // sempre que texto **ou** objeções foram pedidos (contrato 1.1 § 2.1).
      if (temFatos) {
        await esperar(atrasoMs);
        if (abortado()) return;
        yield {
          nome: "dimensions",
          dados:
            cenario === "dimensoes_desconhecidas"
              ? { length_cm: null, width_cm: null, height_cm: null, source: "unknown" }
              : { length_cm: 20, width_cm: 15, height_cm: 10, source: "photo_estimate" },
        };
      }

      if (quer.objecoes) {
        await esperar(atrasoMs);
        if (abortado()) return;
        yield { nome: "objections", dados: { items: OBJECOES } };
      }

      if (quer.imagens) {
        if (cenario === "imagens_falham") {
          await esperar(atrasoMs);
          yield { nome: "error", dados: FALHAS.image_provider_failed };
          return;
        }

        // Uma a menos do que o pedido, para o painel mostrar o aviso de série curta.
        const entregues = cenario === "imagens_parciais" ? quantidade - 1 : quantidade;
        const comMedidas = temMedidas && entregues > 0;

        for (const posicao of foraDeOrdem(entregues)) {
          await esperar(atrasoMs);
          if (abortado()) return;
          yield {
            nome: "image",
            dados: {
              kind: "scene",
              position: posicao,
              media_type: "image/jpeg",
              data_base64: CENAS_DO_DUBLE[posicao % CENAS_DO_DUBLE.length],
            },
          };
        }

        if (comMedidas) {
          await esperar(atrasoMs);
          if (abortado()) return;
          yield {
            nome: "image",
            dados: {
              kind: "measurement",
              position: quantidade,
              media_type: "image/jpeg",
              data_base64: MEDIDAS_DO_DUBLE,
            },
          };
        }

        await esperar(atrasoMs);
        if (abortado()) return;
        yield {
          nome: "image_summary",
          dados: {
            requested: quantidade,
            delivered: entregues + (comMedidas ? 1 : 0),
            measurement_included: comMedidas,
          },
        };
      }

      await esperar(atrasoMs);
      if (abortado()) return;
      yield { nome: "done", dados: {} };
    },
  };
}
