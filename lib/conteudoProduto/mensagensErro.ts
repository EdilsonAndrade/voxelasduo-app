/**
 * Mensagens de falha para o vendedor (EDI-158, FR-022).
 *
 * Cada um dos códigos do contrato tem a sua mensagem, e as três falhas nomeadas
 * têm mensagens distintas entre si: um painel que diz "algo deu errado" para
 * tudo é só um pouco melhor que um painel em branco, porque o vendedor não sabe
 * se mexe nas fotos, troca uma foto ou espera.
 *
 * A mesma mensagem serve aos dois caminhos de entrega — antes do fluxo abrir e
 * no meio dele — porque para quem está olhando a tela a diferença não importa.
 */

import type { CodigoErro, ErroConteudoProduto } from "./tipos";

/** Execução que acabou sem `done` e sem `error` — não é nenhum dos códigos. */
export const MENSAGEM_INCOMPLETA =
  "A geração foi interrompida antes de terminar. Tente de novo.";

/** Evento fora da ordem que o contrato fixa. */
export const MENSAGEM_FORA_DE_ORDEM =
  "A resposta do serviço veio fora de ordem. Tente de novo.";

const MENSAGENS: Record<CodigoErro, string> = {
  no_photo: "Adicione pelo menos 1 foto do produto antes de gerar.",
  too_many_photos: "Envie no máximo 5 fotos. Remova as que sobraram e tente de novo.",
  photo_too_large: "Uma das fotos passa de 5 MB mesmo depois de reduzida. Troque por outra.",
  unsupported_format: "Uma das fotos está num formato que não dá para enviar. Use JPEG, PNG ou WebP.",
  provider_failed: "A geração falhou no serviço de IA. Tente de novo em alguns instantes.",
  // Contrato 1.1 (EDI-160). Cada uma diz qual parte falhou, porque as partes são
  // independentes e o vendedor precisa saber o que ainda vale.
  invalid_image_count: "Escolha de 3 a 9 imagens.",
  nothing_requested: "Escolha ao menos uma coisa para gerar: imagens, texto ou objeções.",
  image_provider_failed:
    "A geração das imagens falhou. O texto continua válido e pode ser aplicado.",
};

/**
 * A mensagem pronta para a tela.
 *
 * Quando o erro aponta uma foto, o número dela entra na mensagem — o vendedor
 * vê as miniaturas numeradas e consegue agir direto, em vez de adivinhar qual
 * das cinco é o problema.
 */
export function mensagemDeErro(erro: ErroConteudoProduto): string {
  const base = MENSAGENS[erro.code] ?? erro.message;

  if (erro.photo_index != null && erro.photo_index >= 0) {
    return `${base} (foto ${erro.photo_index + 1})`;
  }

  return base;
}
