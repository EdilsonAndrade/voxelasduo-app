"use client";

import { useEffect, useState } from "react";
import styles from "./baixarFotos.module.css";
import ImagemOtimizada from "@/components/ImagemOtimizada";
import { baixarFotosSelecionadas } from "@/lib/produtos/baixarFotos";
import { mensagemDoDownload } from "@/lib/salvarNoComputador";

/** O que foi salvo, para a frase do resultado. */
const PALAVRA = { uma: "foto", varias: "fotos" };

/** URL da foto com o parâmetro que faz o Blob responder como anexo. */
function urlDeDownload(foto: string): string {
  return `${foto}${foto.includes("?") ? "&" : "?"}download=1`;
}

/**
 * Botão da lista do admin que abre as fotos do produto em miniaturas grandes para
 * escolher o que baixar (para postar nas redes e montar o anúncio).
 *
 * As fotos vêm todas marcadas e o botão de baixo manda as marcadas para uma pasta do
 * computador de uma vez: é o que o vendedor faz para publicar no Shopee, que pede as
 * fotos arquivo por arquivo e não aceita apontar para o site. Cada miniatura também
 * continua tendo o seu link, para quando ele quer só a capa.
 */
export default function BaixarFotosProduto({ produtoNome, fotos }: { produtoNome: string; fotos: string[] }) {
  const [aberto, setAberto] = useState(false);
  const [baixadas, setBaixadas] = useState<Set<number>>(() => new Set());
  const [marcadas, setMarcadas] = useState<Set<number>>(() => new Set());
  const [salvando, setSalvando] = useState(false);
  const [recado, setRecado] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);

  useEffect(() => {
    if (!aberto) return;
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") setAberto(false);
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  if (fotos.length === 0) return null;

  /** Abrir começa do zero, com tudo marcado: o caminho comum é querer todas. */
  function abrir() {
    setMarcadas(new Set(fotos.map((_, indice) => indice)));
    setBaixadas(new Set());
    setRecado(null);
    setAvisos([]);
    setAberto(true);
  }

  function alternar(indice: number) {
    setMarcadas((atuais) => {
      const proximas = new Set(atuais);
      if (!proximas.delete(indice)) proximas.add(indice);
      return proximas;
    });
  }

  async function salvarNaPasta() {
    setSalvando(true);
    setRecado(null);
    setAvisos([]);

    try {
      const resultado = await baixarFotosSelecionadas(produtoNome, fotos, marcadas);
      setAvisos(resultado.falhas);
      setRecado(mensagemDoDownload(resultado, PALAVRA));
    } finally {
      setSalvando(false);
    }
  }

  const todasMarcadas = marcadas.size === fotos.length;

  return (
    <>
      <button
        type="button"
        className={styles.gatilho}
        onClick={abrir}
        title={`Baixar fotos de ${produtoNome}`}
        aria-label={`Baixar fotos de ${produtoNome} (${fotos.length})`}
      >
        <span aria-hidden="true">⬇</span>
        <span className={styles.contagem}>{fotos.length}</span>
      </button>

      {aberto && (
        <div className={styles.overlay} onClick={() => setAberto(false)}>
          <div
            className={styles.card}
            role="dialog"
            aria-modal="true"
            aria-label={`Fotos de ${produtoNome}`}
            onClick={(evento) => evento.stopPropagation()}
          >
            <div className={styles.topo}>
              <div>
                <h2 className={styles.titulo}>{produtoNome}</h2>
                <p className={styles.ajuda}>
                  Marque as fotos e salve todas numa pasta do computador, prontas para subir no
                  Shopee e no Mercado Livre. Ou baixe uma só pelo link da miniatura.
                </p>
              </div>
              <button type="button" className={styles.btnFechar} onClick={() => setAberto(false)}>
                Fechar
              </button>
            </div>

            <div className={styles.barra}>
              <button
                type="button"
                className={styles.btnMarcar}
                onClick={() =>
                  setMarcadas(todasMarcadas ? new Set() : new Set(fotos.map((_, i) => i)))
                }
              >
                {todasMarcadas ? "Desmarcar todas" : "Marcar todas"}
              </button>
              <span className={styles.contagemMarcadas}>
                {marcadas.size} de {fotos.length} marcadas
              </span>
            </div>

            <div className={styles.grade}>
              {fotos.map((foto, indice) => {
                const marcada = marcadas.has(indice);

                return (
                  <div
                    key={foto}
                    className={`${styles.item} ${marcada ? styles.itemMarcado : ""} ${
                      baixadas.has(indice) ? styles.itemBaixado : ""
                    }`}
                  >
                    <label className={styles.escolha}>
                      <input
                        type="checkbox"
                        checked={marcada}
                        onChange={() => alternar(indice)}
                        aria-label={`Marcar a foto ${indice + 1} de ${produtoNome}`}
                      />
                      <ImagemOtimizada
                        sizes="256px"
                        src={foto}
                        alt={`${produtoNome} — foto ${indice + 1}`}
                        loading="lazy"
                      />
                    </label>
                    <span className={styles.rodape}>
                      <span className={styles.ordem}>
                        {indice + 1}
                        {indice === 0 ? " · capa" : ""}
                      </span>
                      <a
                        href={urlDeDownload(foto)}
                        download
                        className={styles.acao}
                        onClick={() => setBaixadas((atual) => new Set(atual).add(indice))}
                      >
                        {baixadas.has(indice) ? "Baixada ✓" : "Baixar só esta"}
                      </a>
                    </span>
                  </div>
                );
              })}
            </div>

            <div className={styles.salvar}>
              <button
                type="button"
                className={styles.btnSalvar}
                onClick={() => void salvarNaPasta()}
                disabled={salvando || marcadas.size === 0}
              >
                {salvando
                  ? "Salvando…"
                  : `Salvar ${marcadas.size} ${
                      marcadas.size === 1 ? "foto marcada" : "fotos marcadas"
                    } numa pasta`}
              </button>
              {recado && (
                <p className={styles.recado} role="status">
                  {recado}
                </p>
              )}
              {avisos.length > 0 && (
                <ul className={styles.avisos}>
                  {avisos.map((aviso) => (
                    <li key={aviso}>{aviso}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
