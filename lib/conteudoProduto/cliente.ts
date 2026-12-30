/**
 * Cliente de verdade do serviço de conteúdo (EDI-158).
 *
 * Contrato: `../voxelasduo-api/contracts/product-content.md`.
 *
 * Os dois caminhos de falha do contrato aparecem aqui como dois trechos
 * distintos, e é de propósito: o que dá para julgar pelo pedido volta como
 * status HTTP antes do fluxo abrir, e o que falha depois chega como evento
 * `error` no meio do fluxo. O painel trata os dois com a mesma mensagem por
 * código, mas quem distingue a origem é este módulo.
 */

import { lerFluxo } from "./sse";
import type {
  ClienteConteudoProduto,
  ErroConteudoProduto,
  EventoConteudo,
  PedidoConteudo,
} from "./tipos";

/** Falha do serviço, já com o código do contrato. O painel lê `.erro.code`. */
export class FalhaConteudoProduto extends Error {
  constructor(readonly erro: ErroConteudoProduto) {
    super(erro.message);
    this.name = "FalhaConteudoProduto";
  }
}

function montarCorpo(pedido: PedidoConteudo): FormData {
  const corpo = new FormData();
  // A ordem importa: a nota pode falar "a segunda foto", então a posição que o
  // vendedor vê é a posição que o pedido carrega (PR-5 do data-model).
  for (const foto of pedido.fotos) corpo.append("photos", foto, foto.name);

  const nota = pedido.nota?.trim();
  if (nota) corpo.append("note", nota);

  // As chaves do contrato 1.1, sempre explícitas. A ausência significa `true` do
  // outro lado, e imagem é cobrada por imagem: deixar o padrão decidir faria o
  // vendedor pagar por imagens que não pediu. Quem monta o pedido escolhe.
  corpo.append("generate_images", String(pedido.gerarImagens ?? false));
  corpo.append("generate_text", String(pedido.gerarTexto ?? true));
  corpo.append("generate_objections", String(pedido.gerarObjecoes ?? true));

  if (pedido.quantidadeImagens !== undefined) {
    corpo.append("image_count", String(pedido.quantidadeImagens));
  }

  return corpo;
}

async function lerFalhaAntesDoFluxo(resposta: Response): Promise<ErroConteudoProduto> {
  try {
    const corpo: unknown = await resposta.json();
    if (typeof corpo === "object" && corpo !== null && "code" in corpo) {
      return corpo as ErroConteudoProduto;
    }
  } catch {
    // Resposta sem JSON — cai no genérico abaixo.
  }

  return {
    code: resposta.status === 413 ? "photo_too_large" : "provider_failed",
    message: "O serviço recusou o pedido. Tente de novo em alguns instantes.",
    status: resposta.status,
  };
}

export function criarClienteHttp(urlBase: string): ClienteConteudoProduto {
  return {
    async *gerar(pedido: PedidoConteudo, sinal?: AbortSignal): AsyncIterable<EventoConteudo> {
      const resposta = await fetch(`${urlBase.replace(/\/$/, "")}/v1/product-content`, {
        method: "POST",
        body: montarCorpo(pedido),
        signal: sinal,
      });

      if (!resposta.ok) {
        throw new FalhaConteudoProduto(await lerFalhaAntesDoFluxo(resposta));
      }

      if (!resposta.body) {
        throw new FalhaConteudoProduto({
          code: "provider_failed",
          message: "O serviço respondeu sem conteúdo.",
          status: 502,
        });
      }

      yield* lerFluxo(resposta.body, sinal);
    },
  };
}
