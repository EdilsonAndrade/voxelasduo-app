import { validarAnuncioPago } from "./anuncioPago";
import {
  LIMITE_DESCRICAO_META,
  LIMITE_TITULO_META,
  LIMITE_TITULO_SHOPEE,
} from "@/lib/models/produto";

export interface ProdutoPayload {
  nome?: unknown;
  /** Título longo para a Shopee (EDI-158) — opcional; vazio/ausente = não preenchido. */
  tituloShopee?: unknown;
  descricao?: unknown;
  preco?: unknown;
  estoque?: unknown;
  categoria?: unknown;
  fotos?: unknown;
  /** IDs do anúncio em cada canal externo (Tarefa 5) — opcional, sem anúncio ainda em nenhum canal por padrão. */
  integracoes?: unknown;
  /** Custo de produção (COGS) do produto (EDI-92) — opcional, produto pode ser salvo sem custo configurado. */
  custoProducao?: unknown;
  /** Peso/dimensões da embalagem para envio (EDI-96) — opcional, produto pode ser salvo sem esses dados configurados. */
  embalagemEnvio?: unknown;
  /** Ficha técnica opcional do produto (EDI-90) — opcional, produto pode ser salvo sem nenhum campo preenchido. */
  fichaTecnica?: unknown;
  /** Taxas de canal próprias do produto (EDI-106) — opcional; ausente/vazio = herda o padrão global. */
  taxasCanais?: unknown;
  /** Preços de venda próprios por canal (EDI-108) — opcional; ausente/vazio = usa `preco` (o preço do site) também nesse canal. */
  precosCanais?: unknown;
  /** Publicação no catálogo da Meta (EDI-109) — opcional; ausente = não publicado. */
  metaCatalogo?: unknown;
  /** Endereço do modelo 3D de origem (página do modelo ou arquivo `.3mf`) — opcional, só para administração. */
  linkModelo3d?: unknown;
  /** Caminho do arquivo `.3mf` no computador da loja — opcional, só para administração. */
  caminhoArquivo3mf?: unknown;
  /** `false` = rascunho, fora da loja; ausente num produto antigo = publicado. */
  publicado?: unknown;
}

/** Tamanho máximo do endereço do modelo 3D — folgado para links com parâmetros de rastreio. */
export const LIMITE_LINK_MODELO_3D = 500;

/**
 * Valida `linkModelo3d` quando presente: string http(s) dentro do limite.
 * String vazia é aceita — é como o formulário limpa o campo.
 */
function validarLinkModelo3d(valor: unknown): string | undefined {
  if (typeof valor !== "string") return "Endereço do modelo 3D inválido.";

  const link = valor.trim();
  if (link === "") return undefined;

  if (link.length > LIMITE_LINK_MODELO_3D) {
    return `O endereço do modelo 3D deve ter no máximo ${LIMITE_LINK_MODELO_3D} caracteres.`;
  }

  if (!/^https?:\/\/\S+$/.test(link)) {
    return "Informe um endereço começando com http:// ou https://.";
  }

  return undefined;
}

/** Tamanho máximo do caminho do arquivo `.3mf` no computador. */
export const LIMITE_CAMINHO_ARQUIVO_3MF = 500;

/**
 * Valida `caminhoArquivo3mf` quando presente: caminho absoluto do Windows
 * (`C:\...` ou rede `\\servidor\...`) dentro do limite. String vazia é aceita.
 */
function validarCaminhoArquivo3mf(valor: unknown): string | undefined {
  if (typeof valor !== "string") return "Caminho do arquivo inválido.";

  const caminho = valor.trim();
  if (caminho === "") return undefined;

  if (caminho.length > LIMITE_CAMINHO_ARQUIVO_3MF) {
    return `O caminho do arquivo deve ter no máximo ${LIMITE_CAMINHO_ARQUIVO_3MF} caracteres.`;
  }

  if (!/^([A-Za-z]:\\|\\\\[^\\]+\\)/.test(caminho) || /["<>|?*]/.test(caminho)) {
    return "Informe o caminho completo, como D:\\3D\\modelo.3mf.";
  }

  return undefined;
}

/** Campos monetários/numéricos obrigatórios de `custoProducao`, todos exigidos > 0 quando o objeto está presente (EDI-92). */
const CAMPOS_CUSTO_PRODUCAO_POSITIVOS = [
  "pesoPecaGramas",
  "tempoImpressaoHoras",
  "tempoMaoDeObraHoras",
  "precoCarreteCentavos",
  "pesoCarreteGramas",
  "precoImpressoraCentavos",
  "vidaUtilImpressoraHoras",
  "consumoEletricoKwh",
  "tarifaEnergiaCentavos",
  "valorHoraTrabalhoCentavos",
  "custoEmbalagemCentavos",
] as const;

function numeroFinito(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}

/**
 * Valida `custoProducao` quando presente no payload: todos os campos são
 * obrigatórios (data-model.md → "Validação"). Campos de peso/tempo/preço
 * devem ser > 0; `margemPerdaPercentual` pode ser 0 (sem perda) mas não
 * negativa.
 */
function validarCustoProducao(valor: unknown): string | undefined {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return "Formato de custo de produção inválido.";
  }

  const custo = valor as Record<string, unknown>;

  for (const campo of CAMPOS_CUSTO_PRODUCAO_POSITIVOS) {
    if (!numeroFinito(custo[campo]) || (custo[campo] as number) <= 0) {
      return `Informe um valor maior que zero para "${campo}".`;
    }
  }

  if (!numeroFinito(custo.margemPerdaPercentual) || (custo.margemPerdaPercentual as number) < 0) {
    return "A margem de perda não pode ser negativa.";
  }

  if (
    custo.taxaFalhaPercentual !== undefined &&
    (!numeroFinito(custo.taxaFalhaPercentual) ||
      custo.taxaFalhaPercentual < 0 ||
      custo.taxaFalhaPercentual >= 100)
  ) {
    return "A taxa de falha deve estar entre 0 e menos de 100%.";
  }

  if (
    custo.custoAcessoriosCentavos !== undefined &&
    (!numeroFinito(custo.custoAcessoriosCentavos) || (custo.custoAcessoriosCentavos as number) < 0)
  ) {
    return "O custo de acessórios não pode ser negativo.";
  }

  return undefined;
}

/**
 * Valida `taxasCanais` quando presente no payload (EDI-106): cada campo é
 * individualmente opcional; taxas em 0 ≤ x < 100, margens ≥ 0 e taxa fixa ≥ 0.
 */
function validarTaxasCanais(valor: unknown): string | undefined {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return "Formato de taxas dos canais inválido.";
  }

  const taxas = valor as Record<string, unknown>;

  for (const campo of ["shopeeTaxaPercentual", "siteTaxaPercentual"] as const) {
    if (taxas[campo] === undefined) continue;
    if (!numeroFinito(taxas[campo]) || (taxas[campo] as number) < 0 || (taxas[campo] as number) >= 100) {
      return `Informe um percentual entre 0 e menos de 100 para "${campo}".`;
    }
  }

  if (taxas.siteTaxaFixaCentavos !== undefined) {
    if (!numeroFinito(taxas.siteTaxaFixaCentavos) || taxas.siteTaxaFixaCentavos < 0) {
      return 'A taxa fixa do site próprio não pode ser negativa.';
    }
  }

  if (taxas.anuncio !== undefined) {
    const erro = validarAnuncioPago(taxas.anuncio);
    if (erro) return erro;
  }

  // Margens são % do preço de venda (lucro ÷ preço) — sempre menores que 100%.
  for (const campo of ["margemMinimaPercentual", "margemDesejadaPercentual"] as const) {
    if (taxas[campo] === undefined) continue;
    const valor = taxas[campo];
    if (!numeroFinito(valor) || (valor as number) < 0 || (valor as number) >= 100) {
      return `A margem é sobre o preço de venda: use um valor entre 0 e menos de 100% em "${campo}".`;
    }
  }

  return undefined;
}

/**
 * Valida `precosCanais` quando presente no payload (EDI-108): cada canal é
 * individualmente opcional; quando informado, mesma regra de `preco`
 * (inteiro positivo em centavos).
 */
function validarPrecosCanais(valor: unknown): string | undefined {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return "Formato de preços dos canais inválido.";
  }

  const precos = valor as Record<string, unknown>;

  for (const campo of ["mercadoLivre", "shopee"] as const) {
    if (precos[campo] === undefined) continue;
    const preco = precos[campo];
    if (typeof preco !== "number" || !Number.isInteger(preco) || preco <= 0) {
      return `Informe um preço maior que zero para "${campo}".`;
    }
  }

  return undefined;
}

/**
 * Valida `metaCatalogo` quando presente no payload (EDI-109): `publicar`
 * obrigatório; título e descrição próprios opcionais, dentro dos limites da Meta.
 */
function validarMetaCatalogo(valor: unknown): string | undefined {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return "Formato de publicação no Facebook inválido.";
  }

  const meta = valor as Record<string, unknown>;

  if (typeof meta.publicar !== "boolean") {
    return "Informe se o produto deve ser publicado no Facebook/Instagram.";
  }

  if (meta.titulo !== undefined) {
    if (typeof meta.titulo !== "string") return "Título para o Facebook inválido.";
    if (meta.titulo.trim().length > LIMITE_TITULO_META) {
      return `O título para o Facebook deve ter no máximo ${LIMITE_TITULO_META} caracteres.`;
    }
  }

  if (meta.descricao !== undefined) {
    if (typeof meta.descricao !== "string") return "Descrição para o Facebook inválida.";
    if (meta.descricao.trim().length > LIMITE_DESCRICAO_META) {
      return `A descrição para o Facebook deve ter no máximo ${LIMITE_DESCRICAO_META} caracteres.`;
    }
  }

  return undefined;
}

/** Campos obrigatórios de `embalagemEnvio`, todos exigidos > 0 quando o objeto está presente (EDI-96). */
const CAMPOS_EMBALAGEM_ENVIO = ["pesoGramas", "alturaCm", "larguraCm", "comprimentoCm"] as const;

/** Valida `embalagemEnvio` quando presente no payload: todos os campos são obrigatórios e devem ser > 0 (data-model.md → "Validação"). */
function validarEmbalagemEnvio(valor: unknown): string | undefined {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return "Formato de embalagem para envio inválido.";
  }

  const embalagem = valor as Record<string, unknown>;

  for (const campo of CAMPOS_EMBALAGEM_ENVIO) {
    if (!numeroFinito(embalagem[campo]) || (embalagem[campo] as number) <= 0) {
      return `Informe um valor maior que zero para "${campo}".`;
    }
  }

  return undefined;
}

/** Campos numéricos de `fichaTecnica`, cada um individualmente opcional e exigido > 0 só quando presente (EDI-90, distinto de `embalagemEnvio`, onde os 4 campos são exigidos em bloco). */
const CAMPOS_FICHA_TECNICA_NUMERICOS = [
  "alturaCm",
  "larguraCm",
  "comprimentoCm",
  "pesoGramas",
] as const;

/** Valida `fichaTecnica` quando presente no payload: todos os campos são individualmente opcionais (data-model.md → "Validação"). */
function validarFichaTecnica(valor: unknown): string | undefined {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return "Formato de ficha técnica inválido.";
  }

  const ficha = valor as Record<string, unknown>;

  for (const campo of CAMPOS_FICHA_TECNICA_NUMERICOS) {
    if (ficha[campo] === undefined) continue;
    if (!numeroFinito(ficha[campo]) || (ficha[campo] as number) <= 0) {
      return `Informe um valor maior que zero para "${campo}".`;
    }
  }

  if (ficha.material !== undefined && !textoValido(ficha.material)) {
    return "Informe um material válido, ou deixe o campo em branco.";
  }

  if (ficha.modelo !== undefined && !textoValido(ficha.modelo)) {
    return "Informe um modelo válido, ou deixe o campo em branco.";
  }

  if (ficha.corCabo !== undefined && !textoValido(ficha.corCabo)) {
    return "Informe uma cor de cabo válida, ou deixe o campo em branco.";
  }

  if (ficha.itensInclusos !== undefined) {
    const itens = ficha.itensInclusos;
    if (
      !Array.isArray(itens) ||
      !itens.every((item) => typeof item === "string" && item.trim().length > 0)
    ) {
      return "Os itens inclusos não podem estar vazios.";
    }
  }

  return undefined;
}

export type ErrosValidacao = Record<string, string>;

function textoValido(valor: unknown): valor is string {
  return typeof valor === "string" && valor.trim().length > 0;
}

/**
 * Valida o payload de criação/edição de produto.
 * `parcial: true` (edição via PATCH) só valida os campos presentes no payload.
 */
export function validarProduto(
  payload: ProdutoPayload,
  { parcial = false }: { parcial?: boolean } = {}
): ErrosValidacao {
  const erros: ErrosValidacao = {};
  const presente = (campo: keyof ProdutoPayload) =>
    !parcial || payload[campo] !== undefined;

  if (presente("nome") && !textoValido(payload.nome)) {
    erros.nome = "Informe o nome do produto.";
  }

  // Título da Shopee é opcional (EDI-158): só é checado quando vem preenchido,
  // e vazio é tão válido quanto ausente — é o estado de todo produto salvo antes
  // do campo existir.
  if (payload.tituloShopee !== undefined && payload.tituloShopee !== "") {
    if (typeof payload.tituloShopee !== "string") {
      erros.tituloShopee = "Título para a Shopee inválido.";
    } else if ([...payload.tituloShopee.trim()].length > LIMITE_TITULO_SHOPEE) {
      erros.tituloShopee =
        `O título para a Shopee deve ter no máximo ${LIMITE_TITULO_SHOPEE} caracteres.`;
    }
  }

  if (presente("descricao") && !textoValido(payload.descricao)) {
    erros.descricao = "Informe a descrição do produto.";
  }

  // Categoria opcional: vazia/ausente vai para "Diversos"; a existência do slug é checada na rota (EDI-123).
  if (payload.categoria !== undefined && typeof payload.categoria !== "string") {
    erros.categoria = "Categoria inválida.";
  }

  if (presente("preco")) {
    const preco = payload.preco;
    if (typeof preco !== "number" || !Number.isInteger(preco) || preco <= 0) {
      erros.preco = "O preço deve ser maior que zero.";
    }
  }

  if (presente("estoque")) {
    const estoque = payload.estoque;
    if (typeof estoque !== "number" || !Number.isInteger(estoque) || estoque < 0) {
      erros.estoque = "O estoque não pode ser negativo.";
    }
  }

  if (presente("integracoes") && payload.integracoes !== undefined) {
    const integracoes = payload.integracoes;
    if (typeof integracoes !== "object" || integracoes === null || Array.isArray(integracoes)) {
      erros.integracoes = "Formato de integrações inválido.";
    }
  }

  // Lista vazia é aceita aqui: rascunho pode ficar sem foto. Quem cobra a foto
  // é a rota, na hora de publicar (ver `faltaFotoParaPublicar`).
  if (presente("fotos")) {
    const fotos = payload.fotos;
    if (!Array.isArray(fotos) || !fotos.every((f) => typeof f === "string" && f.length > 0)) {
      erros.fotos = "Formato das fotos inválido.";
    }
  }

  if (payload.publicado !== undefined && typeof payload.publicado !== "boolean") {
    erros.publicado = "Informe se o produto está publicado.";
  }

  if (payload.linkModelo3d !== undefined) {
    const erro = validarLinkModelo3d(payload.linkModelo3d);
    if (erro) {
      erros.linkModelo3d = erro;
    }
  }

  if (payload.caminhoArquivo3mf !== undefined) {
    const erro = validarCaminhoArquivo3mf(payload.caminhoArquivo3mf);
    if (erro) {
      erros.caminhoArquivo3mf = erro;
    }
  }

  if (payload.custoProducao !== undefined) {
    const erro = validarCustoProducao(payload.custoProducao);
    if (erro) {
      erros.custoProducao = erro;
    }
  }

  if (payload.taxasCanais !== undefined) {
    const erro = validarTaxasCanais(payload.taxasCanais);
    if (erro) {
      erros.taxasCanais = erro;
    }
  }

  if (payload.precosCanais !== undefined) {
    const erro = validarPrecosCanais(payload.precosCanais);
    if (erro) {
      erros.precosCanais = erro;
    }
  }

  if (payload.metaCatalogo !== undefined) {
    const erro = validarMetaCatalogo(payload.metaCatalogo);
    if (erro) {
      erros.metaCatalogo = erro;
    }
  }

  if (payload.embalagemEnvio !== undefined) {
    const erro = validarEmbalagemEnvio(payload.embalagemEnvio);
    if (erro) {
      erros.embalagemEnvio = erro;
    }
  }

  if (payload.fichaTecnica !== undefined) {
    const erro = validarFichaTecnica(payload.fichaTecnica);
    if (erro) {
      erros.fichaTecnica = erro;
    }
  }

  return erros;
}
