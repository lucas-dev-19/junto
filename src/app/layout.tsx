import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Junto — a conversa aproxima", description: "Converse com qualquer pessoa, em qualquer idioma." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1F3A5F" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="pt-BR"><body>{children}</body></html>;
}
