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
import {
  baixarImagensSelecionadas,
  mensagemDoDownload,
} from "@/lib/conteudoProduto/baixarImagens";
import { FalhaConteudoProduto } from "@/lib/conteudoProduto/cliente";
import { CENARIOS, ROTULO_CENARIO, type CenarioDuble } from "@/lib/conteudoProduto/clienteFalso";
import {
  ESTADO_INICIAL,
  emAndamento,
  imagensAindaVindo,
  podeAplicar,
  reduzir,
  soAsImagensFalharam,
} from "@/lib/conteudoProduto/estadoExecucao";
import { enviarImagensSelecionadas } from "@/lib/conteudoProduto/enviarImagens";
import {
  avisoDeFaltantes,
  comoDataUrl,
  podeDesmarcar,
} from "@/lib/conteudoProduto/selecaoImagens";
import { adicionarFotos, motivoBloqueioEnvio, removerFoto } from "@/lib/conteudoProduto/fotos";
import { descreverMedidas, medidasQueFaltam } from "@/lib/conteudoProduto/medidas";
import { mensagemDeErro } from "@/lib/conteudoProduto/mensagensErro";
import { prepararFotos } from "@/lib/conteudoProduto/prepararFotos";
import { contarTitulo, recortarParaLimite } from "@/lib/conteudoProduto/titulos";
import {
  FOTOS_NO_MERCADO_LIVRE,
  MAXIMO_FOTOS,
  MAXIMO_IMAGENS,
  MINIMO_IMAGENS,
  type ClienteConteudoProduto,
  type ImagemGerada,
} from "@/lib/conteudoProduto/tipos";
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

/** A legenda curta embaixo da miniatura. */
function legendaDaImagem(imagem: ImagemGerada): string {
  return imagem.kind === "measurement" ? "Medidas" : `Imagem ${imagem.position + 1}`;
}

/** Como a imagem é citada numa frase — serve de `alt` e de rótulo dos botões. */
function descricaoDaImagem(imagem: ImagemGerada): string {
  return imagem.kind === "measurement"
    ? "Imagem com as medidas do produto"
    : `Imagem ${imagem.position + 1} do produto`;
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
  // O que gerar nesta execução. Tudo ligado por padrão: é o caminho comum, e quem
  // quiser subir foto à mão ou escrever o próprio título desliga a parte que não quer.
  const [gerarImagens, setGerarImagens] = useState(true);
  const [gerarTexto, setGerarTexto] = useState(true);
  const [gerarObjecoes, setGerarObjecoes] = useState(true);
  const [quantidadeImagens, setQuantidadeImagens] = useState(MINIMO_IMAGENS);
  const [enviandoImagens, setEnviandoImagens] = useState(false);
  /** A posição da imagem aberta em tela cheia, ou `null` com a galeria normal. */
  const [ampliada, setAmpliada] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [recadoDoDownload, setRecadoDoDownload] = useState<string | null>(null);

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

  // Esc fecha a imagem ampliada, como no resto do admin. Fecha só ela: quem está
  // olhando a foto grande quer voltar para a galeria, não perder a execução inteira.
  useEffect(() => {
    if (ampliada === null) return;

    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAmpliada(null);
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [ampliada]);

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
    if (!gerarImagens && !gerarTexto && !gerarObjecoes) {
      // O serviço também recusa, com `nothing_requested`. Recusar aqui poupa o
      // caminho inteiro — preparar as fotos, subir e esperar — por um erro certo.
      setAvisos(["Escolha ao menos uma coisa para gerar: imagens, texto ou objeções."]);
      return;
    }

    setAvisos([]);
    setTituloCurto(undefined);
    setTituloLongo(undefined);
    setDescricaoEditada(undefined);
    setAmpliada(null);
    setRecadoDoDownload(null);
    despachar({
      tipo: "enviar",
      pediu: {
        texto: gerarTexto,
        objecoes: gerarObjecoes,
        imagens: gerarImagens,
        quantidade: quantidadeImagens,
      },
    });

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
      const pedido = {
        fotos: preparadas,
        nota,
        gerarImagens,
        gerarTexto,
        gerarObjecoes,
        quantidadeImagens,
      };
      for await (const evento of cliente.gerar(pedido, controle.signal)) {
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

  /**
   * Salva no computador as imagens marcadas, sem passar pelo produto.
   *
   * O anúncio no Shopee e no Mercado Livre é feito à mão, subindo arquivo por arquivo:
   * sem isto o vendedor teria de aplicar, salvar o produto, abrir a lista e baixar de
   * lá — três telas para pegar as fotos que já estão na frente dele.
   */
  async function salvarNoComputador() {
    setSalvando(true);
    setRecadoDoDownload(null);

    try {
      const resultado = await baixarImagensSelecionadas(estado.imagens, estado.selecionadas);
      if (resultado.falhas.length > 0) setAvisos(resultado.falhas);
      setRecadoDoDownload(mensagemDoDownload(resultado));
    } finally {
      setSalvando(false);
    }
  }

  /** Mexer nas fotos ou na nota depois de falhar libera o envio de novo (FR-023). */
  function aoMexerNaEntrada() {
    if (estado.fase === "falhou") despachar({ tipo: "reiniciar" });
  }

  /**
   * Sobe as imagens marcadas e leva tudo para o formulário, num clique só (US3).
   *
   * As imagens sobem antes de escrever no formulário porque o formulário guarda fotos
   * como URL, e a URL só existe depois do upload. Se nenhuma subir, o texto ainda é
   * aplicado: o vendedor não perde o que a IA escreveu por causa do armazenamento.
   */
  async function aplicar() {
    setEnviandoImagens(true);
    let fotosGeradas: string[] = [];

    try {
      if (estado.imagens.length > 0 && estado.selecionadas.size > 0) {
        const { urls, falhas } = await enviarImagensSelecionadas(
          estado.imagens,
          estado.selecionadas
        );
        fotosGeradas = urls;
        if (falhas.length > 0) setAvisos(falhas);
      }
    } finally {
      setEnviandoImagens(false);
    }

    onAplicar(
      aplicarAoFormulario(valoresAtuais, {
        titulos: titulos ? { short: curto, long: longo } : undefined,
        descricao,
        dimensoes: estado.dimensoes,
        fotosGeradas,
      })
    );
    despachar({ tipo: "aplicar" });
  }

  const aviso = avisoDeFaltantes(estado.resumoImagens);
  const marcadas = estado.selecionadas.size;
  /** A imagem aberta em tela cheia. Some sozinha se a execução trocar as imagens. */
  const imagemAmpliada = estado.imagens.find((imagem) => imagem.position === ampliada);
  /**
   * Quantas imagens ainda estão sendo geradas.
   *
   * As imagens demoram muito mais que o texto e chegam uma a uma, então sem isto o painel
   * fica parecendo pronto — texto completo, galeria com duas fotos — enquanto a terceira
   * ainda está sendo feita, e o vendedor aplica sem ela.
   */
  const faltamChegar = imagensAindaVindo(estado);
  /** Há imagem travada em marcada? Só quando sobrou uma — vale a explicação. */
  const travaVisivel = estado.imagens.length > 1 && marcadas === 1;
  /**
   * Há algo na tela para revisar?
   *
   * Antes isto era `titulos`, o que escondia a galeria inteira numa execução só de
   * imagens: sem título não havia seção de resultado, e as fotos não apareciam.
   */
  const temResultado =
    faltamChegar > 0 ||
    titulos !== undefined ||
    estado.descricao !== "" ||
    estado.dimensoes !== undefined ||
    estado.objecoes !== undefined ||
    estado.imagens.length > 0;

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

          <fieldset className={styles.oQueGerar} data-testid="o-que-gerar">
            <legend className={styles.rotulo}>O que gerar</legend>

            <label className={styles.chave}>
              <input
                type="checkbox"
                checked={gerarTexto}
                onChange={(e) => setGerarTexto(e.target.checked)}
                data-testid="chave-texto"
              />
              Título e descrição
            </label>
            <label className={styles.chave}>
              <input
                type="checkbox"
                checked={gerarObjecoes}
                onChange={(e) => setGerarObjecoes(e.target.checked)}
                data-testid="chave-objecoes"
              />
              Dúvidas do comprador
            </label>
            <label className={styles.chave}>
              <input
                type="checkbox"
                checked={gerarImagens}
                onChange={(e) => setGerarImagens(e.target.checked)}
                data-testid="chave-imagens"
              />
              Imagens do produto
            </label>

            {gerarImagens && (
              <label className={styles.contagemImagens}>
                <span>Quantas imagens</span>
                <input
                  type="number"
                  min={MINIMO_IMAGENS}
                  max={MAXIMO_IMAGENS}
                  step={1}
                  value={quantidadeImagens}
                  inputMode="numeric"
                  onChange={(e) => {
                    // Prende no intervalo aqui: o serviço recusa fora de 3 a 9, e deixar
                    // o vendedor digitar 12 só para receber erro depois é desperdiçar o
                    // clique dele.
                    const pedido = Number(e.target.value);
                    if (!Number.isFinite(pedido)) return;
                    setQuantidadeImagens(
                      Math.min(MAXIMO_IMAGENS, Math.max(MINIMO_IMAGENS, Math.round(pedido)))
                    );
                  }}
                  data-testid="quantidade-imagens"
                />
              </label>
            )}

            {gerarImagens && quantidadeImagens > FOTOS_NO_MERCADO_LIVRE && (
              <p className={styles.avisoMercadoLivre} data-testid="aviso-mercado-livre">
                O Mercado Livre publica no máximo {FOTOS_NO_MERCADO_LIVRE} fotos por anúncio.
                As demais ficam no site, mas não vão para o anúncio.
              </p>
            )}
          </fieldset>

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
              {/* Uma falha de imagem para a execução mas não invalida o texto que já
                  chegou; dizer isso evita o vendedor gerar tudo de novo à toa (FR-039). */}
              {soAsImagensFalharam(estado) && (
                <>
                  {" "}
                  <span data-testid="texto-ainda-vale">
                    O texto acima continua valendo e pode ser aplicado.
                  </span>
                </>
              )}
            </p>
          )}

          {rodando && (
            <p className={styles.carregando} role="status" data-testid="carregando">
              {estado.pediu.imagens
                ? "Gerando o conteúdo… as imagens levam cerca de um minuto."
                : "Gerando o conteúdo… isso leva alguns segundos."}
            </p>
          )}

          {temResultado && (
            <section className={styles.resultado} data-testid="resultado">
              {titulos && (
              <>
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
              </>
              )}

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

              {aviso && (
                <p className={styles.semMedida} role="status" data-testid="imagens-faltando">
                  {aviso}
                </p>
              )}

              {(estado.imagens.length > 0 || faltamChegar > 0) && (
                <div className={styles.campo} data-testid="galeria">
                  <span className={styles.rotulo}>
                    {faltamChegar > 0
                      ? `Gerando as imagens… ${estado.imagens.length} ${
                          estado.imagens.length === 1 ? "pronta" : "prontas"
                        }`
                      : `Imagens geradas (${marcadas} de ${estado.imagens.length} marcadas)`}
                  </span>
                  <p className={styles.nota} role={faltamChegar > 0 ? "status" : undefined}>
                    {faltamChegar > 0
                      ? `Faltam ${faltamChegar} — cada uma aparece aqui assim que fica pronta. Espere acabar antes de aplicar.`
                      : "As marcadas entram no fim das fotos do produto quando você aplicar. A primeira foto do produto continua sendo a capa do anúncio."}
                  </p>
                  <ul className={styles.galeria}>
                    {estado.imagens.map((imagem) => {
                      const marcada = estado.selecionadas.has(imagem.position);
                      // A última marcada não desmarca (FR-036): desabilitar o controle
                      // explica a regra sem precisar de uma mensagem de erro depois.
                      const travada = marcada && !podeDesmarcar(estado.selecionadas, imagem.position);

                      return (
                        <li key={imagem.position} className={styles.itemGaleria}>
                          <div
                            className={marcada ? styles.imagemMarcada : styles.imagemDesmarcada}
                          >
                            {/* A miniatura amplia em vez de marcar: do tamanho que ela cabe
                                no painel não dá para julgar a foto, e é olhando grande que o
                                vendedor decide se ela vai para o anúncio. Quem marca é a
                                caixinha logo abaixo. */}
                            <button
                              type="button"
                              className={styles.ampliar}
                              onClick={() => setAmpliada(imagem.position)}
                              aria-label={`Ampliar ${descricaoDaImagem(imagem)}`}
                            >
                              {/* `next/image` não serve aqui: a fonte é um data URL que só
                                  existe nesta sessão, e o otimizador precisa de uma URL que
                                  ele possa buscar. */}
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={comoDataUrl(imagem)}
                                alt={descricaoDaImagem(imagem)}
                                className={styles.miniatura}
                              />
                              <span className={styles.lupa} aria-hidden="true">
                                ⤢
                              </span>
                            </button>
                            <label className={styles.escolha}>
                              <input
                                type="checkbox"
                                checked={marcada}
                                disabled={travada}
                                onChange={() =>
                                  despachar({ tipo: "alternarImagem", position: imagem.position })
                                }
                                data-testid={`imagem-${imagem.position}`}
                              />
                              <small>{legendaDaImagem(imagem)}</small>
                            </label>
                          </div>
                        </li>
                      );
                    })}

                    {/* Um lugar reservado por imagem que ainda vem. Ocupam o espaço que a
                        imagem vai ocupar, então a galeria não salta quando ela chega. */}
                    {Array.from({ length: faltamChegar }, (_, i) => (
                      <li
                        key={`vindo-${i}`}
                        className={styles.itemGaleria}
                        data-testid="imagem-carregando"
                      >
                        <div className={styles.imagemDesmarcada}>
                          <div className={styles.miniaturaCarregando} aria-hidden="true" />
                          <small>Gerando…</small>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {travaVisivel && (
                    <small className={styles.nota} data-testid="aviso-ultima-imagem">
                      Pelo menos uma imagem fica marcada. Desmarque outra antes, ou desligue
                      as imagens e gere de novo.
                    </small>
                  )}

                  {/* As mesmas fotos ainda precisam ser enviadas à mão no Shopee e no
                      Mercado Livre, então salvar no computador fica junto da galeria, e não
                      depois de salvar o produto. */}
                  {estado.imagens.length > 0 && faltamChegar === 0 && (
                    <div className={styles.baixar}>
                      <button
                        type="button"
                        className={styles.botaoBaixar}
                        onClick={() => void salvarNoComputador()}
                        disabled={salvando || marcadas === 0}
                        data-testid="baixar-imagens"
                      >
                        {salvando
                          ? "Salvando…"
                          : `Salvar ${marcadas} ${
                              marcadas === 1 ? "imagem marcada" : "imagens marcadas"
                            } no computador`}
                      </button>
                      <small className={styles.nota}>
                        Escolha a pasta do anúncio e as imagens caem lá, prontas para subir no
                        Shopee e no Mercado Livre. No celular elas vão para os downloads.
                      </small>
                      {recadoDoDownload && (
                        <small
                          className={styles.nota}
                          role="status"
                          data-testid="recado-download"
                        >
                          {recadoDoDownload}
                        </small>
                      )}
                    </div>
                  )}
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
              {rodando ? "Gerando…" : temResultado ? "Gerar de novo" : "Gerar"}
            </button>
            <button
              type="button"
              className={styles.primario}
              onClick={() => void aplicar()}
              disabled={!podeAplicar(estado) || enviandoImagens}
              data-testid="aplicar"
            >
              {enviandoImagens ? "Salvando as imagens…" : "Aplicar ao produto"}
            </button>
          </div>
          <small className={styles.nota}>Nada é salvo: você revisa e salva o produto depois.</small>
        </footer>

        {imagemAmpliada && (
          <div
            className={styles.sobreposicao}
            role="dialog"
            aria-modal="true"
            aria-label={descricaoDaImagem(imagemAmpliada)}
            onClick={() => setAmpliada(null)}
            data-testid="imagem-ampliada"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={styles.fotoAmpliada}
              src={comoDataUrl(imagemAmpliada)}
              alt={descricaoDaImagem(imagemAmpliada)}
            />
            <p className={styles.legendaAmpliada}>{legendaDaImagem(imagemAmpliada)}</p>
            <button
              type="button"
              className={styles.fecharAmpliada}
              onClick={() => setAmpliada(null)}
            >
              Fechar
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
