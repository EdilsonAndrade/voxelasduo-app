import { ObjectId } from "mongodb";
import getMongoClient, { DB_NAME } from "@/lib/db/mongodb";
import { criarGarantiaDeIndices } from "@/lib/db/indices";
import { removerProdutoDeTodosCarrosseis } from "@/lib/home/repository";
import {
  registrarRedirecionamentoProduto,
  removerRedirecionamentosDoProduto,
} from "@/lib/categorias/redirecionamentos";
import { PRODUTOS_COLLECTION, type PrecosCanaisProduto, type Produto } from "@/lib/models/produto";
import { excluirPlanoDoProduto } from "@/lib/producao/planosImpressaoRepository";
import { FILTRO_PUBLICADO } from "./publicacao";

const garantirIndices = criarGarantiaDeIndices();

async function colecaoProdutos() {
  const client = await getMongoClient();
  const colecao = client.db(DB_NAME).collection<Produto>(PRODUTOS_COLLECTION);

  // Garante os índices uma única vez por instância (idempotente no MongoDB).
  await garantirIndices(() =>
    Promise.all([
      colecao.createIndex({ categoria: 1, slug: 1 }, { unique: true }),
      colecao.createIndex({ categoria: 1 }),
    ])
  );

  return colecao;
}

export interface FiltroListagem {
  q?: string;
  categoria?: string;
  /** `true` = só o que está no ar (a loja); o admin lista tudo, inclusive rascunhos. */
  somentePublicados?: boolean;
}

function escapeRegex(valor: string): string {
  return valor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listarProdutos(filtro: FiltroListagem = {}) {
  const colecao = await colecaoProdutos();
  const query: Record<string, unknown> = {};

  if (filtro.categoria) {
    query.categoria = filtro.categoria;
  }

  if (filtro.somentePublicados) {
    Object.assign(query, FILTRO_PUBLICADO);
  }

  if (filtro.q) {
    const termo = escapeRegex(filtro.q.trim());
    query.$or = [
      { nome: { $regex: termo, $options: "i" } },
      { descricao: { $regex: termo, $options: "i" } },
    ];
  }

  return colecao.find(query).sort({ criadoEm: -1 }).toArray();
}

/** Só os nomes do catálogo, em ordem alfabética — sugestões do item no app de pedidos de evento. */
export async function listarNomesProdutos(): Promise<string[]> {
  const colecao = await colecaoProdutos();
  const nomes = await colecao.distinct("nome");
  return nomes
    .filter((nome): nome is string => typeof nome === "string" && nome.trim() !== "")
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export async function buscarProdutoPorId(id: string): Promise<Produto | null> {
  if (!ObjectId.isValid(id)) return null;
  const colecao = await colecaoProdutos();
  return colecao.findOne({ _id: new ObjectId(id) });
}

/** Busca reversa anúncio → produto, usada pelo webhook de pedidos do Mercado Livre (Tarefa 7/EDI-80). */
/** Busca vários produtos de uma vez (carrosséis da home, EDI-114) — ids inexistentes são simplesmente ignorados. */
export async function listarProdutosPorIds(ids: ObjectId[]): Promise<Produto[]> {
  if (ids.length === 0) return [];
  const colecao = await colecaoProdutos();
  return colecao.find({ _id: { $in: ids } }).toArray();
}

export async function buscarProdutoPorMercadoLivreId(itemId: string): Promise<Produto | null> {
  const colecao = await colecaoProdutos();
  return colecao.findOne({ "integracoes.mercadoLivreId": itemId });
}

/** Produtos com anúncio em pelo menos um canal externo, usada pelo job de importação de avaliações (Tarefa 11/EDI-85). */
export async function listarProdutosComIntegracaoExterna(): Promise<Produto[]> {
  const colecao = await colecaoProdutos();
  return colecao
    .find({
      $or: [
        { "integracoes.mercadoLivreId": { $exists: true } },
        { "integracoes.shopeeItemId": { $exists: true } },
      ],
    })
    .toArray();
}

/** Produtos marcados para o catálogo da Meta (Facebook/Instagram Shop), usada pelo feed `/api/feeds/meta` (EDI-109). */
export async function listarProdutosPublicadosMeta(): Promise<Produto[]> {
  const colecao = await colecaoProdutos();
  return colecao
    .find({ "metaCatalogo.publicar": true, ...FILTRO_PUBLICADO })
    .sort({ criadoEm: -1 })
    .toArray();
}

export async function buscarProdutoPorCategoriaESlug(
  categoria: string,
  slug: string
): Promise<Produto | null> {
  const colecao = await colecaoProdutos();
  return colecao.findOne({ categoria, slug });
}

export async function slugDisponivel(
  categoria: string,
  slug: string,
  ignorarId?: string
): Promise<boolean> {
  const colecao = await colecaoProdutos();
  const query: Record<string, unknown> = { categoria, slug };
  if (ignorarId && ObjectId.isValid(ignorarId)) {
    query._id = { $ne: new ObjectId(ignorarId) };
  }
  const existente = await colecao.findOne(query);
  return existente === null;
}

/** Slug disponível na categoria: o próprio `slugBase` ou ele com sufixo curto, mesmo critério usado na criação do produto. */
export async function slugLivreNaCategoria(
  categoria: string,
  slugBase: string,
  ignorarId?: string
): Promise<string> {
  if (await slugDisponivel(categoria, slugBase, ignorarId)) return slugBase;
  return `${slugBase}-${Date.now().toString(36)}`;
}

/**
 * Muda a categoria (e o slug, quando `novoSlugBase` é informado) de um
 * produto, resolvendo conflito de slug no destino e registrando o endereço
 * antigo para redirecionar ao novo (EDI-123). Retorna o produto atualizado.
 */
export async function moverProdutoDeCategoria(
  produto: Produto,
  novaCategoria: string,
  novoSlugBase: string = produto.slug
): Promise<Produto | null> {
  if (novaCategoria === produto.categoria && novoSlugBase === produto.slug) return produto;

  const id = produto._id!.toString();
  const slug = await slugLivreNaCategoria(novaCategoria, novoSlugBase, id);
  const atualizado = await atualizarProduto(id, { categoria: novaCategoria, slug });
  if (atualizado) {
    await registrarRedirecionamentoProduto(
      { categoria: produto.categoria, slug: produto.slug },
      { categoria: novaCategoria, slug },
      produto._id!
    );
  }
  return atualizado;
}

export type NovoProduto = Omit<Produto, "_id" | "criadoEm" | "atualizadoEm">;

export async function criarProduto(dados: NovoProduto): Promise<Produto> {
  const colecao = await colecaoProdutos();
  const agora = new Date();
  const produto: Produto = { ...dados, criadoEm: agora, atualizadoEm: agora };
  const resultado = await colecao.insertOne(produto);
  return { ...produto, _id: resultado.insertedId };
}

export type AtualizacaoProduto = Partial<Omit<Produto, "_id" | "criadoEm" | "atualizadoEm">>;

/**
 * Campo com valor `undefined` sai do documento em vez de virar `null`.
 *
 * Importa para campo opcional que o vendedor pode esvaziar (EDI-158, LT-3): sem
 * isto, limpar o título da Shopee gravaria `null`, e "ausente = não preenchido"
 * passaria a conviver com um segundo jeito de dizer a mesma coisa. Quem lê
 * depois teria de checar os dois.
 */
export async function atualizarProduto(
  id: string,
  dados: AtualizacaoProduto
): Promise<Produto | null> {
  if (!ObjectId.isValid(id)) return null;
  const colecao = await colecaoProdutos();

  const definidos: Record<string, unknown> = {};
  const aRemover: Record<string, "" > = {};
  for (const [campo, valor] of Object.entries(dados)) {
    if (valor === undefined) aRemover[campo] = "";
    else definidos[campo] = valor;
  }

  const resultado = await colecao.findOneAndUpdate(
    { _id: new ObjectId(id) },
    {
      $set: { ...definidos, atualizadoEm: new Date() },
      ...(Object.keys(aRemover).length > 0 ? { $unset: aRemover } : {}),
    },
    { returnDocument: "after" }
  );
  return resultado ?? null;
}

/**
 * Grava o ajuste do evento (EDI-126) guardando os preços atuais em
 * `ajusteEvento`, numa única operação: o filtro só casa produto **sem** ajuste
 * ativo, então dois ajustes nunca se somam. `null` = produto inexistente ou já
 * ajustado (o chamador distingue com `buscarProdutoPorId`).
 */
export async function aplicarAjusteEvento(
  id: string,
  ajuste: { percentual: number; preco: number; precosCanais: PrecosCanaisProduto }
): Promise<Produto | null> {
  if (!ObjectId.isValid(id)) return null;
  const colecao = await colecaoProdutos();
  const agora = new Date();
  const resultado = await colecao.findOneAndUpdate(
    { _id: new ObjectId(id), ajusteEvento: { $exists: false } },
    [
      {
        // No mesmo estágio, "$preco"/"$precosCanais" ainda são os valores de antes.
        $set: {
          ajusteEvento: {
            percentual: ajuste.percentual,
            precoAnterior: "$preco",
            precosCanaisAnteriores: "$precosCanais",
            aplicadoEm: agora,
          },
          preco: ajuste.preco,
          precosCanais: { $literal: ajuste.precosCanais },
          atualizadoEm: agora,
        },
      },
    ],
    { returnDocument: "after" }
  );
  return resultado ?? null;
}

/**
 * Restaura os preços guardados no ajuste do evento e encerra o ajuste
 * (EDI-126). `null` = produto inexistente ou sem ajuste ativo.
 */
export async function restaurarAjusteEvento(id: string): Promise<Produto | null> {
  if (!ObjectId.isValid(id)) return null;
  const colecao = await colecaoProdutos();
  const resultado = await colecao.findOneAndUpdate(
    { _id: new ObjectId(id), ajusteEvento: { $exists: true } },
    [
      {
        $set: {
          preco: "$ajusteEvento.precoAnterior",
          precosCanais: { $ifNull: ["$ajusteEvento.precosCanaisAnteriores", {}] },
          atualizadoEm: new Date(),
        },
      },
      { $unset: "ajusteEvento" },
    ],
    { returnDocument: "after" }
  );
  return resultado ?? null;
}

/** Produtos com margens antigas (% sobre o custo) aguardando revisão (spec 034), por nome. */
export async function listarMargensParaRevisar(): Promise<Produto[]> {
  const colecao = await colecaoProdutos();
  return colecao.find({ margensParaRevisar: { $exists: true } }).sort({ nome: 1 }).toArray();
}

/** "Marcar revisado": tira o produto da lista de margens para revisar. `false` = produto inexistente. */
export async function removerMargensParaRevisar(id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const colecao = await colecaoProdutos();
  const resultado = await colecao.updateOne({ _id: new ObjectId(id) }, { $unset: { margensParaRevisar: "" } });
  return resultado.matchedCount > 0;
}

export async function removerProduto(id: string): Promise<Produto | null> {
  if (!ObjectId.isValid(id)) return null;
  const colecao = await colecaoProdutos();
  const resultado = await colecao.findOneAndDelete({ _id: new ObjectId(id) });
  // Sem isso o id ficaria órfão nos carrosséis da home (EDI-114) e nos redirecionamentos (EDI-123).
  if (resultado) {
    await Promise.all([
      removerProdutoDeTodosCarrosseis(resultado._id),
      removerRedirecionamentosDoProduto(resultado._id),
      excluirPlanoDoProduto(resultado._id.toString()),
    ]);
  }
  return resultado ?? null;
}

/**
 * Soma `quantidade` ao estoque — entrada de produção (EDI-127). Separada de
 * `abaterEstoqueAtomico` porque a entrada não tem condição de suficiência: a
 * idempotência de quem chama é garantida no saldo da impressão, não aqui.
 */
export async function incrementarEstoque(
  id: string,
  quantidade: number
): Promise<Produto | null> {
  if (!ObjectId.isValid(id)) return null;

  const colecao = await colecaoProdutos();
  return colecao.findOneAndUpdate(
    { _id: new ObjectId(id) },
    { $inc: { estoque: quantidade }, $set: { atualizadoEm: new Date() } },
    { returnDocument: "after" }
  );
}

/**
 * Sobe o estoque até `minimo` — nunca desce. Devolve o produto só quando o
 * estoque mudou (controle de vendas: produção lançada maior que o estoque).
 */
export async function elevarEstoque(id: string, minimo: number): Promise<Produto | null> {
  if (!ObjectId.isValid(id)) return null;

  const colecao = await colecaoProdutos();
  return colecao.findOneAndUpdate(
    { _id: new ObjectId(id), estoque: { $lt: minimo } },
    { $set: { estoque: minimo, atualizadoEm: new Date() } },
    { returnDocument: "after" }
  );
}

/**
 * Tira até `quantidade` do estoque sem deixar negativo — a venda manual já
 * aconteceu e não pode ser recusada por falta de estoque. Devolve quanto saiu
 * de fato (o que precisa voltar se a venda for desfeita); `null` = produto não existe.
 */
export async function reduzirEstoqueAteZero(id: string, quantidade: number): Promise<number | null> {
  if (!ObjectId.isValid(id)) return null;

  const colecao = await colecaoProdutos();
  const antes = await colecao.findOneAndUpdate(
    { _id: new ObjectId(id) },
    [
      {
        $set: {
          estoque: { $max: [0, { $subtract: ["$estoque", quantidade] }] },
          atualizadoEm: new Date(),
        },
      },
    ],
    { returnDocument: "before" }
  );
  if (!antes) return null;
  return Math.min(Math.max(antes.estoque, 0), quantidade);
}

export interface ResultadoAbatimentoEstoque {
  sucesso: boolean;
  motivoFalha?: "estoque_insuficiente" | "produto_removido";
  produto?: Produto;
}

/**
 * Abate `quantidade` do estoque de forma atômica: `$inc` só é aplicado se
 * `estoque >= quantidade` no momento exato da operação — resolve corrida
 * entre vendas simultâneas do mesmo produto sem transação multi-documento
 * (research.md #2, Tarefa 5).
 */
export async function abaterEstoqueAtomico(
  id: string,
  quantidade: number
): Promise<ResultadoAbatimentoEstoque> {
  if (!ObjectId.isValid(id)) return { sucesso: false, motivoFalha: "produto_removido" };

  const colecao = await colecaoProdutos();
  const objectId = new ObjectId(id);

  const resultado = await colecao.findOneAndUpdate(
    { _id: objectId, estoque: { $gte: quantidade } },
    { $inc: { estoque: -quantidade }, $set: { atualizadoEm: new Date() } },
    { returnDocument: "after" }
  );

  if (resultado) {
    return { sucesso: true, produto: resultado };
  }

  const existente = await colecao.findOne({ _id: objectId });
  return {
    sucesso: false,
    motivoFalha: existente ? "estoque_insuficiente" : "produto_removido",
  };
}
