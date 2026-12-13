import Link from "next/link";

/** Endereço que não existe, ou conversa e grupo que não existem mais (ou dos quais a pessoa saiu). Sem isso, o Next mostra um aviso em inglês. */
export default function NaoEncontrada() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-extrabold">Página não encontrada</h1>
      <p className="text-tinta-suave">O endereço pode estar errado, ou a conversa não existe mais. Se era um grupo, talvez você tenha saído dele.</p>
      <Link href="/" className="rounded-full bg-marca px-6 py-3 font-bold text-white">Ir para o início</Link>
    </main>
  );
}
