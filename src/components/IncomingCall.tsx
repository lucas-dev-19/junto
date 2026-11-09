"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { Avatar, Button } from "./ui";

type Incoming = { id: string; caller_id: string; name: string; color: string };

export function IncomingCall({ me, onAccepted }: { me: Profile; onAccepted(id: string): void }) {
  const supabase = useMemo(() => createClient(), []);
  const [call, setCall] = useState<Incoming | null>(null);

  useEffect(() => {
    const ch = supabase.channel(`incoming:${me.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "calls", filter: `callee_id=eq.${me.id}` }, async (p) => {
        const row = p.new as { id: string; caller_id: string; status: string };
        if (row.status !== "ringing") return;
        const { data } = await supabase.from("profiles").select("display_name, avatar_color").eq("id", row.caller_id).single();
        setCall({ id: row.id, caller_id: row.caller_id, name: data?.display_name ?? "Alguém", color: data?.avatar_color ?? "#8263DC" });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "calls", filter: `callee_id=eq.${me.id}` }, (p) => {
        const row = p.new as { id: string; status: string };
        setCall((c) => (c && c.id === row.id && row.status !== "ringing" ? null : c));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [supabase, me.id]);

  if (!call) return null;
  const answer = async (accept: boolean) => {
    const id = call.id; setCall(null);
    await supabase.from("calls").update(accept ? { status: "active", answered_at: new Date().toISOString() } : { status: "declined", ended_at: new Date().toISOString() }).eq("id", id);
    if (accept) onAccepted(id);
  };
  return (
    <div role="alertdialog" aria-label="Chamada recebida" className="fixed inset-x-4 top-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-3xl bg-tinta p-4 text-white shadow-xl">
      <span className="pulso rounded-full"><Avatar name={call.name} color={call.color} size={48} /></span>
      <div className="flex-1"><p className="font-extrabold">{call.name}</p><p className="text-sm text-white/70">Chamada de voz recebida</p></div>
      <Button variant="danger" onClick={() => answer(false)}>Recusar</Button>
      <Button onClick={() => answer(true)}>Atender</Button>
    </div>
  );
}
