"use client";
import { useEffect } from "react";

/** Se uma tela quebrar, a pessoa vê uma página amigável (com botão de tentar de novo) em vez de uma página em branco. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error("Erro de tela:", error.digest ?? error.message); }, [error]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-extrabold">Algo deu errado</h1>
      <p className="text-tinta-suave">Não foi culpa sua. Tente de novo; se continuar, volte daqui a alguns minutos.</p>
      <div className="flex gap-3">
        <button onClick={reset} className="rounded-full bg-marinho px-6 py-3 font-bold text-white">Tentar de novo</button>
        <a href="/" className="rounded-full bg-cartao px-6 py-3 font-bold ring-1 ring-marinho/20">Ir para o início</a>
      </div>
    </main>
  );
}
