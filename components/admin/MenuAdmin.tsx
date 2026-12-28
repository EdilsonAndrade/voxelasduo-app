"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import SairButton from "./SairButton";
import styles from "./admin.module.css";
import {
  GRUPOS_MENU_ADMIN,
  LINK_VER_SITE,
  grupoAtivo,
  itemAtivo,
  type GrupoMenuAdmin,
} from "./navegacaoAdmin";

/**
 * Barra de navegação do painel.
 *
 * No desktop é uma linha só: cada grupo é um botão que abre um dropdown no
 * clique e fecha no clique fora, no Escape ou ao trocar de página. No celular
 * os grupos ficam num painel que abre pelo botão ☰, cada um como uma seção
 * recolhível — a do grupo da página atual já vem aberta.
 *
 * A marca fica à esquerda e "Ver site ↗" + nome + "Sair" à direita, como antes.
 */
export default function MenuAdmin({ nomeUsuario }: { nomeUsuario?: string | null }) {
  const pathname = usePathname();
  const [grupoAberto, setGrupoAberto] = useState<string | null>(null);
  const [gavetaAberta, setGavetaAberta] = useState(false);
  const [secoesAbertas, setSecoesAbertas] = useState<string[]>([]);
  const navRef = useRef<HTMLElement>(null);

  const ativo = itemAtivo(pathname);
  const grupoDaPagina = grupoAtivo(pathname);

  // Trocar de página fecha tudo — senão o dropdown fica aberto por cima da
  // tela nova depois de clicar num link.
  useEffect(() => {
    setGrupoAberto(null);
    setGavetaAberta(false);
  }, [pathname]);

  useEffect(() => {
    if (!grupoAberto && !gavetaAberta) return;
    function fora(evento: MouseEvent) {
      if (!navRef.current?.contains(evento.target as Node)) {
        setGrupoAberto(null);
        setGavetaAberta(false);
      }
    }
    function tecla(evento: KeyboardEvent) {
      if (evento.key !== "Escape") return;
      setGrupoAberto(null);
      setGavetaAberta(false);
    }
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [grupoAberto, gavetaAberta]);

  function alternarGrupo(id: string) {
    setGrupoAberto((atual) => (atual === id ? null : id));
  }

  function abrirOuFecharGaveta() {
    setGavetaAberta((aberta) => {
      // Ao abrir, já deixa expandido o grupo da página atual.
      if (!aberta) setSecoesAbertas(grupoDaPagina ? [grupoDaPagina.id] : []);
      return !aberta;
    });
  }

  function alternarSecao(id: string) {
    setSecoesAbertas((atuais) =>
      atuais.includes(id) ? atuais.filter((outro) => outro !== id) : [...atuais, id],
    );
  }

  const itensDoGrupo = (grupo: GrupoMenuAdmin, dentroDaGaveta: boolean) =>
    grupo.itens.map((item) => (
      <li key={item.href}>
        <Link
          href={item.href}
          role="menuitem"
          className={`${dentroDaGaveta ? styles.menuAdminItemGaveta : styles.menuAdminItem} ${
            ativo?.href === item.href ? styles.menuAdminItemAtivo : ""
          }`}
          aria-current={ativo?.href === item.href ? "page" : undefined}
        >
          {item.rotulo}
        </Link>
      </li>
    ));

  return (
    <nav ref={navRef} className={styles.menuAdmin} aria-label="Painel">
      <button
        type="button"
        className={styles.menuAdminHamburguer}
        aria-expanded={gavetaAberta}
        aria-controls="menu-admin-gaveta"
        aria-label={gavetaAberta ? "Fechar menu" : "Abrir menu"}
        onClick={abrirOuFecharGaveta}
      >
        <span aria-hidden="true">{gavetaAberta ? "✕" : "☰"}</span>
      </button>

      <span className={styles.topoAdminMarca}>Voxelas Duo · painel</span>

      {/* Desktop: uma linha com um dropdown por grupo. */}
      <ul className={styles.menuAdminGrupos}>
        {GRUPOS_MENU_ADMIN.map((grupo) => {
          const aberto = grupoAberto === grupo.id;
          return (
            <li key={grupo.id} className={styles.menuAdminGrupo}>
              <button
                type="button"
                className={`${styles.menuAdminGatilho} ${
                  grupoDaPagina?.id === grupo.id ? styles.menuAdminGatilhoAtivo : ""
                }`}
                aria-haspopup="true"
                aria-expanded={aberto}
                aria-controls={`menu-admin-${grupo.id}`}
                onClick={() => alternarGrupo(grupo.id)}
              >
                {grupo.rotulo}
                <span className={styles.menuAdminSeta} aria-hidden="true">
                  ▾
                </span>
              </button>
              {aberto && (
                <ul id={`menu-admin-${grupo.id}`} role="menu" className={styles.menuAdminPainel}>
                  {itensDoGrupo(grupo, false)}
                </ul>
              )}
            </li>
          );
        })}
      </ul>

      <div className={styles.topoAdminUsuario}>
        <Link href={LINK_VER_SITE.href} className={styles.menuAdminVerSite}>
          {LINK_VER_SITE.rotulo}
        </Link>
        {nomeUsuario && <span className={styles.menuAdminNome}>{nomeUsuario}</span>}
        <SairButton />
      </div>

      {/* Celular: painel com os grupos como seções recolhíveis. */}
      <div
        id="menu-admin-gaveta"
        className={`${styles.menuAdminGaveta} ${gavetaAberta ? styles.menuAdminGavetaAberta : ""}`}
        hidden={!gavetaAberta}
      >
        <ul className={styles.menuAdminSecoes}>
          {GRUPOS_MENU_ADMIN.map((grupo) => {
            const aberta = secoesAbertas.includes(grupo.id);
            return (
              <li key={grupo.id}>
                <button
                  type="button"
                  className={`${styles.menuAdminSecaoGatilho} ${
                    grupoDaPagina?.id === grupo.id ? styles.menuAdminSecaoGatilhoAtivo : ""
                  }`}
                  aria-expanded={aberta}
                  aria-controls={`menu-admin-secao-${grupo.id}`}
                  onClick={() => alternarSecao(grupo.id)}
                >
                  {grupo.rotulo}
                  <span className={styles.menuAdminSeta} aria-hidden="true">
                    {aberta ? "▾" : "▸"}
                  </span>
                </button>
                <ul
                  id={`menu-admin-secao-${grupo.id}`}
                  role="menu"
                  className={styles.menuAdminSecaoItens}
                  hidden={!aberta}
                >
                  {itensDoGrupo(grupo, true)}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
