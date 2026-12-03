import type { Metadata, Viewport } from "next";
import { SCRIPT_TEMA } from "@/lib/tema";
import "./globals.css";

export const metadata: Metadata = { title: "Junto — a conversa aproxima", description: "Converse com qualquer pessoa, em qualquer idioma." };
export const viewport: Viewport = {
  width: "device-width", initialScale: 1,
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#2B4A6F" }, { media: "(prefers-color-scheme: dark)", color: "#121921" }],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // data-tema é definido pelo script antes da hidratação: o aviso de diferença no <html> é esperado.
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} /></head>
      <body>{children}</body>
    </html>
  );
}
