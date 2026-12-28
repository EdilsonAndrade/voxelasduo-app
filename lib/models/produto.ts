import type { ObjectId } from "mongodb";

export const PRODUTOS_COLLECTION = "produtos";

/** IDs do anúncio correspondente em cada canal externo — ausência = produto sem anúncio naquele canal. */
export interface IntegracoesCanal {
  mercadoLivreId?: string;
  /** URL pública do anúncio, devolvida pela API na criação (`item.permalink`) — não reconstruir manualmente (ver anuncios.ts). */
  mercadoLivrePermalink?: string;
  /** `true` quando o anúncio foi pausado (não despublicado) — distinto de ausência de `mercadoLivreId` (nunca publicado) ou despublicação (fechado, `mercadoLivreId` removido). */
  mercadoLivrePausado?: boolean;
  /** Categoria (folha) escolhida manualmente para o anúncio — ausente = o previsor do Mercado Livre decide pelo título (ver anuncios.ts). */
  mercadoLivreCategoriaId?: string;
  /** Caminho legível da categoria escolhida (ex: "Casa > Decoração > Estatuetas") — só para exibir no admin sem consultar a API. */
  mercadoLivreCategoriaCaminho?: string;
  /** Tipo de anúncio no Mercado Livre — usado tanto pra publicar de verdade quanto pra simular a comissão real (EDI-108, correção: simulador só considerava Clássico). Ausente = "gold_special" (Clássico), mesmo comportamento de sempre. */
  mercadoLivreTipoAnuncio?: "gold_special" | "gold_pro";
  shopeeItemId?: string;
}

/**
 * Custo de produção estimado (COGS) de uma peça impressa em 3D — específico
 * deste produto, não uma configuração global (EDI-92: cada produto pode ter
 * sua própria impressora/filamento/tarifas). Todos os valores monetários em
 * centavos, mesma convenção de `Produto.preco`.
 */
export interface CustoProducao {
  /** Peso da peça impressa, em gramas. */
  pesoPecaGramas: number;
  /** Tempo de impressão da peça, em horas. */
  tempoImpressaoHoras: number;
  /** Tempo de mão de obra/acabamento (preparo, limpeza, embalagem), em horas. */
  tempoMaoDeObraHoras: number;
  /** Preço pago pelo carretel de filamento, em centavos. */
  precoCarreteCentavos: number;
  /** Peso total do carretel de filamento, em gramas. */
  pesoCarreteGramas: number;
  /** Margem de perda/purga/testes, em percentual (ex: 10 = 10%). */
  margemPerdaPercentual: number;
  /**
   * Taxa de falha de impressão, em percentual (ex: 10 = 10%) — diferente da
   * margem de perda, que cobre só o filamento: a peça que falha também consome
   * energia, depreciação e mão de obra. Custo por peça boa = custo ÷ (1 − falha).
   * Ausente = 0% (EDI-106).
   */
  taxaFalhaPercentual?: number;
  /** Preço de compra da impressora, em centavos. */
  precoImpressoraCentavos: number;
  /** Vida útil estimada da impressora, em horas. */
  vidaUtilImpressoraHoras: number;
  /** Consumo elétrico médio da impressora durante a impressão, em kWh. */
  consumoEletricoKwh: number;
  /** Tarifa de energia elétrica, em centavos por kWh. */
  tarifaEnergiaCentavos: number;
  /** Valor da hora de trabalho do operador, em centavos. */
  valorHoraTrabalhoCentavos: number;
  /** Custo de embalagem/envio por unidade, em centavos. */
  custoEmbalagemCentavos: number;
  /**
   * Custo de acessórios/componentes comprados que acompanham a peça (ex:
   * luz de LED, ímã, corrente) — distinto do filamento e da embalagem.
   * Ausente = 0, ou seja, sem acessório (EDI-108).
   */
  custoAcessoriosCentavos?: number;
}

/**
 * Taxas dos canais sobrescritas para este produto (EDI-106) — cada campo é
 * opcional; ausente = herda o padrão global (`TaxasCanaisConfig`).
 */
/**
 * Anúncio pago nos marketplaces (EDI-137): ligado, o preço reserva
 * `preço ÷ ROAS` para o anúncio. O ROAS fica gravado mesmo desligado.
 */
export interface AnuncioPago {
  ativo: boolean;
  /** Meta de ROAS (ex.: 8 = R$ 8 vendidos a cada R$ 1 de anúncio). */
  roasMeta: number;
}

export interface TaxasCanaisProduto {
  /** Anúncio pago na Shopee e no Mercado Livre — ausente = desligado. */
  anuncio?: AnuncioPago;
  shopeeTaxaPercentual?: number;
  siteTaxaPercentual?: number;
  siteTaxaFixaCentavos?: number;
  /** Override do piso de lucro só deste produto, em % do preço — ausente = usa o padrão global (EDI-108). */
  margemMinimaPercentual?: number;
  /** Override da margem desejada só deste produto, em % do preço — ausente = usa o padrão global. */
  margemDesejadaPercentual?: number;
}

/**
 * Margens próprias que o produto tinha quando eram medidas em % sobre o custo
 * (markup). Gravado pela migração para a régua do preço; some quando o
 * vendedor marca o produto como revisado.
 */
export interface MargensParaRevisar {
  minimaSobreCusto?: number;
  desejadaSobreCusto?: number;
  migradoEm: Date;
}

/**
 * Preços de venda por canal quando diferentes do preço do site (`Produto.preco`)
 * — ausente num canal = esse canal usa o preço do site também (EDI-108).
 * Em centavos, mesma convenção de `Produto.preco`.
 */
export interface PrecosCanaisProduto {
  mercadoLivre?: number;
  shopee?: number;
}

/**
 * Peso e dimensões da embalagem pronta para envio — distinto do "peso da
 * peça" (`CustoProducao.pesoPecaGramas`), pois inclui proteção/caixa. Usado
 * para informar o Mercado Livre e obter um frete condizente com o produto
 * real (EDI-96).
 */
export interface EmbalagemEnvio {
  /** Peso da embalagem pronta para envio, em gramas. */
  pesoGramas: number;
  /** Altura da embalagem, em centímetros. */
  alturaCm: number;
  /** Largura da embalagem, em centímetros. */
  larguraCm: number;
  /** Comprimento da embalagem, em centímetros. */
  comprimentoCm: number;
}

/**
 * Ficha técnica opcional do produto — dimensões/peso/material do produto
 * **em si** (o que o comprador recebe), distintos da embalagem de envio
 * (`EmbalagemEnvio`, que inclui caixa/proteção e serve só para cálculo de
 * frete) e do peso da peça usado no custo de produção
 * (`CustoProducao.pesoPecaGramas`). Todos os campos são individualmente
 * opcionais — o vendedor pode preencher só um deles (EDI-90).
 */
export interface FichaTecnicaProduto {
  /** Altura do produto, em centímetros. */
  alturaCm?: number;
  /** Largura do produto, em centímetros. */
  larguraCm?: number;
  /** Comprimento do produto, em centímetros. */
  comprimentoCm?: number;
  /** Peso do produto, em gramas. */
  pesoGramas?: number;
  /** Material predominante do produto (texto livre, ex: "PLA", "Madeira"). */
  material?: string;
  /** O que acompanha o produto na embalagem — um item por posição da lista. */
  itensInclusos?: string[];
  /** Modelo do produto (atributo `MODEL` no Mercado Livre) — texto livre por produto. */
  modelo?: string;
  /**
   * Cor do cabo do produto (atributo `CABLE_COLOR` no Mercado Livre). Ausente
   * ou em branco é tratado como "Não possui cabo" ao publicar/atualizar o
   * anúncio — só precisa ser preenchido quando o produto realmente tem cabo.
   */
  corCabo?: string;
}

/** Limites de texto do catálogo da Meta (especificação de dados de produtos online). */
export const LIMITE_TITULO_META = 200;
export const LIMITE_DESCRICAO_META = 9999;

/** Limite de título da Shopee, bem maior que os 60 do Mercado Livre (EDI-158). */
export const LIMITE_TITULO_SHOPEE = 120;

/**
 * Publicação no catálogo da Meta (Facebook/Instagram Shop) — EDI-109. Não há
 * ID de anúncio externo: a Meta lê o feed `/api/feeds/meta` e usa o `_id` do
 * produto como identificador do item.
 */
export interface MetaCatalogoProduto {
  /** `true` = o produto entra no feed do catálogo. */
  publicar: boolean;
  /** Título chamativo próprio para Facebook/Instagram — ausente = usa `nome`. */
  titulo?: string;
  /** Descrição própria para Facebook/Instagram — ausente = usa `descricao`. */
  descricao?: string;
}

/**
 * Ajuste temporário de preços para um evento presencial que cobra comissão por
 * peça vendida (EDI-126). Guarda os preços de antes para restaurar depois do
 * evento; ausente = sem ajuste ativo (e só então um novo ajuste é aceito).
 */
export interface AjusteEvento {
  /** Comissão repassada, em percentual (1–90). Preço = anterior ÷ (1 − %), ,90 para cima. */
  percentual: number;
  /** Preço do site antes do ajuste, em centavos. */
  precoAnterior: number;
  /** Preços por canal antes do ajuste — ausente = nenhum canal tinha preço próprio. */
  precosCanaisAnteriores?: PrecosCanaisProduto;
  aplicadoEm: Date;
}

/** Máximo de variações de kit num produto (specs/041). */
export const MAXIMO_VARIACOES = 10;
/** Máximo de peças distintas numa variação de kit. */
export const MAXIMO_PECAS_VARIACAO = 30;
/** Tamanho máximo do nome de uma variação. */
export const LIMITE_NOME_VARIACAO = 60;

/** Peça (produto do catálogo) que compõe uma variação de kit. */
export interface PecaVariacao {
  produtoId: string;
  /** Inteiro de 1 a 999. */
  quantidade: number;
  /** Valores no momento em que a variação foi salva — exibidos se o produto for apagado. */
  ultimo: {
    nome: string;
    custoCentavos: number | null;
    /** Embalagem da peça, descontada do custo dela — ausente em variações salvas antes de EDI-141. */
    embalagemCentavos?: number | null;
  };
}

/**
 * Variação de kit de um produto (specs/041, EDI-138): ex. "Kit 3 peças",
 * "Kit Completo". Cada uma tem peças, preço, estoque e foto próprios — com
 * variações, `Produto.preco` é o menor preço e `Produto.estoque` a soma.
 */
export interface VariacaoKit {
  /** Identificador estável — não muda ao editar a variação. */
  id: string;
  nome: string;
  pecas: PecaVariacao[];
  /** Embalagem do kit inteiro, em centavos (as peças entram sem a embalagem delas). */
  embalagemCentavos: number;
  /** Preço do site em centavos — já é o preço final (com desconto). */
  preco: number;
  /** Preços de referência nos marketplaces (cadastrados manualmente lá). */
  precosCanais?: PrecosCanaisProduto;
  estoque: number;
  /** Uma das URLs de `Produto.fotos` — ausente ou removida = primeira foto. */
  foto?: string;
}

export interface Produto {
  _id?: ObjectId;
  nome: string;
  /** Identificador de URL, único dentro da categoria (/produtos/[categoria]/[slug]). */
  slug: string;
  /**
   * Título longo para a Shopee, até `LIMITE_TITULO_SHOPEE` caracteres — ausente
   * = não preenchido (EDI-158). O `nome` é limitado aos 60 do Mercado Livre, e
   * a Shopee aceita 120, então o título gerado para ela não cabia em lugar
   * nenhum. Opcional de propósito: produto salvo antes disto não tem a chave, e
   * continua funcionando sem migração nenhuma.
   */
  tituloShopee?: string;
  descricao: string;
  /** Preço de venda em centavos, para evitar erros de ponto flutuante. */
  preco: number;
  fotos: string[];
  estoque: number;
  categoria: string;
  integracoes?: IntegracoesCanal;
  /** Custo de produção específico deste produto — ausente = ainda não configurado (EDI-92). */
  custoProducao?: CustoProducao;
  /** Taxas de canal próprias deste produto — ausente/vazio = usa o padrão global (EDI-106). */
  taxasCanais?: TaxasCanaisProduto;
  /** Preço de venda próprio por canal — ausente/vazio = usa `preco` (o preço do site) também nesse canal (EDI-108). */
  precosCanais?: PrecosCanaisProduto;
  /** Dados de embalagem para cálculo de frete no Mercado Livre — ausente = ainda não configurado (EDI-96). */
  embalagemEnvio?: EmbalagemEnvio;
  /** Ficha técnica opcional do produto (dimensões, peso, material, itens inclusos) — ausente = não preenchida (EDI-90). */
  fichaTecnica?: FichaTecnicaProduto;
  /** Publicação no catálogo da Meta (Facebook/Instagram Shop) — ausente = não publicado (EDI-109). */
  metaCatalogo?: MetaCatalogoProduto;
  /** Ajuste de preços do evento em andamento — ausente = preços normais (EDI-126). */
  ajusteEvento?: AjusteEvento;
  /** Margens antigas (% sobre o custo) aguardando revisão — ausente = nada a revisar. */
  margensParaRevisar?: MargensParaRevisar;
  /**
   * Endereço do modelo 3D que origina a peça — a página do modelo (MakerWorld,
   * Printables…) ou o arquivo `.3mf` guardado no Drive. Só para administração:
   * não aparece na loja. Ausente = modelo próprio ou link não registrado.
   */
  linkModelo3d?: string;
  /**
   * Caminho do arquivo `.3mf` no computador da loja (ex.: `D:\3D\chaveiro.3mf`).
   * O admin abre a pasta pelo protocolo `voxelas://` (scripts/abrir-pasta-windows).
   * Só para administração. Ausente = não registrado.
   */
  caminhoArquivo3mf?: string;
  /** Kit que gerou este produto (specs/037) — produto de kit não pode ser componente de outro kit. */
  kitId?: string;
  /** Variações de kit (specs/041) — ausente/vazio = produto simples. */
  variacoes?: VariacaoKit[];
  /**
   * `false` = rascunho: o produto existe no admin mas não aparece na loja, na
   * home nem no feed da Meta. **Ausente = publicado**, para que os produtos
   * cadastrados antes deste campo continuem no ar sem migração; produtos novos
   * nascem com `false` e só vão ao ar depois da revisão.
   */
  publicado?: boolean;
  criadoEm: Date;
  atualizadoEm: Date;
}
