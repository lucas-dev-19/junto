"use client";
import { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field } from "@/components/ui";
import { caminhoInterno } from "@/lib/redirect";

function Form() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(params.get("erro") === "link" ? "Link inválido ou expirado. Peça um novo." : null);
  const [busy, setBusy] = useState(false);
  const excluida = params.get("conta") === "excluida";

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setError("E-mail ou senha incorretos.");
    router.replace(caminhoInterno(params.get("next")));
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      {excluida && <p role="status" className="rounded-2xl bg-acento-claro px-4 py-2 text-sm font-semibold">Sua conta e seus dados foram excluídos.</p>}
      {params.get("fechado") === "1" && <p role="status" className="rounded-2xl bg-acento-claro px-4 py-2 text-sm font-semibold">O Junto foi fechado porque as permissões não foram dadas. Entre de novo quando quiser permitir.</p>}
      <Field label="E-mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Field label="Senha" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p role="alert" className="text-sm font-semibold text-perigo">{error}</p>}
      <Button type="submit" disabled={busy} className="w-full">{busy ? "Entrando…" : "Entrar"}</Button>
      <p className="flex justify-between text-sm"><Link className="font-semibold text-realce" href="/recuperar">Esqueci a senha</Link><Link className="font-semibold text-realce" href="/cadastro">Criar conta</Link></p>
      <p className="text-center text-xs"><Link className="text-tinta-suave underline" href="/privacidade">Política de Privacidade</Link></p>
    </form>
  );
}
export default function LoginPage() {
  return <AuthShell title="Que bom te ver" subtitle="Entre para continuar suas conversas."><Suspense><Form /></Suspense></AuthShell>;
}
