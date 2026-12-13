"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { Avatar, Button, COR_AVATAR_PADRAO } from "./ui";

/** grupo: nome do grupo quando a chamada começou num grupo (0018). */
type Incoming = { id: string; name: string; color: string; photo: string | null; invite: boolean; grupo: string | null };

export function IncomingCall({ me, onAccepted }: { me: Profile; onAccepted(id: string): void }) {
  const supabase = useMemo(() => createClient(), []);
  const [call, setCall] = useState<Incoming | null>(null);
  /** Chamadas de grupo que a pessoa dispensou: a consulta periódica não mostra de novo. */
  const dispensadas = useRef(new Set<string>());

  useEffect(() => {
    const grupoDe = async (conversationId: string | null | undefined) => {
      if (!conversationId) return null;
      const { data } = await supabase.from("conversations").select("grupo, nome").eq("id", conversationId).maybeSingle();
      return data?.grupo ? (data.nome as string | null) ?? "Grupo" : null;
    };
    const ch = supabase.channel(`incoming:${me.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "calls", filter: `callee_id=eq.${me.id}` }, async (p) => {
        const row = p.new as { id: string; caller_id: string; status: string; conversation_id: string };
        if (row.status !== "ringing") return;
        const [{ data }, grupo] = await Promise.all([
          supabase.from("profiles").select("display_name, avatar_color, avatar_path").eq("id", row.caller_id).single(),
          grupoDe(row.conversation_id),
        ]);
        setCall({ id: row.id, name: data?.display_name ?? "Alguém", color: data?.avatar_color ?? COR_AVATAR_PADRAO, photo: data?.avatar_path ?? null, invite: false, grupo });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "calls", filter: `callee_id=eq.${me.id}` }, (p) => {
        const row = p.new as { id: string; status: string };
        setCall((c) => (c && c.id === row.id && row.status !== "ringing" ? null : c));
        // Avisa o número de chamadas perdidas na aba Chamadas.
        if (row.status !== "ringing" && row.status !== "active") window.dispatchEvent(new Event("junto:chamadas"));
      })
      .subscribe();
    // Convites para entrar numa chamada em grupo ficam em canal próprio: se a tabela ainda não existir, as chamadas 1:1 não são afetadas.
    const inv = supabase.channel(`invites:${me.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "call_invites", filter: `user_id=eq.${me.id}` }, async (p) => {
        const row = p.new as { call_id: string; invited_by: string };
        const [{ data }, { data: k }] = await Promise.all([
          supabase.from("profiles").select("display_name, avatar_color, avatar_path").eq("id", row.invited_by).single(),
          supabase.from("calls").select("conversation_id").eq("id", row.call_id).maybeSingle(),
        ]);
        const grupo = await grupoDe(k?.conversation_id as string | undefined);
        setCall({ id: row.call_id, name: data?.display_name ?? "Alguém", color: data?.avatar_color ?? COR_AVATAR_PADRAO, photo: data?.avatar_path ?? null, invite: true, grupo });
      })
      .subscribe();
    // Rede de segurança: se o Realtime perder o aviso (queda de conexão), uma consulta leve a cada 15 s (aba visível) acha a chamada tocando.
    const poll = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const since = new Date(Date.now() - 40_000).toISOString();
      const { data } = await supabase.from("calls").select("id, caller_id, conversation_id").eq("callee_id", me.id).eq("status", "ringing").gt("created_at", since).limit(1);
      const row = data?.[0];
      if (!row || dispensadas.current.has(row.id)) return;
      const [{ data: p }, grupo] = await Promise.all([
        supabase.from("profiles").select("display_name, avatar_color, avatar_path").eq("id", row.caller_id).single(),
        grupoDe(row.conversation_id as string),
      ]);
      setCall((c) => c ?? { id: row.id, name: p?.display_name ?? "Alguém", color: p?.avatar_color ?? COR_AVATAR_PADRAO, photo: p?.avatar_path ?? null, invite: false, grupo });
    }, 15_000);
    return () => { clearInterval(poll); supabase.removeChannel(ch); supabase.removeChannel(inv); };
  }, [supabase, me.id]);

  // Convite (e chamada de grupo) parado some sozinho depois de 45 s: no grupo, outra pessoa pode ter atendido e a
  // chamada continua "tocando" para quem não atendeu.
  useEffect(() => {
    if (!call || (!call.invite && !call.grupo)) return;
    const t = setTimeout(() => setCall((c) => (c && c.id === call.id ? null : c)), 45_000);
    return () => clearTimeout(t);
  }, [call]);

  if (!call) return null;
  const answer = async (accept: boolean) => {
    const { id, invite, grupo } = call; setCall(null);
    if (!accept) dispensadas.current.add(id);
    if (invite) {
      // O convite continua valendo como acesso à chamada; recusar apaga o convite.
      if (!accept) await supabase.from("call_invites").delete().eq("call_id", id).eq("user_id", me.id);
      else onAccepted(id);
      return;
    }
    // No grupo, recusar só tira o aviso desta pessoa: a chamada continua para os outros.
    if (grupo && !accept) return;
    // Se a chamada já terminou (quem ligou desistiu), o banco recusa: não abre uma chamada morta.
    const { error } = await supabase.from("calls").update(accept ? { status: "active", answered_at: new Date().toISOString() } : { status: "declined", ended_at: new Date().toISOString() }).eq("id", id);
    if (accept && !error) onAccepted(id);
  };
  return (
    <div role="alertdialog" aria-label={call.invite ? "Convite para chamada" : "Chamada recebida"} className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-md items-center gap-3 escuro rounded-3xl bg-noite p-4 text-white shadow-xl">
      <span className="pulso rounded-full"><Avatar name={call.name} color={call.color} photo={call.photo} size={48} /></span>
      <div className="flex-1"><p className="font-extrabold">{call.name}</p><p className="text-sm text-white/70">{call.grupo ? `Chamada no grupo ${call.grupo}` : call.invite ? "te convidou para uma chamada" : "Chamada recebida"}</p></div>
      <Button variant="danger" onClick={() => answer(false)}>Recusar</Button>
      <Button variant="claro" onClick={() => answer(true)}>{call.invite ? "Entrar" : "Atender"}</Button>
    </div>
  );
}
