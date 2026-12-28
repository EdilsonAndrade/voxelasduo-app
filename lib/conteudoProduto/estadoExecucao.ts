/**
 * A máquina de estados de uma execução do painel (EDI-158, data-model.md SR-1..SR-3).
 *
 *   ocioso → enviando → recebendo → completo → aplicado
 *                   ↘           ↘
 *                    falhou  ←────
 *
 * Está fora do componente porque é regra, e regra tem teste. Duas delas valem o
 * módulo inteiro:
 *
 * - **Só `done` completa** (SR-1). Um fluxo que acaba calado deixou resultado
 *   pela metade na tela; tratá-lo como pronto faria o vendedor aplicar uma
 *   descrição cortada no meio da frase.
 * - **Fora de ordem é falha** (SR-2). O painel não tenta remontar: se o serviço
 *   mandou `dimensions` antes de `titles`, alguma coisa está errada do outro
 *   lado, e adivinhar esconderia o defeito.
 */

import { MENSAGEM_FORA_DE_ORDEM, MENSAGEM_INCOMPLETA, mensagemDeErro } from "./mensagensErro";
import { ORDEM_EVENTOS } from "./tipos";
import type { Dimensoes, EventoConteudo, NomeEvento, Objecao, Titulos } from "./tipos";

export type FaseExecucao = "ocioso" | "enviando" | "recebendo" | "completo" | "falhou" | "aplicado";

export interface EstadoExecucao {
  fase: FaseExecucao;
  titulos?: Titulos;
  descricao: string;
  dimensoes?: Dimensoes;
  objecoes?: Objecao[];
  /** Mensagem pronta para a tela; só preenchida na fase `falhou`. */
  erro?: string;
  /** O último evento de resultado aceito, para checar a ordem. */
  ultimoEvento?: NomeEvento;
}

export type AcaoExecucao =
  | { tipo: "enviar" }
  | { tipo: "evento"; evento: EventoConteudo }
  | { tipo: "falhar"; mensagem: string }
  | { tipo: "fluxoAcabou" }
  | { tipo: "aplicar" }
  | { tipo: "reiniciar" };

export const ESTADO_INICIAL: EstadoExecucao = { fase: "ocioso", descricao: "" };

/** Posição do evento na ordem fixa do contrato; `error` não entra na ordem. */
function posicao(nome: NomeEvento): number {
  return ORDEM_EVENTOS.indexOf(nome);
}

/**
 * `true` quando `proximo` pode vir depois de `anterior`.
 *
 * `description` pode repetir; os outros só avançam. Comparar posições cobre
 * tanto o salto para trás quanto o pulo de etapa sem precisar listar os casos.
 */
function ordemValida(anterior: NomeEvento | undefined, proximo: NomeEvento): boolean {
  if (anterior === undefined) return proximo === "titles";
  if (proximo === "description" && anterior === "description") return true;
  return posicao(proximo) > posicao(anterior);
}

export function reduzir(estado: EstadoExecucao, acao: AcaoExecucao): EstadoExecucao {
  switch (acao.tipo) {
    case "enviar":
      return { ...ESTADO_INICIAL, fase: "enviando" };

    case "falhar":
      return { ...estado, fase: "falhou", erro: acao.mensagem };

    case "fluxoAcabou":
      // Acabou sem `done` e sem `error`: resultado pela metade, não resultado pronto.
      return estado.fase === "completo" || estado.fase === "falhou" || estado.fase === "aplicado"
        ? estado
        : { ...estado, fase: "falhou", erro: MENSAGEM_INCOMPLETA };

    case "aplicar":
      return estado.fase === "completo" ? { ...estado, fase: "aplicado" } : estado;

    case "reiniciar":
      return ESTADO_INICIAL;

    case "evento": {
      const { evento } = acao;

      if (evento.nome === "error") {
        // Encerra a execução: nada vem depois, e `done` não vem (ER-1).
        return { ...estado, fase: "falhou", erro: mensagemDeErro(evento.dados) };
      }

      if (!ordemValida(estado.ultimoEvento, evento.nome)) {
        return { ...estado, fase: "falhou", erro: MENSAGEM_FORA_DE_ORDEM };
      }

      const base = { ...estado, fase: "recebendo" as FaseExecucao, ultimoEvento: evento.nome };

      switch (evento.nome) {
        case "titles":
          return { ...base, titulos: evento.dados };
        case "description":
          // Os pedaços se juntam sem nada no meio (FR-019).
          return { ...base, descricao: estado.descricao + evento.dados.chunk };
        case "dimensions":
          return { ...base, dimensoes: evento.dados };
        case "objections":
          return { ...base, objecoes: evento.dados.items };
        case "done":
          return { ...base, fase: "completo" };
      }
    }
  }
}

/** `true` quando "Aplicar ao produto" pode aparecer (SR-1). */
export function podeAplicar(estado: EstadoExecucao): boolean {
  return estado.fase === "completo" || estado.fase === "aplicado";
}

/** `true` enquanto a execução está em andamento. */
export function emAndamento(estado: EstadoExecucao): boolean {
  return estado.fase === "enviando" || estado.fase === "recebendo";
}
