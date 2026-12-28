/**
 * Regras de quantidade e formato das fotos, aplicadas no navegador antes de
 * enviar (EDI-158, FR-014, FR-015, FR-027).
 *
 * O painel checa antes de mandar para o vendedor não esperar uma ida e volta só
 * para descobrir que escolheu foto demais. O serviço checa de novo do lado dele,
 * porque quem ele confia é o contrato, não quem chama.
 */

import { FORMATOS_ACEITOS, MAXIMO_FOTOS, MINIMO_FOTOS } from "./tipos";

/** Extensões que o navegador converte para JPEG antes de enviar. */
const EXTENSOES_HEIC = [".heic", ".heif"];

export type MotivoRecusa = "formato" | "limite";

export interface Recusa {
  arquivo: string;
  motivo: MotivoRecusa;
  mensagem: string;
}

export interface ResultadoAdicao {
  /** As fotos que ficaram no painel — as que já estavam mais as aceitas. */
  fotos: File[];
  /** O que foi recusado, com o porquê pronto para mostrar. */
  recusas: Recusa[];
}

export function ehHeic(arquivo: File): boolean {
  const nome = arquivo.name.toLowerCase();
  return (
    arquivo.type === "image/heic" ||
    arquivo.type === "image/heif" ||
    EXTENSOES_HEIC.some((ext) => nome.endsWith(ext))
  );
}

/**
 * `true` quando o arquivo pode virar foto do pedido: ou já é um dos formatos
 * aceitos, ou é HEIC/HEIF, que a preparação converte.
 *
 * Alguns navegadores entregam `type` vazio para arquivo vindo da galeria, então
 * a extensão também vale como prova para HEIC.
 */
export function ehImagemUtilizavel(arquivo: File): boolean {
  return (FORMATOS_ACEITOS as readonly string[]).includes(arquivo.type) || ehHeic(arquivo);
}

/**
 * Junta as fotos escolhidas às que já estão, respeitando o teto de cinco.
 *
 * A sexta é recusada com mensagem legível e **as cinco que já estavam ficam
 * intactas** (FR-014): perder o que já foi escolhido por causa de um clique a
 * mais seria o pior desfecho possível aqui.
 *
 * Uma foto repetida conta como mais uma: o vendedor pode querer a mesma peça em
 * dois ângulos parecidos, e não cabe ao painel decidir que é engano.
 */
export function adicionarFotos(atuais: File[], escolhidas: File[]): ResultadoAdicao {
  const fotos = [...atuais];
  const recusas: Recusa[] = [];

  for (const arquivo of escolhidas) {
    if (!ehImagemUtilizavel(arquivo)) {
      recusas.push({
        arquivo: arquivo.name,
        motivo: "formato",
        mensagem: `"${arquivo.name}" não é uma imagem JPEG, PNG, WebP ou HEIC.`,
      });
      continue;
    }

    if (fotos.length >= MAXIMO_FOTOS) {
      recusas.push({
        arquivo: arquivo.name,
        motivo: "limite",
        mensagem: `Você já tem ${MAXIMO_FOTOS} fotos. Remova uma para colocar "${arquivo.name}".`,
      });
      continue;
    }

    fotos.push(arquivo);
  }

  return { fotos, recusas };
}

export function removerFoto(atuais: File[], indice: number): File[] {
  return atuais.filter((_, i) => i !== indice);
}

/** `true` quando dá para enviar: pelo menos uma foto, no máximo cinco. */
export function podeEnviar(fotos: File[]): boolean {
  return fotos.length >= MINIMO_FOTOS && fotos.length <= MAXIMO_FOTOS;
}

/** Por que o envio está bloqueado, ou `undefined` quando dá para enviar. */
export function motivoBloqueioEnvio(fotos: File[]): string | undefined {
  if (fotos.length < MINIMO_FOTOS) return "Adicione pelo menos 1 foto do produto.";
  if (fotos.length > MAXIMO_FOTOS) return `Envie no máximo ${MAXIMO_FOTOS} fotos.`;
  return undefined;
}
