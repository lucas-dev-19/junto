"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { LANGUAGES } from "@/lib/languages";
import type { Profile } from "@/lib/types";
import { Avatar } from "./ui";

const SLASH = <path d="M4 4l16 16" />;
const ICONS = {
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  micOff: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" />{SLASH}</>,
  cam: <><rect x="3" y="6" width="12" height="12" rx="2" /><path d="M15 10l6-3v10l-6-3z" /></>,
  camOff: <><rect x="3" y="6" width="12" height="12" rx="2" /><path d="M15 10l6-3v10l-6-3z" />{SLASH}</>,
  cc: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M10 10a2 2 0 1 0 0 4M17 10a2 2 0 1 0 0 4" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3.500 3.500 3.500 14.500 0 18M12 3c-3.500 3.500-3.500 14.500 0 18" /></>,
  flip: <path d="M12 3v18M8 7l-5 5 5 5V7zM16 7l5 5-5 5V7z" />,
  add: <><circle cx="10" cy="8" r="4" /><path d="M3 20c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6" /></>,
  end: <path d="M3 15c5-5 13-5 18 0l-2 3-3-1.500V14a10 10 0 0 0-8 0v2.500L5 18z" />,
} as const;

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="h-full w-full">{ICONS[name]}</svg>;
}

function RailButton({ label, icon, active = false, danger = false, disabled = false, onClick }: { label: string; icon: keyof typeof ICONS; active?: boolean; danger?: boolean; disabled?: boolean; onClick(): void }) {
  const tone = danger ? "bg-perigo text-white ring-2 ring-white/80 hover:brightness-95" : active ? "bg-white text-noite" : "bg-black/45 text-white hover:bg-black/60";
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} aria-pressed={danger ? undefined : active}
      className={`flex w-[4.8em] flex-col items-center gap-[0.3em] rounded-[1.1em] px-[0.3em] py-[0.55em] text-[0.7em] font-bold leading-none shadow-md backdrop-blur transition disabled:opacity-40 ${tone}`}>
      <span className="block h-[2.1em] w-[2.1em]"><Icon name={icon} /></span>
      <span>{label}</span>
    </button>
  );
}

type Props = {
  muted: boolean; cameraOn: boolean; cameraBusy: boolean; captionsOn: boolean; flip: boolean; language: string; canInvite: boolean;
  onMute(): void; onCamera(): void; onFlip(): void; onCaptions(): void; onLanguage(): void; onInvite(): void; onHangup(): void;
};

/** Barra lateral flutuante (lado esquerdo, no meio). Tamanhos em `em`: acompanha a escala da sala. */
export function CallControls(p: Props) {
  return (
    <nav aria-label="Controles da chamada" className="absolute left-[0.6em] top-1/2 z-30 flex max-h-[96%] -translate-y-1/2 flex-col gap-[0.6em] overflow-y-auto">
      <RailButton label={p.muted ? "Ativar mic" : "Silenciar"} icon={p.muted ? "micOff" : "mic"} active={p.muted} onClick={p.onMute} />
      <RailButton label="Câmera" icon={p.cameraOn ? "cam" : "camOff"} active={p.cameraOn} disabled={p.cameraBusy} onClick={p.onCamera} />
      <RailButton label="Inverter" icon="flip" active={p.flip} disabled={!p.cameraOn} onClick={p.onFlip} />
      <RailButton label="Legendas" icon="cc" active={p.captionsOn} onClick={p.onCaptions} />
      <RailButton label={`Idioma ${p.language.toUpperCase()}`} icon="globe" onClick={p.onLanguage} />
      <RailButton label="Adicionar" icon="add" disabled={!p.canInvite} onClick={p.onInvite} />
      <RailButton label="Encerrar" icon="end" danger onClick={p.onHangup} />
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
          <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-sm font-bold text-tinta-suave hover:bg-salvia-clara">Fechar</button></div>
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
            className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 text-left font-bold ${l.code === current ? "bg-marinho text-white" : "bg-fundo hover:bg-marinho-claro"}`}>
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
              className="rounded-full bg-marinho px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{sent.includes(p.id) ? "Convidado" : "Convidar"}</button>
          </li>))}
      </ul>
      {msg && <p role="alert" className="mt-3 text-sm font-semibold text-perigo">{msg}</p>}
    </Sheet>
  );
}
