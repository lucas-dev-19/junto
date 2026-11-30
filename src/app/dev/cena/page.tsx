import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CenaDeTeste } from "./CenaDeTeste";

export const metadata = { title: "Prévia da cena (desenvolvimento)" };

/** Prévia da cena para desenvolvimento e prints automáticos. Não existe na produção nem no preview. */
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Suspense><CenaDeTeste /></Suspense>;
}
