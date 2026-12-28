/**
 * Estrutura do menu do painel admin.
 *
 * Antes a barra do topo tinha os 18 links soltos, que quebravam em três linhas
 * no desktop e viravam uma tira rolável no celular. Aqui eles ficam agrupados
 * em cinco grupos (dropdown no desktop, seção recolhível no celular) — as
 * rotas e os rótulos são exatamente os mesmos de antes, nada foi renomeado.
 *
 * O arquivo é só dados e funções puras de propósito: assim o teste garante que
 * nenhum link some, sem precisar renderizar React.
 */

export interface ItemMenuAdmin {
  /** Rótulo exibido, igual ao que já existia na barra. */
  rotulo: string;
  href: string;
}

export interface GrupoMenuAdmin {
  /** Usado em `id`/`aria-controls` e como chave de estado de aberto/fechado. */
  id: string;
  rotulo: string;
  itens: ItemMenuAdmin[];
}

export const GRUPOS_MENU_ADMIN: GrupoMenuAdmin[] = [
  {
    id: "catalogo",
    rotulo: "Catálogo",
    itens: [
      { rotulo: "Produtos", href: "/admin/produtos" },
      { rotulo: "Kits", href: "/admin/kits" },
      { rotulo: "Categorias", href: "/admin/categorias" },
      { rotulo: "Banners", href: "/admin/banners" },
    ],
  },
  {
    id: "vendas",
    rotulo: "Vendas",
    itens: [
      { rotulo: "Pedidos", href: "/admin/pedidos" },
      { rotulo: "Pedidos de evento", href: "/admin/evento" },
      { rotulo: "Links de pagamento", href: "/admin/links-pagamento" },
      { rotulo: "Controle de vendas", href: "/admin/controle-vendas" },
      { rotulo: "Atendimento", href: "/admin/atendimento" },
    ],
  },
  {
    id: "producao",
    rotulo: "Produção",
    itens: [
      { rotulo: "Produção", href: "/admin/producao" },
      { rotulo: "Tempo de Impressão", href: "/admin/tempo-impressao" },
      { rotulo: "Romaneios", href: "/admin/romaneios" },
    ],
  },
  {
    id: "financeiro",
    rotulo: "Financeiro",
    itens: [
      { rotulo: "Financeiro", href: "/admin/financeiro" },
      { rotulo: "Calculadora de preço", href: "/admin/produtos/calculadora" },
      { rotulo: "Taxas dos canais", href: "/admin/configuracoes" },
    ],
  },
  {
    id: "pesquisa",
    rotulo: "Pesquisa",
    itens: [
      { rotulo: "Produtos em alta", href: "/admin/tendencias" },
      { rotulo: "Pesquisa de nichos", href: "/admin/nichos" },
    ],
  },
];

/**
 * Fica fora dos grupos: continua solto à direita, junto do nome e do "Sair".
 * Como aponta para `/`, também não entra na marcação de página atual — `/` é
 * prefixo de tudo e deixaria o link sempre aceso.
 */
export const LINK_VER_SITE: ItemMenuAdmin = { rotulo: "Ver site ↗", href: "/" };

/**
 * Link do grupo que corresponde à página aberta, ou `null` fora do painel.
 *
 * Casa a rota exata ou um prefixo de segmento inteiro (`/admin/produtos` cobre
 * `/admin/produtos/123/editar`) e, havendo mais de um candidato, fica com o
 * mais específico: em `/admin/produtos/calculadora` acende "Calculadora de
 * preço", não "Produtos".
 */
export function itemAtivo(pathname: string | null | undefined): ItemMenuAdmin | null {
  if (!pathname) return null;

  let melhor: ItemMenuAdmin | null = null;
  for (const grupo of GRUPOS_MENU_ADMIN) {
    for (const item of grupo.itens) {
      const casa = pathname === item.href || pathname.startsWith(`${item.href}/`);
      if (casa && (!melhor || item.href.length > melhor.href.length)) melhor = item;
    }
  }
  return melhor;
}

/** Grupo que contém a página aberta, para destacar o botão/seção. */
export function grupoAtivo(pathname: string | null | undefined): GrupoMenuAdmin | null {
  const item = itemAtivo(pathname);
  if (!item) return null;
  return GRUPOS_MENU_ADMIN.find((grupo) => grupo.itens.includes(item)) ?? null;
}

/** Todos os links dos grupos, na ordem em que aparecem no menu. */
export function itensMenuAdmin(): ItemMenuAdmin[] {
  return GRUPOS_MENU_ADMIN.flatMap((grupo) => grupo.itens);
}
