"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui";

export default function SettingsPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [blocked, setBlocked] = useState<{ blocked_id: string; name: string }[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from("blocks").select("blocked_id");
    const ids = (data ?? []).map((b) => b.blocked_id);
    // perfis de bloqueados ficam ocultos pela RLS; mostramos pelo id curto
    setBlocked(ids.map((id) => ({ blocked_id: id, name: `Usuário ${id.slice(0, 6)}` })));
  }, [supabase]);
  useEffect(() => { load(); }, [load]);
  async function unblock(id: string) { await supabase.from("blocks").delete().eq("blocked_id", id); load(); }
  async function logout() { await supabase.auth.signOut(); router.replace("/login"); router.refresh(); }
  return (
    <div className="flex-1 overflow-y-auto p-5"><div className="mx-auto max-w-md space-y-8">
      <Link href="/" className="text-sm font-bold text-marinho md:hidden">← Conversas</Link>
      <h1 className="text-2xl font-extrabold">Ajustes</h1>
      <section className="rounded-3xl bg-white p-5 ring-1 ring-marinho/10"><h2 className="font-extrabold">Privacidade e áudio</h2>
        <p className="mt-2 text-sm text-tinta-suave">Em chamadas com tradução, o áudio do seu interlocutor é enviado ao provedor de tradução (Google Gemini) para ser traduzido em tempo real. O Junto não grava as chamadas. As mensagens de texto são guardadas no Junto e enviadas ao provedor para tradução. No plano gratuito do Gemini, o Google pode usar esse conteúdo para melhorar os próprios produtos. As conversas não têm criptografia de ponta a ponta.</p></section>
      <section><h2 className="mb-2 font-extrabold">Bloqueados</h2>
        {blocked.length === 0 ? <p className="text-tinta-suave">Ninguém bloqueado.</p> : <ul className="space-y-1">{blocked.map((b) => <li key={b.blocked_id} className="flex items-center justify-between rounded-2xl bg-white p-3"><span>{b.name}</span><Button variant="soft" onClick={() => unblock(b.blocked_id)}>Desbloquear</Button></li>)}</ul>}</section>
      <Button variant="danger" onClick={logout}>Sair da conta</Button>
    </div></div>
  );
}
