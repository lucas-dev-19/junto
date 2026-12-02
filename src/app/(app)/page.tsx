import Link from "next/link";
import { LogoMark } from "@/components/Logo";

export default function Home() {
  return (
    <div className="m-auto max-w-sm p-8 text-center">
      <div className="inline-block"><LogoMark size={72} /></div>
      <h1 className="mt-4 text-2xl font-extrabold">Escolha uma conversa</h1>
      <p className="mt-2 text-tinta-suave">Fale no seu idioma. Seu amigo lê e ouve no dele.</p>
      <Link href="/contatos" className="mt-5 inline-block rounded-full bg-marinho px-5 py-2.5 text-sm font-bold text-white">Encontrar amigos</Link>
    </div>
  );
}
