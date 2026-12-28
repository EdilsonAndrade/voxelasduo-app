/**
 * Widget de chat da Interasis AI, carregado no `<head>` do site.
 *
 * O script é servido por tenant (`/widget/VoxelasDuo`) e, logo na abertura,
 * chama `GET /api/v1/chat/init` no backend da Interasis. Esse backend só
 * responde a origens cadastradas, então fora do domínio de produção a chamada
 * volta `403 Acesso negado.` e o widget registra `[PythonBackend:init:error]`
 * no console — barulho que, em desenvolvimento, aparece como "Console Error"
 * no overlay do Next e esconde os erros que são de verdade nossos.
 *
 * Por isso o widget só entra no ar em produção de verdade.
 */

/** Script do widget, servido pela Interasis já com o tenant no caminho. */
export const URL_WIDGET_CHAT = "https://interasisai.com.br/widget/VoxelasDuo";

/**
 * `true` só no deploy de produção da Vercel.
 *
 * Usa `VERCEL_ENV` e não `NODE_ENV` de propósito: um deploy de preview também
 * é construído com `NODE_ENV=production`, mas roda num domínio
 * `*.vercel.app` que não está na lista de origens da Interasis — ou seja,
 * tomaria o mesmo 403 que o ambiente local. `VERCEL_ENV` é o único dos dois
 * que separa produção de preview.
 *
 * Fora da Vercel a variável não existe, então o padrão é não carregar: errar
 * para o lado de esconder custa um widget a menos numa máquina de
 * desenvolvimento, enquanto errar para o outro lado enche o console de erro.
 */
export function widgetChatLigado(ambiente = process.env.VERCEL_ENV): boolean {
  return ambiente === "production";
}
