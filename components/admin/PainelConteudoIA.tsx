"use client";

/**
 * Painel "Gerar com IA" do formulário de produto (EDI-158).
 *
 * Folha de fundo no celular, painel lateral no desktop — nessa ordem de
 * prioridade, porque o vendedor trabalha do celular na maior parte do tempo.
 *
 * O painel não sabe se está falando com o serviço ou com o dublê: recebe um
 * `cliente` pronto (FR-010). Também não sabe as regras — quem as tem são
 * `fotos.ts`, `titulos.ts`, `prepararFotos.ts` e `estadoExecucao.ts`, cada um
 * com os seus testes. Aqui fica só o desenho e a ligação entre eles.
 */

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import {
  aplicarAoFormulario,
  camposQueSeraoSobrescritos,
  type CamposPreenchiveis,
} from "@/lib/conteudoProduto/aplicarAoFormulario";
import { FalhaConteudoProduto } from "@/lib/conteudoProduto/cliente";
import { CENARIOS, ROTULO_CENARIO, type CenarioDuble } from "@/lib/conteudoProduto/clienteFalso";
import {
  ESTADO_INICIAL,
  emAndamento,
  podeAplicar,
  reduzir,
} from "@/lib/conteudoProduto/estadoExecucao";
import { adicionarFotos, motivoBloqueioEnvio, removerFoto } from "@/lib/conteudoProduto/fotos";
import { descreverMedidas, medidasQueFaltam } from "@/lib/conteudoProduto/medidas";
import { mensagemDeErro } from "@/lib/conteudoProduto/mensagensErro";
import { prepararFotos } from "@/lib/conteudoProduto/prepararFotos";
import { contarTitulo, recortarParaLimite } from "@/lib/conteudoProduto/titulos";
import { MAXIMO_FOTOS, type ClienteConteudoProduto } from "@/lib/conteudoProduto/tipos";
import styles from "./painelConteudoIA.module.css";

export interface PainelConteudoIAProps {
  aberto: boolean;
  onFechar: () => void;
  cliente: ClienteConteudoProduto;
  /** Valores atuais do formulário, para saber o que "Aplicar" sobrescreve. */
  valoresAtuais: CamposPreenchiveis;
  onAplicar: (novos: CamposPreenchiveis) => void;
  /** Mostra o seletor de cenário; ligado só com o modo dublê. */
  modoDuble?: boolean;
  onTrocarCenario?: (cenario: CenarioDuble) => void;
  cenario?: CenarioDuble;
}

const ORIGEM_LEGIVEL: Record<string, string> = {
  prompt: "informado por você",
  photo_estimate: "estimado pela foto",
  unknown: "não foi possível estabelecer",
};

export default function PainelConteudoIA({
  aberto,
  onFechar,
  cliente,
  valoresAtuais,
  onAplicar,
  modoDuble = false,
  onTrocarCenario,
  cenario = "sucesso",
}: PainelConteudoIAProps) {
  const [estado, despachar] = useReducer(reduzir, ESTADO_INICIAL);
  const [fotos, setFotos] = useState<File[]>([]);
  const [nota, setNota] = useState("");
  const [avisos, setAvisos] = useState<string[]>([]);
  const [arrastando, setArrastando] = useState(false);
  const [tituloCurto, setTituloCurto] = useState<string | undefined>();
  const [tituloLongo, setTituloLongo] = useState<string | undefined>();
  const [descricaoEditada, setDescricaoEditada] = useState<string | undefined>();
  const [copiado, setCopiado] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const entradaArquivo = useRef<HTMLInputElement>(null);
  const entradaCamera = useRef<HTMLInputElement>(null);

  // Fechar no meio abandona a execução (SR-3): nada do resultado parcial é
  // aproveitado, e o fluxo para de consumir rede.
  useEffect(() => {
    if (!aberto && abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
  }, [aberto]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const titulos = estado.titulos;
  const curto = tituloCurto ?? titulos?.short ?? "";
  const longo = tituloLongo ?? titulos?.long ?? "";
  const descricao = descricaoEditada ?? estado.descricao;

  const contagemCurto = useMemo(() => contarTitulo(curto, "curto"), [curto]);
  const contagemLongo = useMemo(() => contarTitulo(longo, "longo"), [longo]);

  const bloqueio = motivoBloqueioEnvio(fotos);
  const rodando = emAndamento(estado);

  const adicionar = useCallback((escolhidas: File[]) => {
    setFotos((atuais) => {
      const { fotos: novas, recusas } = adicionarFotos(atuais, escolhidas);
      if (recusas.length > 0) setAvisos(recusas.map((r) => r.mensagem));
      return novas;
    });
  }, []);

  function aoEscolherArquivos(evento: React.ChangeEvent<HTMLInputElement>) {
    adicionar(Array.from(evento.target.files ?? []));
    evento.target.value = ""; // permite escolher o mesmo arquivo de novo
  }

  async function gerar() {
    if (bloqueio) {
      setAvisos([bloqueio]);
      return;
    }

    setAvisos([]);
    setTituloCurto(undefined);
    setTituloLongo(undefined);
    setDescricaoEditada(undefined);
    despachar({ tipo: "enviar" });

    const controle = new AbortController();
    abortRef.current = controle;

    // Preparar antes de montar o pedido: só JPEG/PNG/WebP dentro de 5 MB podem
    // sair daqui (FR-027). A preparação é parte do estado de carregamento.
    const { preparadas, falhas } = await prepararFotos(fotos);
    if (falhas.length > 0) setAvisos(falhas.map((f) => f.mensagem));

    if (preparadas.length === 0) {
      despachar({
        tipo: "falhar",
        mensagem: "Nenhuma das fotos pôde ser preparada para envio.",
      });
      return;
    }

    try {
      for await (const evento of cliente.gerar({ fotos: preparadas, nota }, controle.signal)) {
        if (controle.signal.aborted) return;
        despachar({ tipo: "evento", evento });
      }
      // Acabou sem `done` e sem `error`? O redutor trata como incompleta (SR-1).
      if (!controle.signal.aborted) despachar({ tipo: "fluxoAcabou" });
    } catch (erro) {
      if (controle.signal.aborted) return;
      despachar({
        tipo: "falhar",
        mensagem:
          erro instanceof FalhaConteudoProduto
            ? mensagemDeErro(erro.erro)
            : "Não deu para falar com o serviço de IA. Verifique a conexão e tente de novo.",
      });
    } finally {
      abortRef.current = null;
    }
  }

  /** Mexer nas fotos ou na nota depois de falhar libera o envio de novo (FR-023). */
  function aoMexerNaEntrada() {
    if (estado.fase === "falhou") despachar({ tipo: "reiniciar" });
  }

  function aplicar() {
    onAplicar(
      aplicarAoFormulario(valoresAtuais, {
        titulos: titulos ? { short: curto, long: longo } : undefined,
        descricao,
        dimensoes: estado.dimensoes,
      })
    );
    despachar({ tipo: "aplicar" });
  }

  const sobrescritos = useMemo(
    () =>
      camposQueSeraoSobrescritos(valoresAtuais, {
        titulos: titulos ? { short: curto, long: longo } : undefined,
        descricao,
        dimensoes: estado.dimensoes,
      }),
    [valoresAtuais, titulos, curto, longo, descricao, estado.dimensoes]
  );

  if (!aberto) return null;

  return (
    <div className={styles.overlay} role="presentation" onClick={onFechar}>
      <aside
        className={styles.painel}
        role="dialog"
        aria-modal="true"
        aria-label="Gerar conteúdo com IA"
        onClick={(e) => e.stopPropagation()}
      >
        <header className={styles.cabecalho}>
          <h2 className={styles.titulo}>Gerar com IA</h2>
          <button type="button" className={styles.fechar} onClick={onFechar} aria-label="Fechar">
            ×
          </button>
        </header>

        <div className={styles.corpo}>
          {modoDuble && (
            <label className={styles.campo} data-testid="seletor-cenario">
              <span className={styles.rotulo}>Cenário do dublê (modo de teste)</span>
              <select
                value={cenario}
                onChange={(e) => onTrocarCenario?.(e.target.value as CenarioDuble)}
              >
                {CENARIOS.map((c) => (
                  <option key={c} value={c}>
                    {ROTULO_CENARIO[c]}
                  </option>
                ))}
              </select>
            </label>
          )}

          <section
            className={`${styles.areaFotos} ${arrastando ? styles.arrastando : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastando(false);
              aoMexerNaEntrada();
              adicionar(Array.from(e.dataTransfer.files));
            }}
            data-testid="area-fotos"
          >
            <p className={styles.ajuda}>
              De 1 a {MAXIMO_FOTOS} fotos do produto. Arraste aqui ou escolha abaixo.
            </p>

            {fotos.length > 0 && (
              <ul className={styles.miniaturas}>
                {fotos.map((foto, indice) => (
                  <li key={`${foto.name}-${indice}`} className={styles.miniatura}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={URL.createObjectURL(foto)} alt={`Foto ${indice + 1}`} />
                    <span className={styles.numero}>{indice + 1}</span>
                    <button
                      type="button"
                      onClick={() => {
                        aoMexerNaEntrada();
                        setFotos((atuais) => removerFoto(atuais, indice));
                      }}
                      aria-label={`Remover foto ${indice + 1}`}
                    >
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className={styles.botoesFoto}>
              <button type="button" onClick={() => entradaArquivo.current?.click()}>
                Galeria ou arquivo
              </button>
              <button type="button" onClick={() => entradaCamera.current?.click()}>
                Câmera
              </button>
            </div>

            <input
              ref={entradaArquivo}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
              multiple
              hidden
              data-testid="entrada-arquivo"
              onChange={(e) => {
                aoMexerNaEntrada();
                aoEscolherArquivos(e);
              }}
            />
            <input
              ref={entradaCamera}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              data-testid="entrada-camera"
              onChange={(e) => {
                aoMexerNaEntrada();
                aoEscolherArquivos(e);
              }}
            />
          </section>

          <label className={styles.campo}>
            <span className={styles.rotulo}>Observação (opcional)</span>
            <textarea
              rows={3}
              value={nota}
              placeholder="Ex.: a segunda foto tem uma trena do lado; o produto mede 20 x 15 x 10 cm."
              onChange={(e) => {
                aoMexerNaEntrada();
                setNota(e.target.value);
              }}
              data-testid="nota"
            />
          </label>

          {avisos.length > 0 && (
            <ul className={styles.avisos} data-testid="avisos">
              {avisos.map((aviso) => (
                <li key={aviso}>{aviso}</li>
              ))}
            </ul>
          )}

          {estado.fase === "falhou" && (
            <p className={styles.erro} role="alert" data-testid="erro">
              {estado.erro}
            </p>
          )}

          {rodando && (
            <p className={styles.carregando} role="status" data-testid="carregando">
              Gerando o conteúdo… isso leva alguns segundos.
            </p>
          )}

          {titulos && (
            <section className={styles.resultado} data-testid="resultado">
              <label className={styles.campo}>
                <span className={styles.rotulo}>Título curto — Mercado Livre</span>
                <input
                  value={recortarParaLimite(curto, "curto")}
                  onChange={(e) => setTituloCurto(e.target.value)}
                  data-testid="titulo-curto"
                />
                <small
                  className={contagemCurto.estourou ? styles.contagemRuim : styles.contagem}
                  data-testid="contagem-curto"
                >
                  {contagemCurto.rotulo}
                </small>
              </label>

              <label className={styles.campo}>
                <span className={styles.rotulo}>Título longo — Shopee</span>
                <input
                  value={recortarParaLimite(longo, "longo")}
                  onChange={(e) => setTituloLongo(e.target.value)}
                  data-testid="titulo-longo"
                />
                <small
                  className={contagemLongo.estourou ? styles.contagemRuim : styles.contagem}
                  data-testid="contagem-longo"
                >
                  {contagemLongo.rotulo}
                </small>
                <button
                  type="button"
                  className={styles.copiar}
                  onClick={() => {
                    void navigator.clipboard?.writeText(longo);
                    setCopiado(true);
                    setTimeout(() => setCopiado(false), 2000);
                  }}
                >
                  {copiado ? "Copiado!" : "Copiar"}
                </button>
              </label>

              <label className={styles.campo}>
                <span className={styles.rotulo}>Descrição</span>
                <textarea
                  rows={6}
                  value={descricao}
                  onChange={(e) => setDescricaoEditada(e.target.value)}
                  data-testid="descricao"
                />
              </label>

              {estado.dimensoes && (
                <div className={styles.campo} data-testid="dimensoes">
                  <span className={styles.rotulo}>Medidas</span>
                  {descreverMedidas(estado.dimensoes) === null ? (
                    <p className={styles.semMedida} data-testid="dimensoes-desconhecidas">
                      Não foi possível estabelecer as medidas pelas fotos nem pela observação.
                      Preencha à mão se precisar.
                    </p>
                  ) : (
                    <>
                      <p>
                        {descreverMedidas(estado.dimensoes)}{" "}
                        <small className={styles.origem}>
                          ({ORIGEM_LEGIVEL[estado.dimensoes.source]})
                        </small>
                      </p>
                      {/* Uma nota como "20cm de altura" estabelece uma medida só. Dizer
                          quais faltam é mais útil que esconder que o tamanho está pela
                          metade, e evita o vendedor publicar achando que deu as três. */}
                      {medidasQueFaltam(estado.dimensoes).length > 0 && (
                        <p className={styles.semMedida} data-testid="medidas-parciais">
                          Falta {medidasQueFaltam(estado.dimensoes).join(" e ")}. Preencha à mão
                          se precisar.
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              {estado.objecoes && (
                <div className={styles.campo} data-testid="objecoes">
                  <span className={styles.rotulo}>
                    Dúvidas que o comprador costuma ter ({estado.objecoes.length})
                  </span>
                  <dl className={styles.objecoes}>
                    {estado.objecoes.map((o) => (
                      <div key={o.objection}>
                        <dt>{o.objection}</dt>
                        <dd>{o.answer}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </section>
          )}
        </div>

        <footer className={styles.rodape}>
          {podeAplicar(estado) && sobrescritos.length > 0 && (
            <small className={styles.sobrescreve}>
              Aplicar substitui: {sobrescritos.join(", ")}.
            </small>
          )}
          <div className={styles.acoes}>
            <button
              type="button"
              className={styles.secundario}
              onClick={() => void gerar()}
              disabled={rodando || Boolean(bloqueio)}
              data-testid="gerar"
            >
              {rodando ? "Gerando…" : titulos ? "Gerar de novo" : "Gerar"}
            </button>
            <button
              type="button"
              className={styles.primario}
              onClick={aplicar}
              disabled={!podeAplicar(estado)}
              data-testid="aplicar"
            >
              Aplicar ao produto
            </button>
          </div>
          <small className={styles.nota}>Nada é salvo: você revisa e salva o produto depois.</small>
        </footer>
      </aside>
    </div>
  );
}
