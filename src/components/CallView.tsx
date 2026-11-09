"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { nextPhase, PHASE_LABEL, TRANSLATION_LABEL, type CallPhase, type TranslationState } from "@/lib/call-state";
import { openTranslationSession, type TranslationSession } from "@/lib/realtime-translation";
import { languageName } from "@/lib/languages";
import { Avatar, Button } from "./ui";

type Props = { callId: string; conversationId: string; meId: string; isCaller: boolean; initialStatus: string; myLanguage: string; other: Profile };
const RING_TIMEOUT_MS = 45_000;

export function CallView({ callId, conversationId, meId, isCaller, initialStatus, myLanguage, other }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [phase, setPhase] = useState<CallPhase>(
    ["ended", "declined", "missed"].includes(initialStatus) ? "ended" : isCaller && initialStatus === "ringing" ? "ringing" : "connecting");
  const [tState, setTState] = useState<TranslationState>("off");
  const [tNotice, setTNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [caption, setCaption] = useState({ final: [] as string[], partial: "" });
  const [error, setError] = useState<string | null>(null);
  const rawAudio = useRef<HTMLAudioElement>(null);
  const translatedAudio = useRef<HTMLAudioElement>(null);
  const localStream = useRef<MediaStream | null>(null);
  const hangupRef = useRef<(notify: boolean) => void>(() => {});
  const sameLanguage = other.primary_language === myLanguage;

  useEffect(() => {
    if (phase === "ended" && initialStatus !== "active" && initialStatus !== "ringing") return;
    let cancelled = false, offered = false, finished = false;
    let pc: RTCPeerConnection | null = null;
    let session: TranslationSession | null = null;
    const pendingIce: RTCIceCandidateInit[] = [];
    const channel = supabase.channel(`call:${callId}`, { config: { presence: { key: meId }, broadcast: { self: false } } });

    const cleanup = () => {
      session?.close(); session = null;
      pc?.close(); pc = null;
      localStream.current?.getTracks().forEach((t) => t.stop()); localStream.current = null;
      supabase.removeChannel(channel);
    };
    const finish = async (notify: boolean, status: "ended" | "missed" = "ended") => {
      if (finished) return; finished = true;
      setPhase((p) => nextPhase(p, "hangup")); setTState("off");
      if (notify) {
        channel.send({ type: "broadcast", event: "hangup", payload: {} });
        await supabase.from("calls").update({ status, ended_at: new Date().toISOString() }).eq("id", callId).in("status", ["ringing", "active"]);
      }
      await supabase.from("call_participants").update({ left_at: new Date().toISOString() }).eq("call_id", callId).eq("user_id", meId);
      cleanup();
    };
    hangupRef.current = (n) => { void finish(n); };

    const startTranslation = (track: MediaStreamTrack) => {
      if (sameLanguage) { setTState("off"); return; }
      // Sessão independente deste lado: entrada = voz do interlocutor, saída = meu idioma.
      void openTranslationSession({
        callId, targetLanguage: myLanguage, input: track,
        onState: setTState,
        onError: setTNotice,
        onCaption: (text, fin) => setCaption((c) => fin ? { final: [...c.final.slice(-2), text], partial: "" } : { ...c, partial: c.partial + text }),
        onAudio: (s) => { if (translatedAudio.current) { translatedAudio.current.srcObject = s; translatedAudio.current.play().catch(() => {}); } },
      }).then((s) => { if (cancelled) s?.close(); else session = s; });
    };

    const setupPeer = async (iceServers: RTCIceServer[]) => {
      pc = new RTCPeerConnection({ iceServers });
      localStream.current!.getTracks().forEach((t) => pc!.addTrack(t, localStream.current!));
      pc.onicecandidate = (e) => { if (e.candidate) channel.send({ type: "broadcast", event: "ice", payload: e.candidate.toJSON() }); };
      pc.ontrack = (e) => {
        if (rawAudio.current && !rawAudio.current.srcObject) { rawAudio.current.srcObject = e.streams[0] ?? new MediaStream([e.track]); rawAudio.current.play().catch(() => {}); }
        startTranslation(e.track);
      };
      pc.onconnectionstatechange = () => {
        const s = pc?.connectionState;
        if (s === "connected") setPhase((p) => (p === "reconnecting" ? nextPhase(p, "peer_recovered") : nextPhase(p, "peer_connected")));
        else if (s === "disconnected") setPhase((p) => nextPhase(p, "peer_lost"));
        else if (s === "failed") { setError("A conexão caiu."); void finish(true); }
      };
    };
    const flushIce = async () => { while (pendingIce.length) await pc?.addIceCandidate(pendingIce.shift()!).catch(() => {}); };

    (async () => {
      try { localStream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch { setError("Permita o acesso ao microfone para fazer chamadas."); await finish(true); return; }
      if (cancelled) { cleanup(); return; }

      await supabase.from("call_participants").upsert({ call_id: callId, user_id: meId }, { onConflict: "call_id,user_id", ignoreDuplicates: true });
      const ice = await fetch("/api/ice").then((r) => r.json()).catch(() => ({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] }));
      await setupPeer(ice.iceServers);

      channel
        .on("broadcast", { event: "offer" }, async ({ payload }) => {
          if (!pc) return;
          await pc.setRemoteDescription(payload as RTCSessionDescriptionInit); await flushIce();
          const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
          channel.send({ type: "broadcast", event: "answer", payload: { type: answer.type, sdp: answer.sdp } });
        })
        .on("broadcast", { event: "answer" }, async ({ payload }) => { await pc?.setRemoteDescription(payload as RTCSessionDescriptionInit); await flushIce(); })
        .on("broadcast", { event: "ice" }, async ({ payload }) => { if (pc?.remoteDescription) await pc.addIceCandidate(payload as RTCIceCandidateInit).catch(() => {}); else pendingIce.push(payload as RTCIceCandidateInit); })
        .on("broadcast", { event: "hangup" }, () => { void finish(false); })
        .on("presence", { event: "sync" }, async () => {
          // O chamador gera a oferta quando o outro lado entra no canal.
          if (!isCaller || offered || !pc) return;
          if (Object.keys(channel.presenceState()).length < 2) return;
          offered = true; setPhase((p) => nextPhase(p, "accept"));
          const offer = await pc.createOffer(); await pc.setLocalDescription(offer);
          channel.send({ type: "broadcast", event: "offer", payload: { type: offer.type, sdp: offer.sdp } });
        })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "calls", filter: `id=eq.${callId}` }, (p) => {
          const st = (p.new as { status: string }).status;
          if (st === "declined" || st === "ended" || st === "missed") void finish(false);
        })
        .subscribe(async (s) => { if (s === "SUBSCRIBED") await channel.track({ at: Date.now() }); });

      if (isCaller && initialStatus === "ringing") {
        setTimeout(async () => {
          const { data } = await supabase.from("calls").select("status").eq("id", callId).single();
          if (!cancelled && data?.status === "ringing") void finish(true, "missed");
        }, RING_TIMEOUT_MS);
      }
    })();

    return () => { cancelled = true; if (!finished) { finished = true; cleanup(); } };
  }, [supabase, callId, meId, isCaller, initialStatus, myLanguage, sameLanguage]); // eslint-disable-line react-hooks/exhaustive-deps

  // Áudio original só é silenciado enquanto a tradução está ativa/sendo preparada.
  const muteRaw = tState === "connecting" || tState === "translating";
  useEffect(() => { if (rawAudio.current) rawAudio.current.muted = muteRaw; }, [muteRaw]);
  useEffect(() => { localStream.current?.getAudioTracks().forEach((t) => (t.enabled = !muted)); }, [muted]);

  const live = phase !== "ended";
  return (
    <div className="flex flex-1 flex-col items-center justify-between bg-tinta p-6 text-white">
      <audio ref={rawAudio} autoPlay /><audio ref={translatedAudio} autoPlay />
      <div className="w-full max-w-md text-center">
        <p className="text-sm font-semibold text-white/70" role="status">{PHASE_LABEL[phase]}</p>
      </div>
      <div className="flex flex-col items-center gap-4">
        <span className={phase === "ringing" || phase === "connecting" || phase === "reconnecting" ? "pulso rounded-full" : "rounded-full"}><Avatar name={other.display_name} color={other.avatar_color} size={120} /></span>
        <h1 className="text-3xl font-extrabold">{other.display_name}</h1>
        <p className="text-white/70">Fala {languageName(other.primary_language)}</p>
        {live && <p className={`rounded-full px-4 py-1.5 text-sm font-bold ${tState === "translating" ? "bg-roxo" : tState === "unavailable" ? "bg-coral" : "bg-white/10"}`}>
          {sameLanguage ? "Mesmo idioma — sem tradução" : TRANSLATION_LABEL[tState]}</p>}
        {tState === "unavailable" && live && <p className="max-w-xs text-center text-sm text-white/70">{tNotice ? `${tNotice} Você está ouvindo o áudio original.` : "Você está ouvindo o áudio original. Tente de novo mais tarde."}</p>}
        {error && <p role="alert" className="text-sm font-semibold text-amarelo">{error}</p>}
      </div>
      <div className="w-full max-w-md">
        {live && captionsOn && tState === "translating" && (
          <div aria-live="polite" className="mb-4 min-h-16 rounded-2xl bg-white/10 p-3 text-center text-lg">{[...caption.final, caption.partial].filter(Boolean).join(" ")}</div>)}
        <div className="flex items-center justify-center gap-3">
          {live ? <>
            <Button variant="soft" onClick={() => setMuted((m) => !m)} aria-pressed={muted}>{muted ? "Ativar microfone" : "Silenciar"}</Button>
            {!sameLanguage && <Button variant="soft" onClick={() => setCaptionsOn((c) => !c)} aria-pressed={captionsOn}>{captionsOn ? "Ocultar legendas" : "Legendas"}</Button>}
            <Button variant="danger" onClick={() => hangupRef.current(true)}>Encerrar</Button>
          </> : <Link href={`/c/${conversationId}`} className="rounded-full bg-roxo px-6 py-3 font-bold">Voltar à conversa</Link>}
        </div>
        <p className="mt-4 text-center text-xs text-white/50">Use fones para evitar eco. As chamadas não são gravadas.</p>
      </div>
    </div>
  );
}
