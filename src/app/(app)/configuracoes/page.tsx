"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui";
import { SeusDados } from "@/components/SeusDados";
import { NotificacoesEApp } from "@/components/NotificacoesEApp";
import { desativarNotificacoes } from "@/lib/push-cliente";
import { OPCOES_TEMA, aplicarTema, escolhaSalva, type EscolhaTema } from "@/lib/tema";

export default function SettingsPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [tema, setTema] = useState<EscolhaTema>("sistema");
  useEffect(() => { setTema(escolhaSalva()); }, []);
  function escolherTema(t: EscolhaTema) { setTema(t); aplicarTema(t); }
  const [blocked, setBlocked] = useState<{ blocked_id: string; name: string }[]>([]);
  const load = useCallback(async () => {
    const { data } = await supabase.from("blocks").select("blocked_id");
    const ids = (data ?? []).map((b) => b.blocked_id);
    // perfis de bloqueados ficam ocultos pela RLS; mostramos pelo id curto
    setBlocked(ids.map((id) => ({ blocked_id: id, name: `Usuário ${id.slice(0, 6)}` })));
  }, [supabase]);
  useEffect(() => { load(); }, [load]);
  async function unblock(id: string) { await supabase.from("blocks").delete().eq("blocked_id", id); load(); }
  // Ao sair, este aparelho para de receber os avisos da conta.
  async function logout() { await desativarNotificacoes(supabase); await supabase.auth.signOut(); router.replace("/login"); router.refresh(); }
  return (
    <div className="flex-1 overflow-y-auto p-5"><div className="mx-auto max-w-md space-y-8">
      <h1 className="text-2xl font-extrabold">Ajustes</h1>
      <section className="rounded-3xl bg-cartao p-5 ring-1 ring-marca/10"><h2 className="font-extrabold">Aparência</h2>
        <p className="mt-1 text-sm text-tinta-suave">No automático, o Junto acompanha o modo claro ou escuro do seu aparelho.</p>
        <div role="radiogroup" aria-label="Aparência" className="mt-3 grid grid-cols-3 gap-2">
          {OPCOES_TEMA.map((o) => (
            <button key={o.valor} type="button" role="radio" aria-checked={tema === o.valor} onClick={() => escolherTema(o.valor)}
              className={`rounded-2xl px-3 py-2.5 text-sm font-bold transition ${tema === o.valor ? "bg-marca text-white shadow-sm" : "bg-fundo hover:bg-acento-claro"}`}>{o.nome}</button>
          ))}
        </div></section>
      <NotificacoesEApp />
      <section><h2 className="mb-2 font-extrabold">Bloqueados</h2>
        {blocked.length === 0 ? <p className="text-tinta-suave">Ninguém bloqueado.</p> : <ul className="space-y-1">{blocked.map((b) => <li key={b.blocked_id} className="flex items-center justify-between rounded-2xl bg-cartao p-3"><span>{b.name}</span><Button variant="soft" onClick={() => unblock(b.blocked_id)}>Desbloquear</Button></li>)}</ul>}</section>
      <SeusDados />
      <Button variant="soft" onClick={logout}>Sair da conta</Button>
    </div></div>
  );
}
