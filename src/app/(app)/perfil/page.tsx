"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { LANGUAGES } from "@/lib/languages";
import { Avatar, Button, Field } from "@/components/ui";

const COLORS = ["#1F3A5F", "#2F5D8A", "#4A6B4F", "#3D6B62", "#56677F"];

export default function ProfilePage() {
  const supabase = useMemo(() => createClient(), []);
  const [p, setP] = useState<{ id: string; username: string; display_name: string; primary_language: string; avatar_color: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { (async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) { const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single(); setP(data); }
  })(); }, [supabase]);
  if (!p) return <div className="m-auto text-tinta-suave">Carregando…</div>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    const name = p.display_name.trim();
    if (!name || name.length > 60) return setMsg("Informe um nome de até 60 caracteres.");
    const { error } = await supabase.from("profiles").update({ display_name: name, primary_language: p.primary_language, avatar_color: p.avatar_color, updated_at: new Date().toISOString() }).eq("id", p.id);
    setMsg(error ? "Não foi possível salvar." : "Perfil salvo. Mensagens novas já chegam no idioma escolhido.");
  }
  return (
    <div className="flex-1 overflow-y-auto p-5"><form onSubmit={save} className="mx-auto max-w-md space-y-5">
      <Link href="/" className="text-sm font-bold text-marinho md:hidden">← Conversas</Link>
      <div className="flex items-center gap-4"><Avatar name={p.display_name || "?"} color={p.avatar_color} size={64} /><div><h1 className="text-2xl font-extrabold">Seu perfil</h1><p className="text-tinta-suave">@{p.username}</p></div></div>
      <Field label="Nome" value={p.display_name} maxLength={60} onChange={(e) => setP({ ...p, display_name: e.target.value })} />
      <label className="block text-sm font-semibold">Idioma principal
        <select className="mt-1 w-full rounded-2xl border border-marinho/20 bg-white px-4 py-3 font-normal" value={p.primary_language} onChange={(e) => setP({ ...p, primary_language: e.target.value })}>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}</select></label>
      <fieldset><legend className="text-sm font-semibold">Cor</legend><div className="mt-2 flex gap-2">
        {COLORS.map((c) => <button type="button" key={c} aria-label={`Cor ${c}`} aria-pressed={p.avatar_color === c} onClick={() => setP({ ...p, avatar_color: c })} className="h-9 w-9 rounded-full ring-offset-2" style={{ background: c, outline: p.avatar_color === c ? "3px solid var(--color-tinta)" : "none" }} />)}</div></fieldset>
      {msg && <p role="status" className="text-sm font-semibold text-salvia-escura">{msg}</p>}
      <Button type="submit">Salvar</Button>
    </form></div>
  );
}
