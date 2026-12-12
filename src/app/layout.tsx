import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { HEADER_NONCE } from "@/lib/seguranca";
import { SCRIPT_TEMA } from "@/lib/tema";
import { IMAGEM_COMPARTILHAR, openGraph, SITE_DESCRICAO, SITE_NOME, SITE_TITULO, SITE_URL, VERIFICACAO_GOOGLE } from "@/lib/site";
import "./globals.css";

/**
 * Padrão de todo o site: NÃO indexar (login, cadastro, app, chamadas…). Só as páginas públicas de apresentação
 * (/, /privacidade, /termos) liberam a indexação no próprio metadata. A proteção das páginas privadas continua
 * sendo o login (middleware); o noindex só evita que o Google liste telas de entrada.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITULO, template: "%s | Junto" },
  description: SITE_DESCRICAO,
  applicationName: SITE_NOME,
  // iPhone: "Adicionar à Tela de Início" abre como app (e só assim o iPhone entrega notificações de sites).
  appleWebApp: { capable: true, title: SITE_NOME, statusBarStyle: "default" },
  robots: { index: false, follow: true },
  openGraph: openGraph({ title: SITE_TITULO, description: SITE_DESCRICAO, url: "/" }),
  twitter: { card: "summary_large_image", title: SITE_TITULO, description: SITE_DESCRICAO, images: [IMAGEM_COMPARTILHAR] },
  verification: VERIFICACAO_GOOGLE ? { google: VERIFICACAO_GOOGLE } : undefined,
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1,
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#5B4FE0" }, { media: "(prefers-color-scheme: dark)", color: "#100F1D" }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Nonce da CSP (gerado pelo middleware a cada pedido): sem ele o navegador não roda o script do tema.
  const nonce = (await headers()).get(HEADER_NONCE) ?? undefined;
  // data-tema é definido pelo script antes da hidratação: o aviso de diferença no <html> é esperado.
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head><script nonce={nonce} dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} /></head>
      <body>{children}</body>
    </html>
  );
}
