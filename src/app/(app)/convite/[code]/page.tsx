"use client";
import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function InvitePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: inviter, error } = await supabase.rpc("accept_invite", { invite_code: code });
      if (error) return setError(error.message.includes("own invite") ? "Este é o seu próprio convite." : "Convite inválido ou expirado.");
      const { data: conv, error: e2 } = await supabase.rpc("start_conversation", { other: inviter });
      if (e2) return setError("Não foi possível abrir a conversa.");
      router.replace(`/c/${conv}`);
    })();
  }, [code, router]);
  return <div className="m-auto p-8 text-center">{error ? <p role="alert" className="font-bold text-perigo">{error}</p> : <p className="font-bold text-tinta-suave">Aceitando convite…</p>}</div>;
}
