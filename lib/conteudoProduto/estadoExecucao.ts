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
import { MINIMO_IMAGENS, ORDEM_EVENTOS } from "./tipos";
import { alternar, ordenarImagens } from "./selecaoImagens";
import type {
  CodigoErro,
  Dimensoes,
  EventoConteudo,
  ImagemGerada,
  NomeEvento,
  Objecao,
  ResumoImagens,
  Titulos,
} from "./tipos";

export type FaseExecucao = "ocioso" | "enviando" | "recebendo" | "completo" | "falhou" | "aplicado";

export interface EstadoExecucao {
  fase: FaseExecucao;
  titulos?: Titulos;
  descricao: string;
  dimensoes?: Dimensoes;
  objecoes?: Objecao[];
  /** As imagens que chegaram, já ordenadas por `position`. */
  imagens: ImagemGerada[];
  /** Quais imagens o vendedor quer aplicar, por `position`. */
  selecionadas: ReadonlySet<number>;
  /** O fecho da parte de imagens, quando chegou. */
  resumoImagens?: ResumoImagens;
  /** Mensagem pronta para a tela; só preenchida na fase `falhou`. */
  erro?: string;
  /**
   * O código da falha, quando ela veio do serviço.
   *
   * Existe por um motivo só: uma falha de imagem não invalida o texto que já chegou
   * (FR-039), e distinguir "as imagens falharam" de "a execução falhou" exige o código,
   * não a frase.
   */
  codigoErro?: CodigoErro;
  /** O último evento de resultado aceito, para checar a ordem. */
  ultimoEvento?: NomeEvento;
  /** O que esta execução pediu, para saber qual evento pode abrir o fluxo. */
  pediu: PartesPedidas;
}

/** O que a execução pediu, que é o que decide qual evento pode abrir o fluxo. */
export interface PartesPedidas {
  texto: boolean;
  objecoes: boolean;
  imagens: boolean;
  /**
   * Quantas imagens de cena foram pedidas.
   *
   * O painel precisa disto antes de a primeira chegar: é o que permite mostrar um lugar
   * reservado por imagem que ainda vem, em vez de uma galeria vazia que parece terminada.
   */
  quantidade: number;
}

export const PEDIU_TUDO: PartesPedidas = {
  texto: true,
  objecoes: true,
  imagens: true,
  quantidade: MINIMO_IMAGENS,
};

export type AcaoExecucao =
  | { tipo: "enviar"; pediu?: PartesPedidas }
  | { tipo: "evento"; evento: EventoConteudo }
  | { tipo: "falhar"; mensagem: string }
  | { tipo: "fluxoAcabou" }
  | { tipo: "aplicar" }
  | { tipo: "alternarImagem"; position: number }
  | { tipo: "reiniciar" };

export const ESTADO_INICIAL: EstadoExecucao = {
  fase: "ocioso",
  descricao: "",
  imagens: [],
  selecionadas: new Set(),
  pediu: PEDIU_TUDO,
};

/**
 * Qual evento tem de abrir o fluxo, dado o que foi pedido.
 *
 * Mantém SR-2 com dentes depois da 1.1. Aceitar qualquer evento na abertura seria mais
 * simples e perderia justamente o que a regra pega: um serviço que esqueceu os títulos
 * quando os títulos foram pedidos.
 */
function primeiroEsperado(pediu: PartesPedidas): NomeEvento {
  if (pediu.texto) return "titles";
  // Sem texto, as dimensões continuam vindo — elas acompanham a chamada de fatos, não a
  // chave do texto (contrato 1.1 § 2.1).
  if (pediu.objecoes) return "dimensions";
  return "image";
}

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
function ordemValida(
  anterior: NomeEvento | undefined,
  proximo: NomeEvento,
  pediu: PartesPedidas
): boolean {
  if (anterior === undefined) return proximo === primeiroEsperado(pediu);
  // `description` e `image` repetem; os outros só avançam.
  if (anterior === proximo && (proximo === "description" || proximo === "image")) return true;
  return posicao(proximo) > posicao(anterior);
}

export function reduzir(estado: EstadoExecucao, acao: AcaoExecucao): EstadoExecucao {
  switch (acao.tipo) {
    case "enviar":
      return { ...ESTADO_INICIAL, fase: "enviando", pediu: acao.pediu ?? PEDIU_TUDO };

    case "falhar":
      return { ...estado, fase: "falhou", erro: acao.mensagem };

    case "fluxoAcabou":
      // Acabou sem `done` e sem `error`: resultado pela metade, não resultado pronto.
      return estado.fase === "completo" || estado.fase === "falhou" || estado.fase === "aplicado"
        ? estado
        : { ...estado, fase: "falhou", erro: MENSAGEM_INCOMPLETA };

    case "aplicar":
      return podeAplicar(estado) ? { ...estado, fase: "aplicado" } : estado;

    case "alternarImagem": {
      // `alternar` recusa desmarcar a última e devolve a mesma seleção; devolver o
      // mesmo estado nesse caso evita uma renderização à toa.
      const selecionadas = alternar(estado.selecionadas, acao.position);
      return selecionadas === estado.selecionadas ? estado : { ...estado, selecionadas };
    }

    case "reiniciar":
      return ESTADO_INICIAL;

    case "evento": {
      const { evento } = acao;

      if (evento.nome === "error") {
        // Encerra a execução: nada vem depois, e `done` não vem (ER-1).
        return {
          ...estado,
          fase: "falhou",
          erro: mensagemDeErro(evento.dados),
          codigoErro: evento.dados.code,
        };
      }

      if (!ordemValida(estado.ultimoEvento, evento.nome, estado.pediu)) {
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
        case "image": {
          // Toda imagem que chega já entra selecionada (FR-035): o caminho mais comum é
          // querer todas, e o vendedor desmarca o que não quiser.
          const imagens = ordenarImagens([...estado.imagens, evento.dados]);
          const selecionadas = new Set(estado.selecionadas);
          selecionadas.add(evento.dados.position);
          return { ...base, imagens, selecionadas };
        }
        case "image_summary":
          return { ...base, resumoImagens: evento.dados };
        case "done":
          return { ...base, fase: "completo" };
      }
    }
  }
}

/** `true` quando "Aplicar ao produto" pode aparecer (SR-1). */
export function podeAplicar(estado: EstadoExecucao): boolean {
  if (estado.fase === "completo" || estado.fase === "aplicado") return true;
  return soAsImagensFalharam(estado);
}

/**
 * `true` quando a execução parou numa falha de imagem **depois** de já ter entregado texto.
 *
 * O texto que chegou é válido e o vendedor esperou por ele; bloquear "Aplicar" porque as
 * imagens não saíram cobraria a espera inteira de novo por uma parte que ele talvez nem
 * fosse usar (FR-039). Vale só para a falha de imagem: qualquer outra falha quer dizer que
 * o próprio texto está pela metade, e aí aplicar é que seria o erro.
 */
export function soAsImagensFalharam(estado: EstadoExecucao): boolean {
  if (estado.fase !== "falhou" || estado.codigoErro !== "image_provider_failed") return false;
  return estado.titulos !== undefined || estado.descricao !== "" || estado.objecoes !== undefined;
}

/**
 * Quantas imagens de cena ainda não chegaram nesta execução.
 *
 * Zero quando as imagens não foram pedidas, quando já chegaram todas, ou quando o
 * resumo fechou a parte de imagens — depois do resumo, o que não veio não vem mais, e
 * continuar mostrando lugar reservado seria prometer uma imagem que não existe.
 */
export function imagensAindaVindo(estado: EstadoExecucao): number {
  if (!estado.pediu.imagens || estado.resumoImagens !== undefined) return 0;
  if (!emAndamento(estado)) return 0;

  const cenas = estado.imagens.filter((imagem) => imagem.kind === "scene").length;
  return Math.max(0, estado.pediu.quantidade - cenas);
}

/** `true` enquanto a execução está em andamento. */
export function emAndamento(estado: EstadoExecucao): boolean {
  return estado.fase === "enviando" || estado.fase === "recebendo";
}
