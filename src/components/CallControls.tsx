"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { notificar } from "@/lib/push-cliente";
import { LANGUAGES } from "@/lib/languages";
import type { Profile } from "@/lib/types";
import { Avatar } from "./ui";
import { Icone, type NomeIcone } from "./Icone";

/** Botão redondo da barra da chamada, com o nome embaixo (ninguém precisa adivinhar o que o ícone faz). */
function BarButton({ label, icon, active = false, danger = false, disabled = false, onClick }: { label: string; icon: NomeIcone; active?: boolean; danger?: boolean; disabled?: boolean; onClick(): void }) {
  const tone = danger ? "bg-perigo text-white hover:brightness-110" : active ? "bg-white text-noite" : "bg-white/15 text-white hover:bg-white/25";
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={danger ? undefined : active}
      className="flex w-[4.4em] shrink-0 flex-col items-center gap-[0.35em] text-[0.72em] font-bold leading-tight text-white transition disabled:opacity-35">
      <span className={`flex items-center justify-center rounded-full shadow-md transition ${danger ? "h-[3.6em] w-[4.4em]" : "h-[3.6em] w-[3.6em]"} ${tone}`}>
        <Icone nome={icon} className="h-[1.7em] w-[1.7em]" />
      </span>
      <span className="text-center">{label}</span>
    </button>
  );
}

type Props = {
  muted: boolean; cameraOn: boolean; cameraBusy: boolean; captionsOn: boolean; flip: boolean; language: string; canInvite: boolean;
  onMute(): void; onCamera(): void; onFlip(): void; onCaptions(): void; onLanguage(): void; onInvite(): void; onHangup(): void;
};

/**
 * Barra de controles embaixo da chamada, fora do vídeo (não cobre o nome nem as legendas).
 * Ordem: o que se usa mais (microfone, câmera) à esquerda, Encerrar sempre por último, em vermelho.
 * "Espelhar" só aparece com a câmera ligada. Tamanhos em `em`: acompanha a escala da sala.
 */
export function CallControls(p: Props) {
  return (
    <nav aria-label="Controles da chamada" className="flex justify-center overflow-x-auto px-[0.5em] pb-[0.3em] pt-[0.7em]">
      <div className="flex items-start gap-[0.35em]">
        <BarButton label={p.muted ? "Ligar microfone" : "Microfone"} icon={p.muted ? "micOff" : "mic"} active={p.muted} onClick={p.onMute} />
        <BarButton label={p.cameraOn ? "Câmera" : "Ligar câmera"} icon={p.cameraOn ? "cam" : "camOff"} active={p.cameraOn} disabled={p.cameraBusy} onClick={p.onCamera} />
        {p.cameraOn && <BarButton label="Espelhar" icon="flip" active={p.flip} onClick={p.onFlip} />}
        <BarButton label="Legendas" icon="cc" active={p.captionsOn} onClick={p.onCaptions} />
        <BarButton label={`Idioma: ${p.language.toUpperCase()}`} icon="globe" onClick={p.onLanguage} />
        <BarButton label="Chamar mais gente" icon="add" disabled={!p.canInvite} onClick={p.onInvite} />
        <BarButton label="Desligar" icon="end" danger onClick={p.onHangup} />
      </div>
    </nav>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div role="dialog" aria-label={title} className="absolute inset-0 z-40 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div className="max-h-[80%] w-full max-w-sm overflow-y-auto rounded-3xl bg-cartao p-4 text-tinta shadow-2xl" onClick={(e) => e.stopPropagation()} style={{ fontSize: 16 }}>
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-extrabold">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-sm font-bold text-tinta-suave hover:bg-acento-claro">Fechar</button></div>
        {children}
      </div>
    </div>
  );
}

/** Troca o idioma em que VOCÊ fala e ouve, no meio da chamada. Os outros veem o novo idioma na hora. */
export function LanguageSheet({ current, onPick, onClose }: { current: string; onPick(code: string): void; onClose(): void }) {
  return (
    <Sheet title="Meu idioma na chamada" onClose={onClose}>
      <p className="mb-3 text-sm text-tinta-suave">Você passa a falar e a ouvir neste idioma. Todo mundo é traduzido para ele.</p>
      <ul className="space-y-1">
        {LANGUAGES.map((l) => (
          <li key={l.code}><button type="button" onClick={() => onPick(l.code)} aria-current={l.code === current}
            className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left font-bold ${l.code === current ? "bg-marca text-white" : "bg-fundo hover:bg-marca-clara"}`}>
            <span>{l.native}</span><span className="text-sm font-semibold opacity-70">{l.name}</span></button></li>))}
      </ul>
    </Sheet>
  );
}

/** Lista os amigos que ainda não estão na chamada e envia o convite. */
export function InviteSheet({ callId, meId, excludeIds, slotsLeft, onInvited, onClose }: { callId: string; meId: string; excludeIds: string[]; slotsLeft: number; onInvited(): void; onClose(): void }) {
  const supabase = useMemo(() => createClient(), []);
  const [friends, setFriends] = useState<Profile[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const key = excludeIds.join(",");

  useEffect(() => {
    let off = false;
    (async () => {
      const { data: rows } = await supabase.from("friendships").select("requester_id, addressee_id").eq("status", "accepted").or(`requester_id.eq.${meId},addressee_id.eq.${meId}`);
      const ids = (rows ?? []).map((r) => (r.requester_id === meId ? r.addressee_id : r.requester_id)).filter((id) => id !== meId && !key.split(",").includes(id));
      if (!ids.length) { if (!off) setFriends([]); return; }
      const { data: profs } = await supabase.from("profiles").select("id, username, display_name, primary_language, avatar_color, avatar_path").in("id", ids);
      if (!off) setFriends((profs ?? []) as Profile[]);
    })();
    return () => { off = true; };
  }, [supabase, meId, key]);

  async function invite(p: Profile) {
    setMsg(null);
    const { error } = await supabase.from("call_invites").insert({ call_id: callId, user_id: p.id, invited_by: meId });
    if (error) { setMsg("Não foi possível convidar agora. Tente de novo em instantes."); return; }
    setSent((s) => [...s, p.id]);
    notificar({ tipo: "convite_chamada", id: callId, para: p.id });
    onInvited();
  }
  const remaining = slotsLeft - sent.length;
  return (
    <Sheet title="Adicionar pessoa à chamada" onClose={onClose}>
      <p className="mb-3 text-sm text-tinta-suave">{remaining > 0 ? `Cabem mais ${remaining} ${remaining === 1 ? "pessoa" : "pessoas"} (máximo de 4 na chamada).` : "A chamada já está cheia (máximo de 4 pessoas)."}</p>
      {friends === null && <p className="text-sm">Carregando amigos…</p>}
      {friends?.length === 0 && <p className="text-sm">Nenhum outro amigo para adicionar.</p>}
      <ul className="space-y-1">
        {friends?.map((p) => (
          <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-fundo p-2">
            <Avatar name={p.display_name} color={p.avatar_color} photo={p.avatar_path} size={40} />
            <span className="min-w-0 flex-1 truncate font-bold">{p.display_name}</span>
            <button type="button" disabled={remaining <= 0 || sent.includes(p.id)} onClick={() => invite(p)}
              className="rounded-full bg-marca px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{sent.includes(p.id) ? "Convidado" : "Convidar"}</button>
          </li>))}
      </ul>
      {msg && <p role="alert" className="mt-3 text-sm font-semibold text-perigo">{msg}</p>}
    </Sheet>
  );
}
