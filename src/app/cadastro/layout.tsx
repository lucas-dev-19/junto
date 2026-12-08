import type { Metadata } from "next";

/** Página pública, mas fora do Google (noindex vem do layout raiz). */
export const metadata: Metadata = { title: "Criar conta" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
