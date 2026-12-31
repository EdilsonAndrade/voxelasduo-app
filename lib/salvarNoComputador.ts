/**
 * Salvar arquivos do navegador numa pasta do computador.
 *
 * Nasceu no painel de IA e serve igual à lista de produtos: nos dois lugares o vendedor
 * precisa das fotos em alguma pasta para subir à mão no Shopee e no Mercado Livre, que
 * não aceitam publicar a partir do site. O que muda entre eles é só de onde vêm os bytes,
 * então quem escolhe o destino e quem conta o que aconteceu moram aqui.
 *
 * Três decisões valem a explicação:
 *
 * - **A pasta é escolhida quando o navegador deixa escolher.** No Chrome e no Edge do
 *   computador o vendedor aponta a pasta do anúncio e os arquivos caem lá, prontos para
 *   arrastar. Onde a API não existe (celular, Firefox, Safari) viram download comum, que
 *   vai para a pasta de downloads — pior, mas funciona.
 * - **Fechar o seletor não é falha.** Quem desiste da pasta não quer os arquivos na pasta
 *   de downloads como prêmio de consolação: nada é salvo e nada é dito.
 * - **O seletor abre antes de buscar os bytes.** O navegador só abre o seletor dentro do
 *   clique que o pediu; buscar as fotos primeiro perderia esse direito e a pasta nunca
 *   apareceria.
 */

/** Onde os arquivos vão parar. */
export interface Destino {
  /** Nome da pasta escolhida; ausente quando o destino é a pasta de downloads. */
  pasta?: string;
  salvar: (arquivo: File) => Promise<void>;
}

/** Como se pede o destino. `null` é "desisti": nada deve ser salvo. */
export type AbrirDestino = () => Promise<Destino | null>;

/** O resultado de salvar uma série, pronto para virar frase na tela. */
export interface ResultadoDoDownload {
  /** Quantos arquivos foram gravados. */
  salvas: number;
  /** Nome da pasta escolhida; ausente quando foram para os downloads. */
  pasta?: string;
  /** Fechou o seletor sem escolher: nada foi salvo. */
  cancelado: boolean;
  /** Uma frase por arquivo que não foi salvo, para a lista de avisos. */
  falhas: string[];
}

/** O que foi salvo, no singular e no plural — "imagem/imagens" não se deduz. */
export interface Palavra {
  uma: string;
  varias: string;
}

/** Os tipos da API de arquivos do navegador, só na medida em que são usados aqui. */
interface HandleDeArquivo {
  createWritable: () => Promise<{
    write: (dado: Blob) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

interface HandleDePasta {
  name: string;
  getFileHandle: (nome: string, opcoes?: { create?: boolean }) => Promise<HandleDeArquivo>;
}

type AbrirSeletorDePasta = (opcoes?: {
  id?: string;
  mode?: "read" | "readwrite";
  startIn?: string;
}) => Promise<HandleDePasta>;

/** O download comum: um clique num link que o navegador nunca mostra. */
function baixarPeloNavegador(arquivo: File): void {
  const endereco = URL.createObjectURL(arquivo);
  const link = document.createElement("a");
  link.href = endereco;
  link.download = arquivo.name;
  document.body.append(link);
  link.click();
  link.remove();
  // O navegador precisa do endereço vivo enquanto escreve o arquivo; soltar na hora
  // cancela o download em alguns deles.
  setTimeout(() => URL.revokeObjectURL(endereco), 30_000);
}

/** O destino de quem não tem seletor de pasta: a pasta de downloads do navegador. */
const PASTA_DE_DOWNLOADS: Destino = {
  salvar: async (arquivo) => baixarPeloNavegador(arquivo),
};

/**
 * Pede a pasta ao vendedor, com o download comum como plano B.
 *
 * Tem de ser chamada dentro do clique: ver a nota sobre o seletor no topo do arquivo.
 */
export const abrirDestinoNoComputador: AbrirDestino = async () => {
  // `showDirectoryPicker` não está na tipagem padrão do DOM porque não existe em todo
  // navegador — daí a checagem em vez de confiar no tipo.
  const abrir = (window as unknown as { showDirectoryPicker?: AbrirSeletorDePasta })
    .showDirectoryPicker;
  if (typeof abrir !== "function") return PASTA_DE_DOWNLOADS;

  try {
    const handle = await abrir({ id: "fotos-anuncio", mode: "readwrite", startIn: "pictures" });

    return {
      pasta: handle.name,
      salvar: async (arquivo) => {
        const destino = await handle.getFileHandle(arquivo.name, { create: true });
        const fluxo = await destino.createWritable();
        await fluxo.write(arquivo);
        await fluxo.close();
      },
    };
  } catch (erro) {
    // Fechar o seletor é uma escolha; qualquer outra falha é o navegador não deixando
    // usar a API, e aí o download comum ainda resolve.
    if (erro instanceof DOMException && erro.name === "AbortError") return null;
    return PASTA_DE_DOWNLOADS;
  }
};

/** O motivo de uma falha, em texto, venha ela de onde vier. */
export function motivoDe(erro: unknown): string {
  return erro instanceof Error ? erro.message : String(erro);
}

/** Onde os arquivos foram parar, em uma frase, ou `null` quando não há o que dizer. */
export function mensagemDoDownload(
  resultado: ResultadoDoDownload,
  palavra: Palavra = { uma: "imagem", varias: "imagens" }
): string | null {
  if (resultado.cancelado || resultado.salvas === 0) return null;

  const quantas =
    resultado.salvas === 1
      ? `1 ${palavra.uma} salva`
      : `${resultado.salvas} ${palavra.varias} salvas`;

  return resultado.pasta
    ? `${quantas} na pasta ${resultado.pasta}.`
    : `${quantas} na pasta de downloads do computador.`;
}
