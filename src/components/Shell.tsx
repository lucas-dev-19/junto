"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Overview, Profile } from "@/lib/types";
import { Logo } from "./Logo";
import { Avatar, Button } from "./ui";
import { IncomingCall } from "./IncomingCall";

export function Shell({ me, children }: { me: Profile; children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const pathname = usePathname();
  const router = useRouter();
  const [convs, setConvs] = useState<Overview[]>([]);
  const [q, setQ] = useState("");
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);

  const load = useCallback(async () => {
    const [{ data }, { count }] = await Promise.all([
      supabase.rpc("conversation_overview"),
      supabase.from("friendships").select("id", { count: "exact", head: true }).eq("addressee_id", me.id).eq("status", "pending"),
    ]);
    setConvs(((data ?? []) as Overview[]).map((c) => ({ ...c, unread: Number(c.unread) })));
    setPending(count ?? 0);
  }, [supabase, me.id]);

  // Vários eventos seguidos viram uma única recarga.
  const loadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scheduleLoad = useCallback(() => { clearTimeout(loadTimer.current); loadTimer.current = setTimeout(load, 400); }, [load]);

  useEffect(() => {
    void load();
    // Rede de segurança: se algum evento do Realtime se perder, a lista se corrige sozinha em até 60 s (aba visível).
    const poll = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => { clearInterval(poll); clearTimeout(loadTimer.current); };
  }, [load]);

  // Todas as assinaturas são FILTRADAS por algo só meu (meu id ou minhas conversas). Assinar a tabela inteira obrigaria o
  // Realtime a checar cada mensagem do sistema contra todos os usuários conectados: não escala.
  const convKey = useMemo(() => convs.map((c) => c.conversation_id).sort().join(","), [convs]);
  useEffect(() => {
    const ids = convKey ? convKey.split(",") : [];
    const pg = "postgres_changes" as const;
    let ch = supabase.channel(`shell:${me.id}`)
      .on(pg, { event: "*", schema: "public", table: "conversation_members", filter: `user_id=eq.${me.id}` }, scheduleLoad)
      .on(pg, { event: "*", schema: "public", table: "friendships", filter: `addressee_id=eq.${me.id}` }, scheduleLoad)
      .on(pg, { event: "*", schema: "public", table: "friendships", filter: `requester_id=eq.${me.id}` }, scheduleLoad);
    // O filtro "in" aceita até 100 valores: agrupamos as conversas em blocos de 100 (até 500; além disso vale a recarga periódica).
    for (let i = 0; i < ids.length && i < 500; i += 100) {
      ch = ch.on(pg, { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=in.(${ids.slice(i, i + 100).join(",")})` }, scheduleLoad);
    }
    ch.subscribe((st) => setOnline(st === "SUBSCRIBED"));
    return () => { supabase.removeChannel(ch); };
  }, [supabase, me.id, convKey, scheduleLoad]);

  // Celular: uma coluna só. A lista de conversas é a tela inicial; qualquer outra (chat, chamada, Contatos, Perfil,
  // Ajustes) ocupa a tela toda. Antes só chat e chamada apareciam, e as abas do rodapé não abriam nada no celular.
  const naLista = pathname === "/";
  const naAba = ABAS.some((a) => a.href === pathname);
  const filtered = convs.filter((c) => (c.other_name + c.other_username).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="flex h-dvh">
      <aside className={`${naLista ? "flex" : "hidden md:flex"} w-full flex-col border-r border-marinho/10 bg-cartao md:w-80 md:shrink-0`}>
        <header className="flex items-center justify-between p-4"><Logo size={30} />
          <span className={`flex items-center gap-1.5 text-xs font-semibold ${online ? "text-tinta-suave" : "text-perigo"}`}>
            <span className={`h-2 w-2 rounded-full ${online ? "bg-salvia-escura" : "bg-perigo pulso"}`} />{online ? "Online" : "Reconectando…"}
          </span>
        </header>
        <div className="px-4"><input aria-label="Buscar conversas" placeholder="Buscar conversas" value={q} onChange={(e) => setQ(e.target.value)} className="w-full rounded-full bg-fundo px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-marinho/40" /></div>
        <nav className="mt-3 flex-1 overflow-y-auto px-2">
          {filtered.length === 0 && <p className="p-4 text-sm text-tinta-suave">{convs.length ? "Nenhuma conversa encontrada." : "Ainda sem conversas. Adicione um amigo em Contatos para começar."}</p>}
          {filtered.map((c) => (
            <Link key={c.conversation_id} href={`/c/${c.conversation_id}`} className={`flex items-center gap-3 rounded-2xl p-3 ${pathname === `/c/${c.conversation_id}` ? "bg-marinho-claro" : "hover:bg-salvia-clara"}`}>
              <Avatar name={c.other_name} color={c.other_color} photo={c.other_photo} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{c.other_name}</span>
                <span className="block truncate text-sm text-tinta-suave">{c.last_text ?? "Diga olá 👋"}</span>
              </span>
              {c.unread > 0 && <span aria-label={`${c.unread} não lidas`} className="rounded-full bg-salvia-escura px-2 py-0.5 text-xs font-extrabold text-white">{c.unread}</span>}
            </Link>
          ))}
        </nav>
        <Abas pathname={pathname} pending={pending} />
      </aside>
      <main className={`${naLista ? "hidden md:flex" : "flex"} min-w-0 flex-1 flex-col`}>
        {children}
        {/* Celular: nas abas (Contatos, Perfil, Ajustes) a barra continua embaixo, com Conversas para voltar. */}
        {naAba && <div className="md:hidden"><Abas pathname={pathname} pending={pending} conversas /></div>}
      </main>
      <IncomingCall me={me} onAccepted={(id) => router.push(`/chamada/${id}`)} />
    </div>
  );
}

const ABAS = [
  { href: "/contatos", nome: "Contatos" },
  { href: "/perfil", nome: "Perfil" },
  { href: "/configuracoes", nome: "Ajustes" },
];

/** Barra de abas. No celular, dentro das abas, ganha "Conversas" para voltar à lista. */
function Abas({ pathname, pending, conversas = false }: { pathname: string; pending: number; conversas?: boolean }) {
  const itens = conversas ? [{ href: "/", nome: "Conversas" }, ...ABAS] : ABAS;
  return (
    <nav aria-label="Abas" className="flex items-center gap-1 border-t border-marinho/10 bg-cartao p-3 text-sm font-bold" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
      {itens.map((a) => {
        const ativa = pathname === a.href;
        return (
          <Link key={a.href} href={a.href} aria-current={ativa ? "page" : undefined}
            className={`relative flex-1 rounded-full px-2 py-2 text-center transition ${ativa ? "bg-marinho-claro text-realce" : "hover:bg-salvia-clara"}`}>
            {a.nome}{a.href === "/contatos" && pending > 0 && <span className="ml-1 rounded-full bg-salvia px-1.5 text-xs text-noite">{pending}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
export { Button };
