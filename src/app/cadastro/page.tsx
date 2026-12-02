"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { signupSchema } from "@/lib/validation";
import { LANGUAGES } from "@/lib/languages";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field } from "@/components/ui";
import { CaixasDeAceite } from "@/components/CaixasDeAceite";
import { VERSAO_PRIVACIDADE } from "@/lib/privacidade";

export default function SignupPage() {
  const [f, setF] = useState({ email: "", password: "", username: "", display_name: "", primary_language: "pt" });
  const [error, setError] = useState<string | null>(null);
  const [aceite, setAceite] = useState({ politica: false, idade: false });
  const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null);
    const parsed = signupSchema.safeParse(f);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    if (!aceite.politica || !aceite.idade) return setError("Para criar a conta, aceite a Política de Privacidade e confirme que tem 18 anos ou mais.");
    setBusy(true);
    const { email, password, ...meta } = parsed.data;
    const { data, error } = await createClient().auth.signUp({ email, password, options: { data: { ...meta, privacidade_versao: VERSAO_PRIVACIDADE, maior_de_idade: "true" }, emailRedirectTo: `${location.origin}/auth/callback` } });
    setBusy(false);
    if (error) return setError(error.message.includes("registered") ? "Este e-mail já tem conta." : "Não foi possível criar a conta. Tente de novo.");
    if (data.session) { location.href = "/"; return; }
    setSent(true);
  }
  if (sent) return <AuthShell title="Confira seu e-mail" subtitle={`Enviamos um link de confirmação para ${f.email}.`}><Link className="font-semibold text-realce" href="/login">Voltar ao login</Link></AuthShell>;
  return (
    <AuthShell title="Crie sua conta" subtitle="Escolha seu idioma uma vez. A gente cuida do resto.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome" required value={f.display_name} onChange={set("display_name")} />
        <Field label="Usuário" required placeholder="lucas_rod" value={f.username} onChange={set("username")} />
        <Field label="E-mail" type="email" autoComplete="email" required value={f.email} onChange={set("email")} />
        <Field label="Senha" type="password" autoComplete="new-password" required value={f.password} onChange={set("password")} />
        <label className="block text-sm font-semibold">Seu idioma principal
          <select className="mt-1 w-full rounded-2xl border border-marinho/20 bg-cartao px-4 py-3 font-normal" value={f.primary_language} onChange={set("primary_language")}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}
          </select>
        </label>
        <CaixasDeAceite valor={aceite} onChange={setAceite} />
        {error && <p role="alert" className="text-sm font-semibold text-perigo">{error}</p>}
        <Button type="submit" disabled={busy} className="w-full">{busy ? "Criando…" : "Criar conta"}</Button>
        <p className="text-sm">Já tem conta? <Link className="font-semibold text-realce" href="/login">Entrar</Link></p>
      </form>
    </AuthShell>
  );
}
