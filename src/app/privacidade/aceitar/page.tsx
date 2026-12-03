"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/AuthShell";
import { Button } from "@/components/ui";
import { VERSAO_PRIVACIDADE } from "@/lib/privacidade";
import { caminhoInterno } from "@/lib/redirect";
import { CaixasDeAceite } from "@/components/CaixasDeAceite";
import { ExcluirConta } from "@/components/ExcluirConta";

/** Contas criadas antes da política (ou quando a política muda) aceitam aqui antes de usar o app. */
export default function AceitarPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [aceite, setAceite] = useState({ politica: false, idade: false });
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // A página é pública no middleware (fica sob /privacidade); sem login, vai para o login e volta.
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => { if (!data.user) router.replace(`/login?next=${encodeURIComponent("/privacidade/aceitar" + location.search)}`); }); }, [supabase, router]);

  async function aceitar(e: React.FormEvent) {
    e.preventDefault(); setErro(null);
    if (!aceite.politica || !aceite.idade) return setErro("Marque as duas opções para continuar.");
    setBusy(true);
    const { error } = await supabase.rpc("aceitar_privacidade", { p_versao: VERSAO_PRIVACIDADE });
    setBusy(false);
    if (error) return setErro("Não foi possível registrar. Tente de novo.");
    // Volta para onde a pessoa ia (ex.: o link da chamada). Só caminhos deste site.
    router.replace(caminhoInterno(new URLSearchParams(location.search).get("next"))); router.refresh();
  }
  async function sair() { await supabase.auth.signOut(); router.replace("/login"); router.refresh(); }

  return (
    <AuthShell title="Antes de continuar" subtitle="Atualizamos a forma de cuidar dos seus dados, de acordo com a LGPD.">
      <form onSubmit={aceitar} className="space-y-4">
        <ul className="space-y-2 rounded-2xl bg-salvia-clara p-4 text-sm">
          <li>• As traduções passam pelo Google Gemini. No plano gratuito, o Google pode usar o conteúdo para melhorar os produtos dele.</li>
          <li>• Os dados ficam em servidores nos Estados Unidos.</li>
          <li>• Você pode baixar seus dados e excluir a conta em Ajustes.</li>
        </ul>
        <CaixasDeAceite valor={aceite} onChange={setAceite} />
        {erro && <p role="alert" className="text-sm font-semibold text-perigo">{erro}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Registrando…" : "Aceitar e continuar"}</Button>
        <p className="text-sm text-tinta-suave"><Link href="/privacidade" className="font-semibold text-realce underline">Ler a política completa</Link></p>
      </form>
      <div className="mt-8 space-y-3 border-t border-marinho/10 pt-5">
        <p className="text-sm text-tinta-suave">Não concorda? Você pode <button type="button" onClick={sair} className="font-semibold text-realce underline">sair</button> ou apagar a conta agora, sem aceitar nada.</p>
        <ExcluirConta />
      </div>
    </AuthShell>
  );
}
