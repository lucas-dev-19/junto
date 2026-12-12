import type { Metadata } from "next";
import Link from "next/link";
import { Logo, LogoMark } from "@/components/Logo";
import { Icone, type NomeIcone } from "@/components/Icone";
import { LANGUAGES } from "@/lib/languages";
import { headers } from "next/headers";
import { dadosEstruturados, openGraph, SITE_DESCRICAO, SITE_TITULO } from "@/lib/site";
import { HEADER_NONCE, jsonParaScript } from "@/lib/seguranca";

/**
 * Página de apresentação (landing). Quem abre o domínio sem login vê esta página em "/" (o middleware reescreve
 * "/" para cá); quem está logado continua indo direto para as conversas. Sem JS próprio (só HTML e CSS); é gerada a cada pedido por causa do nonce da CSP.
 * Regra: só descrever o que o Junto já faz de verdade.
 */
export const metadata: Metadata = {
  title: { absolute: SITE_TITULO },
  description: SITE_DESCRICAO,
  robots: { index: true, follow: true },
  alternates: { canonical: "/" },
  openGraph: openGraph({ title: SITE_TITULO, description: SITE_DESCRICAO, url: "/" }),
};

const PROBLEMAS: { icone: NomeIcone; titulo: string; texto: string }[] = [
  { icone: "chat", titulo: "Copiar, colar, traduzir…", texto: "Com o tradutor numa aba e a conversa na outra, cada mensagem vira trabalho e a conversa esfria." },
  { icone: "phone", titulo: "Ligação sem tradutor", texto: "Numa chamada não dá para parar e procurar palavra por palavra. Quem não fala a língua fica de fora." },
  { icone: "people", titulo: "Relações pela metade", texto: "Amizades, família e trabalho com gente de outros países ficam limitados quando falta a palavra certa." },
];

const PASSOS: { titulo: string; texto: string }[] = [
  { titulo: "Crie sua conta e escolha seu idioma", texto: "Leva menos de um minuto e é de graça. Seu idioma é o que você escreve, fala e recebe." },
  { titulo: "Convide quem você quer", texto: "Crie um link de convite e mande pelo WhatsApp ou e-mail. Quando a pessoa abrir, vocês viram amigos no Junto." },
  { titulo: "Converse do seu jeito", texto: "Escreva, mande fotos e emojis ou ligue com voz e vídeo. Cada um lê e ouve no próprio idioma." },
];

const DIFERENCIAIS: { icone: NomeIcone; titulo: string; texto: string }[] = [
  { icone: "globe", titulo: "Mensagens traduzidas", texto: "Cada mensagem chega no idioma de quem recebe. Quer conferir? Toque em “Ver original”." },
  { icone: "phone", titulo: "Voz traduzida nas chamadas", texto: "Chamadas de voz e vídeo com tradução ao vivo e legendas, com até 4 pessoas." },
  { icone: "image", titulo: "Fotos e emojis", texto: "Mande fotos e emojis na conversa. Escreveu errado? Edite ou apague a mensagem." },
  { icone: "user", titulo: "Sem instalar nada", texto: "Funciona no navegador do celular e do computador. É só abrir o site e entrar." },
  { icone: "check", titulo: "Gratuito", texto: "Criar a conta e conversar no Junto não custa nada." },
  { icone: "shield", titulo: "Seus dados com você", texto: "Baixe seus dados ou exclua a conta quando quiser, direto nos Ajustes." },
];

export default async function Apresentacao() {
  const nonce = (await headers()).get(HEADER_NONCE) ?? undefined;
  return (
    <div className="landing min-h-screen bg-fundo text-tinta">
      {/* Dados estruturados (Schema.org): só informação verdadeira. */}
      <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonParaScript(dadosEstruturados(LANGUAGES.map((l) => l.name))) }} />

      <header className="sticky top-0 z-20 border-b border-marca/10 bg-fundo/85 backdrop-blur">
        <nav aria-label="Principal" className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3">
          <Link href="/" aria-label="Junto, página inicial"><Logo size={32} /></Link>
          <div className="flex items-center gap-1 text-sm font-bold sm:gap-2">
            <a href="#como-funciona" className="hidden rounded-full px-3 py-2 text-tinta-suave hover:text-tinta sm:inline">Como funciona</a>
            <Link href="/login" className="rounded-full px-3 py-2 text-realce hover:bg-marca-clara">Entrar</Link>
            <Link href="/cadastro" className="rounded-full bg-marca px-4 py-2 text-white shadow-sm hover:bg-marca-escura">Criar conta</Link>
          </div>
        </nav>
      </header>

      <main>
        {/* 1. Hero */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-marca/15 blur-3xl" />
          <div aria-hidden className="pointer-events-none absolute -bottom-48 -left-40 h-[30rem] w-[30rem] rounded-full bg-acento/20 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 md:grid-cols-[1.1fr_1fr] md:pt-24">
            <div className="aparecer">
              <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-cartao px-3 py-1 text-xs font-bold text-realce ring-1 ring-marca/15"><Icone nome="globe" className="h-4 w-4" />Tradução com inteligência artificial</p>
              <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">Conexões sem fronteiras. <span className="text-realce">Conversas sem barreiras.</span></h1>
              <p className="mt-5 max-w-xl text-lg text-tinta-suave">O Junto aproxima pessoas, eliminando barreiras de idioma e tornando a comunicação mais simples, natural e acessível.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/cadastro" className="rounded-full bg-marca px-6 py-3.5 font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:bg-marca-escura">Começar agora</Link>
                <a href="#o-que-e" className="rounded-full bg-cartao px-6 py-3.5 font-bold text-realce ring-1 ring-marca/20 transition hover:-translate-y-0.5">Conhecer o Junto</a>
              </div>
              <p className="mt-5 text-sm text-tinta-suave">Grátis · No navegador do celular e do computador · Sem instalar nada</p>
            </div>

            {/* Exemplo ilustrativo de conversa (HTML, sem imagem pesada). */}
            <figure className="aparecer relative mx-auto w-full max-w-sm" style={{ animationDelay: "120ms" }}>
              <div className="rounded-[2rem] bg-cartao p-4 shadow-2xl ring-1 ring-marca/10">
                <div className="flex items-center gap-3 border-b border-marca/10 pb-3">
                  <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full bg-acento-escuro font-extrabold text-white">A</span>
                  <div><p className="font-extrabold">Ana</p><p className="text-xs text-tinta-suave">Fala Espanhol · conectada</p></div>
                </div>
                <div className="space-y-2 py-4 text-sm">
                  <div className="max-w-[85%] rounded-3xl rounded-bl-md bg-fundo px-4 py-2.5 ring-1 ring-marca/10">
                    <p>Oi! Que bom finalmente conversar com você 😊</p>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-tinta-suave"><Icone nome="globe" className="h-3 w-3" />Traduzido do Espanhol</p>
                  </div>
                  <div className="ml-auto max-w-[85%] rounded-3xl rounded-br-md bg-marca px-4 py-2.5 text-white">
                    <p>Também! Vamos fazer uma chamada de vídeo amanhã?</p>
                    <p className="mt-1 text-[11px] text-white/75">Ana recebe em espanhol</p>
                  </div>
                  <div className="max-w-[85%] rounded-3xl rounded-bl-md bg-fundo px-4 py-2.5 ring-1 ring-marca/10">
                    <p>Claro! Eu falo em espanhol e você me ouve em português 🎉</p>
                  </div>
                </div>
              </div>
              <figcaption className="mt-3 text-center text-xs text-tinta-suave">Exemplo ilustrativo: cada pessoa lê no próprio idioma.</figcaption>
            </figure>
          </div>
        </section>

        {/* 2. O problema */}
        <section aria-labelledby="titulo-problema" className="bg-cartao py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 id="titulo-problema" className="surgir max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">Quando a língua é diferente, a conversa trava</h2>
            <p className="surgir mt-3 max-w-2xl text-tinta-suave">Falar com alguém de outro país deveria ser simples. Na prática, a barreira do idioma atrapalha justamente as conversas que mais importam.</p>
            <ul className="mt-10 grid gap-5 md:grid-cols-3">
              {PROBLEMAS.map((p) => (
                <li key={p.titulo} className="surgir rounded-3xl bg-fundo p-6 ring-1 ring-marca/10">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-acento-claro text-acento-escuro"><Icone nome={p.icone} /></span>
                  <h3 className="mt-4 text-lg font-extrabold">{p.titulo}</h3>
                  <p className="mt-1 text-tinta-suave">{p.texto}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 3. A solução */}
        <section id="o-que-e" aria-labelledby="titulo-solucao" className="scroll-mt-20 py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 md:grid-cols-2">
            <div>
              <h2 id="titulo-solucao" className="surgir text-3xl font-extrabold tracking-tight sm:text-4xl">O Junto traduz enquanto vocês conversam</h2>
              <p className="surgir mt-4 text-lg text-tinta-suave">Cada pessoa escreve e fala no próprio idioma. O Junto usa a inteligência artificial do Google Gemini para traduzir as mensagens e a voz nas chamadas, e o outro lado recebe tudo no idioma dele.</p>
              <p className="surgir mt-4 text-sm text-tinta-suave">A tradução é feita por inteligência artificial e pode errar. Para assuntos importantes, confirme com a outra pessoa.</p>
            </div>
            <div className="surgir rounded-3xl bg-marca p-7 text-white shadow-lg">
              <p className="text-sm font-bold uppercase tracking-wider text-white/75">Idiomas disponíveis</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {LANGUAGES.map((l) => <li key={l.code} lang={l.code} className="rounded-full bg-white/15 px-4 py-2 font-bold">{l.native}</li>)}
              </ul>
              <p className="mt-5 text-sm text-white/85">Escolha o seu no cadastro. Dá para trocar depois no perfil, e até no meio de uma chamada.</p>
            </div>
          </div>
        </section>

        {/* 4. Como funciona */}
        <section id="como-funciona" aria-labelledby="titulo-como" className="scroll-mt-20 bg-cartao py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 id="titulo-como" className="surgir text-3xl font-extrabold tracking-tight sm:text-4xl">Como funciona</h2>
            <ol className="mt-10 grid gap-5 md:grid-cols-3">
              {PASSOS.map((p, i) => (
                <li key={p.titulo} className="surgir relative rounded-3xl bg-fundo p-6 ring-1 ring-marca/10">
                  <span aria-hidden className="flex h-11 w-11 items-center justify-center rounded-full bg-marca text-lg font-extrabold text-white">{i + 1}</span>
                  <h3 className="mt-4 text-lg font-extrabold">{p.titulo}</h3>
                  <p className="mt-1 text-tinta-suave">{p.texto}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 5. Diferenciais */}
        <section aria-labelledby="titulo-diferenciais" className="py-20">
          <div className="mx-auto max-w-6xl px-5">
            <h2 id="titulo-diferenciais" className="surgir text-3xl font-extrabold tracking-tight sm:text-4xl">Feito para a conversa fluir</h2>
            <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {DIFERENCIAIS.map((d) => (
                <li key={d.titulo} className="surgir rounded-3xl bg-cartao p-6 shadow-sm ring-1 ring-marca/10">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-marca-clara text-realce"><Icone nome={d.icone} /></span>
                  <h3 className="mt-4 text-lg font-extrabold">{d.titulo}</h3>
                  <p className="mt-1 text-tinta-suave">{d.texto}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 6. Chamada final */}
        <section aria-labelledby="titulo-final" className="px-5 pb-20">
          <div className="surgir escuro relative mx-auto max-w-6xl overflow-hidden rounded-[2rem] bg-noite px-6 py-14 text-center text-white sm:px-12">
            <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-marca/50 blur-3xl" />
            <div aria-hidden className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-acento/30 blur-3xl" />
            <div className="relative">
              <div className="flex justify-center"><LogoMark size={52} tom="escuro" /></div>
              <h2 id="titulo-final" className="mx-auto mt-5 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">O mundo fica menor quando a comunicação aproxima.</h2>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Link href="/cadastro" className="rounded-full bg-acento px-7 py-3.5 font-bold text-noite shadow-md transition hover:-translate-y-0.5">Conhecer o Junto</Link>
                <Link href="/login" className="rounded-full px-7 py-3.5 font-bold text-white ring-1 ring-white/30 transition hover:bg-white/10">Já tenho conta</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 7. Rodapé */}
      <footer className="border-t border-marca/10 bg-cartao">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Logo size={30} />
            <p className="mt-3 text-sm text-tinta-suave">Converse com qualquer pessoa, cada um no seu idioma.</p>
          </div>
          <nav aria-label="Rodapé" className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm font-semibold">
            <Link href="/login" className="text-realce hover:underline">Entrar</Link>
            <Link href="/cadastro" className="text-realce hover:underline">Criar conta</Link>
            <Link href="/privacidade" className="text-realce hover:underline">Política de Privacidade</Link>
            <Link href="/termos" className="text-realce hover:underline">Termos de uso</Link>
          </nav>
        </div>
        <p className="border-t border-marca/10 px-5 py-4 text-center text-xs text-tinta-suave">Contato sobre seus dados: dentro do app, em Ajustes → Seus dados → Falar sobre meus dados.</p>
      </footer>
    </div>
  );
}
