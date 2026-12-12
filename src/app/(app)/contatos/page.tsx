"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { Avatar, Button } from "@/components/ui";
import { Icone } from "@/components/Icone";
import { languageName } from "@/lib/languages";
import { CriarGrupo } from "@/components/Grupos";
import { MIN_AMIGOS_GRUPO } from "@/lib/grupos";

type Friendship = { id: string; requester_id: string; addressee_id: string; status: "pending" | "accepted" | "declined" };

export default function ContactsPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [meId, setMeId] = useState<string | null>(null);
  const [fs, setFs] = useState<Friendship[]>([]);
  const [people, setPeople] = useState<Record<string, Profile>>({});
  const [q, setQ] = useState(""); const [results, setResults] = useState<Profile[]>([]);
  const [invite, setInvite] = useState<string | null>(null); const [msg, setMsg] = useState<string | null>(null);
  // Compartilhar do sistema (celular): só existe em alguns navegadores; conferido depois de abrir (evita diferença com o servidor).
  const [podeCompartilhar, setPodeCompartilhar] = useState(false);
  const [criandoGrupo, setCriandoGrupo] = useState(false);
  useEffect(() => { setPodeCompartilhar(typeof navigator.share === "function"); }, []);

  const load = useCallback(async () => {
    // Sessão local: o middleware já validou o login; evita outra ida ao Supabase ao abrir a aba.
    const { data: { session } } = await supabase.auth.getSession(); const user = session?.user;
    if (!user) return;
    setMeId(user.id);
    const { data } = await supabase.from("friendships").select("*").neq("status", "declined");
    const list = (data ?? []) as Friendship[];
    setFs(list);
    const ids = [...new Set(list.flatMap((f) => [f.requester_id, f.addressee_id]))].filter((i) => i !== user.id);
    if (ids.length) {
      const { data: ps } = await supabase.from("profiles").select("id, username, display_name, primary_language, avatar_color, avatar_path").in("id", ids);
      setPeople(Object.fromEntries(((ps ?? []) as Profile[]).map((p) => [p.id, p])));
    }
  }, [supabase]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const term = q.trim().replace(/[%*,()\\]/g, "");
    if (term.length < 2) { setResults([]); return; }
    const t = setTimeout(async () => {
      const { data } = await supabase.from("profiles").select("id, username, display_name, primary_language, avatar_color, avatar_path").or(`username.ilike.*${term}*,display_name.ilike.*${term}*`).neq("id", meId ?? "").limit(10);
      setResults((data ?? []) as Profile[]);
    }, 250);
    return () => clearTimeout(t);
  }, [q, supabase, meId]);

  const stateWith = (id: string) => fs.find((f) => f.requester_id === id || f.addressee_id === id);
  async function add(id: string) {
    const { error } = await supabase.from("friendships").insert({ requester_id: meId, addressee_id: id });
    setMsg(error ? "Não foi possível enviar o pedido." : "Pedido enviado."); load();
  }
  async function respond(id: string, status: "accepted" | "declined") { await supabase.from("friendships").update({ status }).eq("id", id); load(); }
  async function chat(id: string) {
    const { data, error } = await supabase.rpc("start_conversation", { other: id });
    if (error) return setMsg("Não foi possível abrir a conversa.");
    router.push(`/c/${data}`);
  }
  async function makeInvite() {
    const { data, error } = await supabase.from("invites").insert({ inviter_id: meId }).select("code").single();
    if (error || !data) return setMsg("Não foi possível criar o convite.");
    setInvite(`${location.origin}/convite/${data.code}`);
  }

  const incoming = fs.filter((f) => f.status === "pending" && f.addressee_id === meId);
  const outgoing = fs.filter((f) => f.status === "pending" && f.requester_id === meId);
  const friends = fs.filter((f) => f.status === "accepted");
  const otherOf = (f: Friendship) => people[f.requester_id === meId ? f.addressee_id : f.requester_id];

  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="mx-auto max-w-xl space-y-8">
        <h1 className="text-2xl font-extrabold">Contatos</h1>
        {msg && <p role="status" className="rounded-2xl bg-acento-claro px-4 py-2 text-sm font-semibold">{msg}</p>}

        <section className="rounded-3xl bg-marca p-5 text-white shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><Icone nome="link" />Convidar um amigo</h2>
          <p className="mt-1 text-sm text-white/85">Crie um link e mande para a pessoa (WhatsApp, e-mail…). Quando ela abrir, vocês viram amigos no Junto. O link vale 7 dias.</p>
          {invite ? (
            <div className="mt-3 space-y-2">
              <input readOnly value={invite} aria-label="Link de convite" className="w-full rounded-full bg-white/15 px-4 py-2 text-sm text-white outline-none" onFocus={(e) => e.currentTarget.select()} />
              <div className="flex gap-2">
                <Button variant="claro" className="flex-1" onClick={() => navigator.clipboard.writeText(invite).then(() => setMsg("Link copiado. Agora é só colar e mandar."))}>Copiar link</Button>
                {podeCompartilhar && <Button variant="claro" className="flex-1" onClick={() => navigator.share({ title: "Junto", text: "Vamos conversar no Junto, cada um no seu idioma:", url: invite }).catch(() => {})}>Compartilhar</Button>}
              </div>
            </div>
          ) : <Button variant="claro" className="mt-3" onClick={makeInvite}>Criar link de convite</Button>}
        </section>

        <section>
          <h2 className="mb-2 font-extrabold">Encontrar quem já usa o Junto</h2>
          <input aria-label="Buscar pessoas" placeholder="Digite o nome ou @usuário" value={q} onChange={(e) => setQ(e.target.value)} className="w-full rounded-full bg-cartao px-5 py-3 ring-1 ring-marca/15 outline-none focus:ring-2 focus:ring-marca" />
          <ul className="mt-2 space-y-1">
            {results.map((p) => { const s = stateWith(p.id); return (
              <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-cartao p-3">
                <Avatar name={p.display_name} color={p.avatar_color} photo={p.avatar_path} /><span className="flex-1"><b>{p.display_name}</b><span className="block text-sm text-tinta-suave">@{p.username} · {languageName(p.primary_language)}</span></span>
                {!s ? <Button variant="soft" onClick={() => add(p.id)}>Adicionar amigo</Button> : <span className="text-sm text-tinta-suave">{s.status === "accepted" ? "Já é amigo" : "Pedido enviado"}</span>}
              </li>); })}
          </ul>
        </section>

        {incoming.length > 0 && <section><h2 className="mb-2 font-extrabold">Querem ser seus amigos</h2><ul className="space-y-1">
          {incoming.map((f) => { const p = otherOf(f); return (
            <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-cartao p-3"><Avatar name={p?.display_name ?? "?"} color={p?.avatar_color} photo={p?.avatar_path} /><span className="flex-1 font-bold">{p?.display_name ?? "Alguém"}</span>
              <Button onClick={() => respond(f.id, "accepted")}>Aceitar</Button><Button variant="soft" onClick={() => respond(f.id, "declined")}>Recusar</Button></li>); })}</ul></section>}

        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="font-extrabold">Seus amigos</h2>
            {friends.length >= MIN_AMIGOS_GRUPO && (
              <Button variant="soft" onClick={() => setCriandoGrupo(true)} className="flex items-center gap-1.5 px-4"><Icone nome="people" className="h-[18px] w-[18px]" />Criar grupo</Button>
            )}
          </div>
          {friends.length === 0 ? <p className="text-tinta-suave">Você ainda não tem amigos aqui. Crie um link de convite acima e mande para alguém.</p> : <ul className="space-y-1">
            {friends.map((f) => { const p = otherOf(f); return (
              <li key={f.id} className="flex items-center gap-3 rounded-2xl bg-cartao p-3"><Avatar name={p?.display_name ?? "?"} color={p?.avatar_color} photo={p?.avatar_path} /><span className="flex-1"><b>{p?.display_name}</b><span className="block text-sm text-tinta-suave">{p ? languageName(p.primary_language) : ""}</span></span>
                {p && <Button variant="soft" onClick={() => chat(p.id)}>Conversar</Button>}</li>); })}</ul>}
          {friends.length >= MIN_AMIGOS_GRUPO && <p className="mt-2 text-sm text-tinta-suave">Em grupo, até 4 pessoas conversam e fazem chamadas juntas, cada uma no seu idioma.</p>}
          {outgoing.length > 0 && <p className="mt-2 text-sm text-tinta-suave">{outgoing.length === 1 ? "1 pedido de amizade esperando resposta." : `${outgoing.length} pedidos de amizade esperando resposta.`}</p>}
        </section>

      </div>
      {criandoGrupo && <CriarGrupo amigos={friends.map(otherOf).filter((p): p is Profile => !!p).sort((a, b) => a.display_name.localeCompare(b.display_name, "pt-BR"))} onClose={() => setCriandoGrupo(false)} />}
    </div>
  );
}
