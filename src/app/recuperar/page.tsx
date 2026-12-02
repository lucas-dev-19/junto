"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field } from "@/components/ui";

export default function RecoverPage() {
  const [email, setEmail] = useState(""); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/redefinir-senha` });
    setBusy(false); setSent(true); // resposta igual exista ou não a conta (evita enumeração)
  }
  return (
    <AuthShell title="Recuperar senha" subtitle="Enviaremos um link para você criar uma nova senha.">
      {sent ? <p>Se existir uma conta com esse e-mail, o link já está a caminho. <Link className="font-semibold text-marinho" href="/login">Voltar</Link></p> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="E-mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Enviando…" : "Enviar link"}</Button>
        </form>)}
    </AuthShell>
  );
}
