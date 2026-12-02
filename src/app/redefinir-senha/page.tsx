"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AuthShell } from "@/components/AuthShell";
import { Button, Field } from "@/components/ui";

export default function ResetPage() {
  const router = useRouter();
  const [pw, setPw] = useState(""); const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setError("A senha precisa de pelo menos 8 caracteres");
    const { error } = await createClient().auth.updateUser({ password: pw });
    if (error) return setError("Não foi possível alterar a senha. Peça um novo link.");
    router.replace("/");
  }
  return (
    <AuthShell title="Nova senha">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nova senha" type="password" autoComplete="new-password" required value={pw} onChange={(e) => setPw(e.target.value)} />
        {error && <p role="alert" className="text-sm font-semibold text-perigo">{error}</p>}
        <Button type="submit" className="w-full">Salvar senha</Button>
      </form>
    </AuthShell>
  );
}
