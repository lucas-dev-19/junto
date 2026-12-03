"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field } from "@/components/ui";

export default function RecoverPage() {
  const [email, setEmail] = useState(""); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErro(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${location.origin}/auth/callback?next=/redefinir-senha` });
    setBusy(false);
    // Conta inexistente não gera erro no Supabase: a resposta continua igual exista ou não a conta (evita enumeração).
    // Erro aqui é limite de envio ou falha do servidor de e-mail: a pessoa precisa saber que o link NÃO saiu.
    if (error) return setErro(error.status === 429 ? "Muitos pedidos de e-mail agora. Espere alguns minutos e tente de novo." : "Não foi possível enviar o e-mail agora. Tente de novo em alguns minutos.");
    setSent(true);
  }
  return (
    <AuthShell title="Recuperar senha" subtitle="Enviaremos um link para você criar uma nova senha.">
      {sent ? <p>Se existir uma conta com esse e-mail, o link já está a caminho, com o assunto <b>Senha Junto</b>. Confira também a caixa de spam. <Link className="font-semibold text-realce" href="/login">Voltar</Link></p> : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="E-mail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {erro && <p role="alert" className="text-sm font-semibold text-perigo">{erro}</p>}
          <Button type="submit" disabled={busy} className="w-full">{busy ? "Enviando…" : "Enviar link"}</Button>
          <p className="text-sm"><Link className="font-semibold text-realce" href="/login">Voltar ao login</Link></p>
        </form>)}
    </AuthShell>
  );
}
