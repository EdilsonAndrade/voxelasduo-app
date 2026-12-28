import { randomBytes, randomUUID } from "node:crypto";

import bcrypt from "bcryptjs";
import { MongoClient, ObjectId } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";

import { CATEGORIAS_COLLECTION, SLUG_CATEGORIA_PADRAO } from "../lib/models/categoria";
import { PRODUTOS_COLLECTION } from "../lib/models/produto";
import { USUARIOS_COLLECTION } from "../lib/models/usuario";

/**
 * Banco de ponta a ponta do painel de conteúdo com IA (EDI-158).
 *
 * ## A regra que este arquivo existe para cumprir
 *
 * **Os testes nunca falam com o Atlas.** Dois dos casos salvam produto de
 * verdade (T065, T066), e o banco configurado em `.env.local` é o da loja. Em
 * vez de pedir um banco de teste a alguém, este setup sobe um MongoDB em
 * memória, semeia nele o mínimo que as telas precisam, e o derruba no fim.
 *
 * ## Como a URI chega ao Next
 *
 * `globalSetup` roda no processo do runner, e tanto os servidores de
 * desenvolvimento quanto os workers são iniciados **depois** dele — por isso os
 * `webServer` estão declarados por projeto em `playwright.config.ts`, e não no
 * topo: os do topo sobem antes do `globalSetup` (ordem conferida em
 * `createGlobalSetupTasks`, no runner do Playwright 1.66). Mexer em
 * `process.env` aqui, então, alcança os dois.
 *
 * O `.env.local` do repositório não desfaz isso: `@next/env` só preenche uma
 * variável que ainda **não** esteja em `process.env`
 * (`typeof p[t] === "undefined"`, em `processEnv`). A variável que sai daqui
 * vence a do arquivo. A asserção no fim confere o resultado em vez de confiar.
 */

const ID_PRODUTO_SEM_TITULO_LONGO = new ObjectId("000000000000000000000158");

export const PRODUTO_SEM_TITULO_LONGO = ID_PRODUTO_SEM_TITULO_LONGO.toString();

async function semear(uri: string, email: string, senha: string): Promise<void> {
  const cliente = new MongoClient(uri);

  try {
    await cliente.connect();
    const bd = cliente.db("voxelasduo"); // o mesmo DB_NAME de lib/db/mongodb.ts
    const agora = new Date();

    // O administrador que entra no painel. Senha gerada por execução: nunca há
    // credencial de teste no repositório nem no histórico.
    await bd.collection(USUARIOS_COLLECTION).insertOne({
      email,
      senhaHash: await bcrypt.hash(senha, 10),
      nome: "Administradora de teste",
      criadoEm: agora,
      atualizadoEm: agora,
    });

    // O formulário de produto monta o seletor de categoria a partir do banco.
    await bd.collection(CATEGORIAS_COLLECTION).insertOne({
      nome: "Diversos",
      slug: SLUG_CATEGORIA_PADRAO,
      ordem: 0,
      padrao: true,
      aliases: [],
      criadoEm: agora,
      atualizadoEm: agora,
    });

    // Produto gravado como antes desta feature: sem a chave `tituloShopee`. É o
    // caso que prova FR-034 — produto antigo continua abrindo e salvando sem
    // migração (T066).
    await bd.collection(PRODUTOS_COLLECTION).insertOne({
      _id: ID_PRODUTO_SEM_TITULO_LONGO,
      nome: "Produto anterior ao titulo Shopee",
      slug: "produto-anterior-ao-titulo-shopee",
      descricao: "Cadastrado antes de EDI-158, sem o campo novo.",
      preco: 4990,
      estoque: 3,
      categoria: SLUG_CATEGORIA_PADRAO,
      fotos: [],
      publicado: false,
      criadoEm: agora,
      atualizadoEm: agora,
    });
  } finally {
    await cliente.close();
  }
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  // 10 s (o padrão) não bastam nesta máquina: o mongod leva mais que isso para
  // chegar ao "waiting for connections" na primeira subida do dia.
  const servidor = await MongoMemoryServer.create({ instance: { launchTimeout: 120_000 } });
  const uri = servidor.getUri();

  if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)[:/]/.test(uri)) {
    await servidor.stop();
    throw new Error(`o banco em memória devolveu uma URI inesperada: ${uri}`);
  }

  const email = `e2e-${randomUUID()}@exemplo.invalid`;
  const senha = randomBytes(18).toString("base64url");

  await semear(uri, email, senha);

  process.env.MONGODB_URI = uri;
  // `lib/db/mongodb.ts` hoje só lê MONGODB_URI, mas as credenciais do Atlas
  // ficam no mesmo `.env.local`; tirá-las do ambiente dos testes garante que
  // nenhum código futuro as reaproveite para chegar lá.
  delete process.env.MONGODB_USERNAME;
  delete process.env.MONGODB_PASSWORD;
  process.env.E2E_ADMIN_EMAIL = email;
  process.env.E2E_ADMIN_SENHA = senha;
  process.env.E2E_PRODUTO_SEM_TITULO_LONGO = PRODUTO_SEM_TITULO_LONGO;

  console.log(`[e2e] MongoDB em memória em ${uri} (o Atlas não é tocado)`);

  return async () => {
    await servidor.stop();
  };
}
