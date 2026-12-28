/**
 * Formas trocadas com o serviço de IA do catálogo (EDI-158).
 *
 * O acordo escrito é `../voxelasduo-api/contracts/product-content.md`; os
 * modelos equivalentes em Python ficam em
 * `../voxelasduo-api/src/catalog_ai/domain/product_content.py`.
 *
 * Os nomes de campo aqui são os nomes do fio — `snake_case`, não o camelCase do
 * resto do app — de propósito: esta é a fronteira. Quem converte para os campos
 * do formulário é `aplicarAoFormulario.ts`.
 */

/** Limite de título do Mercado Livre. */
export const LIMITE_TITULO_CURTO = 60;
/** Limite de título da Shopee. */
export const LIMITE_TITULO_LONGO = 120;

export const MINIMO_OBJECOES = 3;
export const MAXIMO_OBJECOES = 5;

export const MINIMO_FOTOS = 1;
export const MAXIMO_FOTOS = 5;

/** 5 MB por foto. */
export const MAXIMO_BYTES_FOTO = 5 * 1024 * 1024;
/** Maior lado de uma foto depois do redimensionamento. */
export const MAXIMO_LADO_FOTO_PX = 1568;

/** Formatos que podem sair do navegador. HEIC/HEIF é convertido antes. */
export const FORMATOS_ACEITOS = ["image/jpeg", "image/png", "image/webp"] as const;
export type FormatoAceito = (typeof FORMATOS_ACEITOS)[number];

/** De onde vieram as medidas. Nunca um chute disfarçado de medida. */
export type OrigemDimensoes = "prompt" | "photo_estimate" | "unknown";

/** Por que uma execução falhou. Os mesmos códigos servem aos dois caminhos de entrega. */
export type CodigoErro =
  | "no_photo"
  | "too_many_photos"
  | "unsupported_format"
  | "photo_too_large"
  | "provider_failed";

export type NomeEvento =
  | "titles"
  | "description"
  | "dimensions"
  | "objections"
  | "done"
  | "error";

/** A ordem fixa de uma execução bem-sucedida. `description` pode repetir. */
export const ORDEM_EVENTOS: readonly NomeEvento[] = [
  "titles",
  "description",
  "dimensions",
  "objections",
  "done",
];

export interface Titulos {
  /** Até 60 caracteres (Mercado Livre). */
  short: string;
  /** Até 120 caracteres (Shopee). */
  long: string;
}

export interface PedacoDescricao {
  chunk: string;
}

export interface Dimensoes {
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  source: OrigemDimensoes;
}

export interface Objecao {
  objection: string;
  answer: string;
}

export interface Objecoes {
  /** De 3 a 5 itens. */
  items: Objecao[];
}

export interface ErroConteudoProduto {
  code: CodigoErro;
  message: string;
  /** Presente só quando o erro chega pelo fluxo já aberto. */
  status?: number;
  /** Índice (base 0) da foto culpada, quando é uma foto só. */
  photo_index?: number | null;
}

/** Um evento já identificado e validado, como o painel consome. */
export type EventoConteudo =
  | { nome: "titles"; dados: Titulos }
  | { nome: "description"; dados: PedacoDescricao }
  | { nome: "dimensions"; dados: Dimensoes }
  | { nome: "objections"; dados: Objecoes }
  | { nome: "done"; dados: Record<string, never> }
  | { nome: "error"; dados: ErroConteudoProduto };

/** O resultado completo que o painel monta a partir dos eventos. */
export interface ResultadoConteudo {
  titulos?: Titulos;
  descricao: string;
  dimensoes?: Dimensoes;
  objecoes?: Objecao[];
}

/** O que o painel envia. */
export interface PedidoConteudo {
  fotos: File[];
  nota?: string;
}

/**
 * O contrato do cliente. O painel recebe isto e não sabe se está falando com o
 * serviço de verdade ou com o dublê — é o que deixa a troca ser só configuração
 * (FR-010).
 */
export interface ClienteConteudoProduto {
  gerar(pedido: PedidoConteudo, sinal?: AbortSignal): AsyncIterable<EventoConteudo>;
}
