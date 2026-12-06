"use client";
import { useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/AuthShell";
import { caminhoInterno } from "@/lib/redirect";
import { PedidoDePermissoes } from "@/components/PedidoDePermissoes";
import { ExcluirConta } from "@/components/ExcluirConta";

/**
 * Quem ainda não aceitou a política em vigor (conta antiga ou política nova) passa por aqui antes de usar o app.
 * Mesmo pedido da primeira entrada: Permitir (aceite + microfone e câmera) ou Não permitir (o Junto fecha).
 */
export default function AceitarPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  // A página é pública no middleware (fica sob /privacidade); sem login, vai para o login e volta.
  useEffect(() => { void supabase.auth.getUser().then(({ data }) => { if (!data.user) router.replace(`/login?next=${encodeURIComponent("/privacidade/aceitar" + location.search)}`); }); }, [supabase, router]);

  function pronto() {
    // Volta para onde a pessoa ia (ex.: o link da chamada). Só caminhos deste site.
    router.replace(caminhoInterno(new URLSearchParams(location.search).get("next"))); router.refresh();
  }

  return (
    <AuthShell title="Antes de começar" subtitle="O Junto precisa da sua permissão para:">
      <PedidoDePermissoes precisaAceite onPronto={pronto} />
      <p className="mt-4 text-sm"><Link href="/privacidade" className="font-semibold text-realce underline">Ler a Política de Privacidade completa</Link></p>
      <details className="mt-6 border-t border-marca/10 pt-4 text-sm text-tinta-suave">
        <summary className="cursor-pointer font-semibold">Prefere apagar a conta?</summary>
        <div className="mt-3"><ExcluirConta /></div>
      </details>
    </AuthShell>
  );
}
