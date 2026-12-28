import type { Metadata } from "next";
import ChromeDoSite from "@/components/ChromeDoSite";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import CarrinhoProvider from "@/components/carrinho/CarrinhoProvider";
import { URL_WIDGET_CHAT, widgetChatLigado } from "@/lib/site/widgetChat";
import "./globals.css";

export const metadata: Metadata = {
  title: "Voxelas Duo",
  description: "E-commerce de produtos impressos em 3D",
  icons: {
    icon: "/images/logo.png",
    apple: "/images/logo.png",
  },
};

// Aplica o tema salvo antes da hidratação, evitando flash de tema errado.
// Padrão fixo: claro — não segue prefers-color-scheme do sistema (decisão registrada em design-tokens.md).
const themeInitScript = `
  try {
    var tema = window.localStorage.getItem("voxelas-theme");
    document.documentElement.setAttribute("data-theme", tema === "dark" ? "dark" : "light");
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "light");
  }
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" data-theme="light">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;700;800&family=Nunito:wght@400;600;700;800&family=Caveat:wght@500;700&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {widgetChatLigado() && <script src={URL_WIDGET_CHAT} async></script>}
      </head>
      <body>
        <CarrinhoProvider>
          <ChromeDoSite>
            <SiteHeader />
          </ChromeDoSite>
          <div className="site-conteudo">{children}</div>
          <ChromeDoSite>
            <SiteFooter />
          </ChromeDoSite>
        </CarrinhoProvider>
      </body>
    </html>
  );
}
