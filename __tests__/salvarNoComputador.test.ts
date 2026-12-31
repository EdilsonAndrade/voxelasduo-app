/**
 * A frase que as duas telas mostram depois de salvar.
 *
 * O seletor de pasta em si não tem teste aqui: é a API do navegador, e o que importa —
 * desistir não salva nada, sem seletor vai para os downloads — é afirmado pelos testes
 * de quem usa o destino.
 */

import { describe, expect, it } from "vitest";

import { mensagemDoDownload } from "@/lib/salvarNoComputador";

const FOTOS = { uma: "foto", varias: "fotos" };

describe("onde os arquivos foram parar", () => {
  it("diz a pasta quando o vendedor escolheu uma", () => {
    expect(mensagemDoDownload({ salvas: 3, pasta: "anuncios", cancelado: false, falhas: [] })).toBe(
      "3 imagens salvas na pasta anuncios."
    );
  });

  it("diz a pasta de downloads quando não houve escolha", () => {
    expect(mensagemDoDownload({ salvas: 2, cancelado: false, falhas: [] })).toBe(
      "2 imagens salvas na pasta de downloads do computador."
    );
  });

  it("fala no singular com um arquivo só", () => {
    expect(mensagemDoDownload({ salvas: 1, pasta: "anuncios", cancelado: false, falhas: [] })).toBe(
      "1 imagem salva na pasta anuncios."
    );
  });

  it("chama cada coisa pelo nome: a lista fala em fotos, não em imagens", () => {
    expect(
      mensagemDoDownload({ salvas: 4, pasta: "anuncios", cancelado: false, falhas: [] }, FOTOS)
    ).toBe("4 fotos salvas na pasta anuncios.");
    expect(mensagemDoDownload({ salvas: 1, cancelado: false, falhas: [] }, FOTOS)).toBe(
      "1 foto salva na pasta de downloads do computador."
    );
  });

  it("não diz nada quando o vendedor desistiu, nem quando nada foi salvo", () => {
    expect(mensagemDoDownload({ salvas: 0, cancelado: true, falhas: [] })).toBeNull();
    expect(mensagemDoDownload({ salvas: 0, cancelado: false, falhas: [] })).toBeNull();
  });
});
