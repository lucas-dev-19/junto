import { Logo } from "./Logo";
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-screen md:grid-cols-[1fr_1.1fr]">
      <section className="escuro hidden flex-col justify-between bg-marinho p-12 text-white md:flex">
        <Logo size={40} tom="escuro" />
        <div>
          <p className="text-5xl font-extrabold leading-tight">A conversa<br />aproxima.</p>
          <p className="mt-4 max-w-sm text-lg text-white/85">Escreva e fale no seu idioma. Quem está do outro lado recebe no dele.</p>
        </div>
        <div className="flex gap-3 text-sm font-semibold">
          <span className="rounded-2xl rounded-bl-sm bg-white/15 px-4 py-2">Oi, tudo bem?</span>
          <span className="rounded-2xl rounded-br-sm bg-salvia px-4 py-2 text-tinta">¡Hola! Muy bien 😊</span>
        </div>
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <div className="mb-6 md:hidden"><Logo /></div>
          <h1 className="text-3xl font-extrabold">{title}</h1>
          {subtitle && <p className="mt-1 text-tinta-suave">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </section>
    </main>
  );
}
