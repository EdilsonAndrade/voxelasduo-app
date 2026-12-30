/**
 * Leitor de Server-Sent Events do serviço de conteúdo (EDI-158).
 *
 * Por que à mão e não `EventSource`: o `EventSource` do navegador só faz GET e
 * não manda corpo, então não tem como enviar as fotos por ele. Sobra `fetch`
 * com o corpo da resposta em fluxo, e aí o quadro do SSE precisa ser lido aqui
 * (research.md R-003).
 *
 * O formato é simples — `event:` e `data:` separados por linha em branco — mas
 * tem duas armadilhas que este módulo existe para resolver: um quadro pode
 * chegar partido entre dois pedaços da rede, e a quebra de linha pode ser LF ou
 * CRLF. Um leitor ingênuo perde eventos nos dois casos.
 */

import { ORDEM_EVENTOS } from "./tipos";
import type { EventoConteudo, NomeEvento } from "./tipos";

/**
 * Os nomes que o leitor reconhece.
 *
 * Sai de `ORDEM_EVENTOS` em vez de ser uma segunda lista escrita à mão, mais `error`,
 * que não faz parte da ordem feliz. Essa segunda lista já custou caro uma vez: quando
 * as imagens entraram no contrato 1.1, o serviço passou a mandar `image` e o leitor
 * continuou descartando em silêncio, e o painel não mostrava foto nenhuma sem nenhum
 * erro à vista. Derivar de uma fonte só é o que impede isso de voltar.
 */
const NOMES_VALIDOS: readonly NomeEvento[] = [...ORDEM_EVENTOS, "error"];

/** Um quadro cru, antes de sabermos se o nome é um evento que conhecemos. */
export interface QuadroBruto {
  nome: string;
  dados: string;
}

function ehNomeConhecido(nome: string): nome is NomeEvento {
  return (NOMES_VALIDOS as readonly string[]).includes(nome);
}

/**
 * Divide um texto de SSE em quadros. Exportado porque os testes alimentam o
 * parser com o texto de exemplo do próprio contrato.
 *
 * Linhas que não são `event:` nem `data:` são ignoradas: o contrato põe
 * comentários dentro dos blocos de exemplo, e o padrão do SSE também permite
 * linhas de comentário começando com `:`.
 */
export function lerQuadros(texto: string): QuadroBruto[] {
  const quadros: QuadroBruto[] = [];

  for (const bloco of texto.split(/\r?\n\r?\n/)) {
    let nome: string | undefined;
    const partesDados: string[] = [];

    for (const linha of bloco.split(/\r?\n/)) {
      if (linha.startsWith("event:")) {
        nome = linha.slice("event:".length).trim();
      } else if (linha.startsWith("data:")) {
        // Várias linhas `data:` no mesmo quadro se juntam com \n, como manda o padrão.
        partesDados.push(linha.slice("data:".length).trim());
      }
    }

    if (nome !== undefined && partesDados.length > 0) {
      quadros.push({ nome, dados: partesDados.join("\n") });
    }
  }

  return quadros;
}

/** Converte um quadro cru no evento tipado, ou devolve `undefined` se não der. */
export function interpretarQuadro(quadro: QuadroBruto): EventoConteudo | undefined {
  if (!ehNomeConhecido(quadro.nome)) return undefined;

  let dados: unknown;
  try {
    dados = JSON.parse(quadro.dados);
  } catch {
    return undefined;
  }

  if (typeof dados !== "object" || dados === null) return undefined;

  return { nome: quadro.nome, dados } as EventoConteudo;
}

/**
 * Lê o corpo da resposta e entrega um evento por vez, conforme chega.
 *
 * O acúmulo em `restante` é o que resolve o quadro partido entre pedaços: só
 * processamos até a última linha em branco vista, e o pedaço incompleto fica
 * guardado para o próximo laço.
 */
export async function* lerFluxo(
  corpo: ReadableStream<Uint8Array>,
  sinal?: AbortSignal
): AsyncGenerator<EventoConteudo> {
  const leitor = corpo.getReader();
  const decodificador = new TextDecoder();
  let restante = "";

  const cancelar = () => void leitor.cancel().catch(() => undefined);
  sinal?.addEventListener("abort", cancelar, { once: true });

  try {
    if (sinal?.aborted) return;

    for (;;) {
      const { done, value } = await leitor.read();

      if (done) {
        // O que sobrou sem linha em branco no fim ainda pode ser um quadro inteiro:
        // vários servidores fecham a conexão logo depois do último `data:`.
        for (const quadro of lerQuadros(restante)) {
          if (sinal?.aborted) return;
          const evento = interpretarQuadro(quadro);
          if (evento) yield evento;
        }
        return;
      }

      restante += decodificador.decode(value, { stream: true });

      const corte = restante.lastIndexOf("\n\n");
      const corteCrlf = restante.lastIndexOf("\r\n\r\n");
      const fim = Math.max(corte, corteCrlf);
      if (fim === -1) continue;

      const prontos = restante.slice(0, fim);
      restante = restante.slice(fim + (fim === corteCrlf ? 4 : 2));

      for (const quadro of lerQuadros(prontos)) {
        // Cancelar o leitor não basta: um pedaço já na mão pode trazer vários
        // quadros, e sem esta checagem eles sairiam todos depois do abandono
        // (SR-3 — fechar o painel no meio abandona a execução).
        if (sinal?.aborted) return;
        const evento = interpretarQuadro(quadro);
        if (evento) yield evento;
      }
    }
  } finally {
    sinal?.removeEventListener("abort", cancelar);
    leitor.releaseLock();
  }
}
