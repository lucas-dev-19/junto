"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { CHAVE_CHAMADAS_VISTAS, descreverChamada, quandoFoi, type ChamadaDoHistorico } from "@/lib/chamadas";
import { notificar } from "@/lib/push-cliente";
import type { Profile } from "@/lib/types";
import { Avatar, Button } from "./ui";
import { Icone } from "./Icone";

type Pessoa = Pick<Profile, "id" | "display_name" | "avatar_color" | "avatar_path">;

/** As últimas 100 chamadas da pessoa (feitas, recebidas e perdidas), com atalho para ligar de novo. */
export function HistoricoDeChamadas({ meId }: { meId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [chamadas, setChamadas] = useState<ChamadaDoHistorico[] | null>(null);
  const [pessoas, setPessoas] = useState<Record<string, Pessoa>>({});
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      const { data, error } = await supabase.from("calls").select("id, conversation_id, caller_id, callee_id, status, created_at, answered_at, ended_at").order("created_at", { ascending: false }).limit(100);
      if (cancelado) return;
      if (error) { setErro("Não foi possível carregar as chamadas. Confira a internet e tente de novo."); setChamadas([]); return; }
      const lista = (data ?? []) as ChamadaDoHistorico[];
      setChamadas(lista);
      const ids = [...new Set(lista.map((c) => (c.caller_id === meId ? c.callee_id : c.caller_id)))];
      if (ids.length) {
        const { data: ps } = await supabase.from("profiles").select("id, display_name, avatar_color, avatar_path").in("id", ids);
        if (!cancelado) setPessoas(Object.fromEntries(((ps ?? []) as Pessoa[]).map((p) => [p.id, p])));
      }
    })();
    // Abriu o histórico: as perdidas até agora deixam de contar no número da aba.
    localStorage.setItem(CHAVE_CHAMADAS_VISTAS, String(Date.now()));
    window.dispatchEvent(new Event("junto:chamadas-vistas"));
    return () => { cancelado = true; };
  }, [supabase, meId]);

  async function ligar(c: ChamadaDoHistorico, outro: string, video: boolean) {
    setErro(null);
    const { data, error } = await supabase.from("calls").insert({ conversation_id: c.conversation_id, caller_id: meId, callee_id: outro }).select("id").single();
    if (error || !data) return setErro("Não foi possível ligar. Vocês precisam ser amigos e não ter bloqueio.");
    notificar({ tipo: "chamada", id: data.id });
    router.push(`/chamada/${data.id}${video ? "?video=1" : ""}`);
  }

  return (
    <div className="flex-1 overflow-y-auto p-5"><div className="mx-auto max-w-md">
      <h1 className="text-2xl font-extrabold">Chamadas</h1>
      <p className="mt-1 text-sm text-tinta-suave">As últimas chamadas de voz e vídeo. O áudio e o vídeo não são gravados.</p>
      {erro && <p role="alert" className="mt-3 text-sm font-semibold text-perigo">{erro}</p>}
      {chamadas === null && <p className="mt-6 text-tinta-suave">Carregando…</p>}
      {chamadas?.length === 0 && !erro && (
        <div className="mt-6 rounded-3xl bg-marca-clara p-5 text-center">
          <p className="font-extrabold">Nenhuma chamada ainda</p>
          <p className="mt-1 text-sm text-tinta-suave">Abra uma conversa e toque em Ligar ou Vídeo. Cada um fala no seu idioma.</p>
        </div>
      )}
      <ul className="mt-4 space-y-1">
        {chamadas?.map((c) => {
          const outro = c.caller_id === meId ? c.callee_id : c.caller_id;
          const p = pessoas[outro];
          const nome = p?.display_name ?? "Contato";
          const d = descreverChamada(c, meId);
          const fiz = c.caller_id === meId;
          return (
            <li key={c.id} className="flex items-center gap-3 rounded-2xl bg-cartao p-3 ring-1 ring-marca/10">
              <Link href={`/c/${c.conversation_id}`} className="flex min-w-0 flex-1 items-center gap-3" aria-label={`Abrir a conversa com ${nome}`}>
                <Avatar name={nome} color={p?.avatar_color} photo={p?.avatar_path} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate font-bold ${d.perdida ? "text-perigo" : ""}`}>{nome}</span>
                  <span className={`flex items-center gap-1 text-sm ${d.perdida ? "font-semibold text-perigo" : "text-tinta-suave"}`}>
                    <span aria-hidden>{fiz ? "↗" : "↙"}</span>
                    {d.rotulo}{d.duracao ? ` · ${d.duracao}` : ""} · {quandoFoi(c.created_at)}
                  </span>
                </span>
              </Link>
              <Button variant="soft" onClick={() => ligar(c, outro, false)} aria-label={`Ligar para ${nome}`} title="Ligar de novo (voz)" className="flex items-center gap-1.5 px-3"><Icone nome="phone" className="h-[18px] w-[18px]" /><span className="sr-only sm:not-sr-only">Ligar</span></Button>
            </li>
          );
        })}
      </ul>
    </div></div>
  );
}
