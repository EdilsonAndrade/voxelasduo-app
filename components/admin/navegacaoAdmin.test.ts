import { describe, expect, it } from "vitest";
import {
  GRUPOS_MENU_ADMIN,
  LINK_VER_SITE,
  grupoAtivo,
  itemAtivo,
  itensMenuAdmin,
} from "./navegacaoAdmin";

/**
 * Os 18 links que a barra do painel tinha antes de virarem grupos, copiados do
 * `app/admin/(painel)/layout.tsx` anterior. O agrupamento não pode perder
 * nenhum deles nem renomear rótulo ou rota.
 */
const LINKS_ANTIGOS: { rotulo: string; href: string }[] = [
  { rotulo: "Produtos", href: "/admin/produtos" },
  { rotulo: "Calculadora de preço", href: "/admin/produtos/calculadora" },
  { rotulo: "Kits", href: "/admin/kits" },
  { rotulo: "Categorias", href: "/admin/categorias" },
  { rotulo: "Banners", href: "/admin/banners" },
  { rotulo: "Pedidos", href: "/admin/pedidos" },
  { rotulo: "Links de pagamento", href: "/admin/links-pagamento" },
  { rotulo: "Pedidos de evento", href: "/admin/evento" },
  { rotulo: "Produção", href: "/admin/producao" },
  { rotulo: "Tempo de Impressão", href: "/admin/tempo-impressao" },
  { rotulo: "Controle de vendas", href: "/admin/controle-vendas" },
  { rotulo: "Financeiro", href: "/admin/financeiro" },
  { rotulo: "Romaneios", href: "/admin/romaneios" },
  { rotulo: "Atendimento", href: "/admin/atendimento" },
  { rotulo: "Produtos em alta", href: "/admin/tendencias" },
  { rotulo: "Pesquisa de nichos", href: "/admin/nichos" },
  { rotulo: "Taxas dos canais", href: "/admin/configuracoes" },
  { rotulo: "Ver site ↗", href: "/" },
];

/** Tudo que o menu novo oferece: os grupos mais o "Ver site ↗" solto. */
const linksNovos = [...itensMenuAdmin(), LINK_VER_SITE];

describe("menu do painel admin", () => {
  it.each(LINKS_ANTIGOS)("mantém o link $rotulo ($href)", ({ rotulo, href }) => {
    expect(linksNovos).toContainEqual({ rotulo, href });
  });

  it("não perde nem inventa links", () => {
    expect(linksNovos).toHaveLength(LINKS_ANTIGOS.length);
    expect([...linksNovos].sort((a, b) => a.href.localeCompare(b.href))).toEqual(
      [...LINKS_ANTIGOS].sort((a, b) => a.href.localeCompare(b.href)),
    );
  });

  it("não repete a mesma rota em dois grupos", () => {
    const rotas = itensMenuAdmin().map((item) => item.href);
    expect(new Set(rotas).size).toBe(rotas.length);
  });

  it("tem os cinco grupos combinados, na ordem", () => {
    expect(GRUPOS_MENU_ADMIN.map((grupo) => grupo.rotulo)).toEqual([
      "Catálogo",
      "Vendas",
      "Produção",
      "Financeiro",
      "Pesquisa",
    ]);
  });
});

describe("destaque da página atual", () => {
  it("acende o link e o grupo da rota exata", () => {
    expect(itemAtivo("/admin/romaneios")?.rotulo).toBe("Romaneios");
    expect(grupoAtivo("/admin/romaneios")?.rotulo).toBe("Produção");
  });

  it("acende o link da seção em sub-rotas", () => {
    expect(itemAtivo("/admin/produtos/123/editar")?.rotulo).toBe("Produtos");
    expect(grupoAtivo("/admin/produtos/123/editar")?.rotulo).toBe("Catálogo");
  });

  it("prefere a rota mais específica", () => {
    // `/admin/produtos` também casa por prefixo, mas quem acende é a calculadora.
    expect(itemAtivo("/admin/produtos/calculadora")?.rotulo).toBe("Calculadora de preço");
    expect(grupoAtivo("/admin/produtos/calculadora")?.rotulo).toBe("Financeiro");
  });

  it("não acende nada fora das rotas do menu", () => {
    expect(itemAtivo("/")).toBeNull();
    expect(itemAtivo("/admin/login")).toBeNull();
    expect(grupoAtivo(null)).toBeNull();
  });

  it("não confunde rotas que começam igual", () => {
    expect(itemAtivo("/admin/produtos-alta")).toBeNull();
    expect(itemAtivo("/admin/pedidos")?.rotulo).toBe("Pedidos");
  });
});
