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

/** Quantas imagens de cena o serviço aceita gerar (contrato 1.1). */
export const MINIMO_IMAGENS = 3;
export const MAXIMO_IMAGENS = 9;

/**
 * Quantas fotos o Mercado Livre carrega por anúncio.
 *
 * Acima disto o painel avisa: o fluxo de anúncio já corta em seis, e o vendedor
 * precisa saber disso antes de gerar nove, não depois (spec.md, casos de borda).
 */
export const FOTOS_NO_MERCADO_LIVRE = 6;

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
  | "provider_failed"
  // Contrato 1.1 (EDI-160).
  | "invalid_image_count"
  | "nothing_requested"
  | "image_provider_failed";

export type NomeEvento =
  | "titles"
  | "description"
  | "dimensions"
  | "objections"
  // Contrato 1.1: ficam entre `objections` e `done`.
  | "image"
  | "image_summary"
  | "done"
  | "error";

/**
 * A ordem fixa de uma execução bem-sucedida. `description` e `image` podem repetir.
 *
 * As imagens entraram na 1.1 entre `objections` e `done`, então quem lia só os cinco
 * eventos de texto continua vendo exatamente a mesma sequência.
 */
export const ORDEM_EVENTOS: readonly NomeEvento[] = [
  "titles",
  "description",
  "dimensions",
  "objections",
  "image",
  "image_summary",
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

/** O tipo de imagem gerada. `measurement` é a foto com as medidas desenhadas. */
export type TipoImagem = "scene" | "measurement";

/** Uma imagem gerada, como chega no fluxo (contrato 1.1 § 2.6). */
export interface ImagemGerada {
  kind: TipoImagem;
  /** Posição na série. As imagens chegam fora de ordem; o painel ordena por isto. */
  position: number;
  media_type: string;
  /** O JPEG em base64. */
  data_base64: string;
}

/** O fecho da parte de imagens (contrato 1.1 § 2.7). */
export interface ResumoImagens {
  requested: number;
  delivered: number;
  measurement_included: boolean;
}

/** Um evento já identificado e validado, como o painel consome. */
export type EventoConteudo =
  | { nome: "titles"; dados: Titulos }
  | { nome: "description"; dados: PedacoDescricao }
  | { nome: "dimensions"; dados: Dimensoes }
  | { nome: "objections"; dados: Objecoes }
  | { nome: "image"; dados: ImagemGerada }
  | { nome: "image_summary"; dados: ResumoImagens }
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
  /**
   * As chaves do contrato 1.1. `undefined` quer dizer "não manda o campo", e o
   * serviço lê a ausência como `true` — então quem omite tudo pede tudo.
   */
  gerarImagens?: boolean;
  gerarTexto?: boolean;
  gerarObjecoes?: boolean;
  /** Quantas imagens de cena, de 3 a 9. Ausente = 3. */
  quantidadeImagens?: number;
}

/**
 * O contrato do cliente. O painel recebe isto e não sabe se está falando com o
 * serviço de verdade ou com o dublê — é o que deixa a troca ser só configuração
 * (FR-010).
 */
export interface ClienteConteudoProduto {
  gerar(pedido: PedidoConteudo, sinal?: AbortSignal): AsyncIterable<EventoConteudo>;
}
