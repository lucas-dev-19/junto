"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { nextPhase, PHASE_LABEL, TRANSLATION_LABEL, type CallPhase, type TranslationState } from "@/lib/call-state";
import { openTranslationSession, type TranslationSession } from "@/lib/realtime-translation";
import { languageName } from "@/lib/languages";
import { cameraErrorMessage, MAX_VIDEO_BITRATE, parseCameraSignal, VIDEO_CONSTRAINTS } from "@/lib/call-media";
import { Avatar, Button } from "./ui";

type Props = { callId: string; conversationId: string; meId: string; isCaller: boolean; initialStatus: string; startWithVideo?: boolean; myLanguage: string; other: Profile };
const RING_TIMEOUT_MS = 45_000;

export function CallView({ callId, conversationId, meId, isCaller, initialStatus, startWithVideo = false, myLanguage, other }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const [phase, setPhase] = useState<CallPhase>(
    ["ended", "declined", "missed"].includes(initialStatus) ? "ended" : isCaller && initialStatus === "ringing" ? "ringing" : "connecting");
  const [tState, setTState] = useState<TranslationState>("off");
  const [tNotice, setTNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [caption, setCaption] = useState({ final: [] as string[], partial: "" });
  const [error, setError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [localVideo, setLocalVideo] = useState<MediaStream | null>(null);
  const [remoteVideo, setRemoteVideo] = useState<MediaStream | null>(null);
  const [remoteCamera, setRemoteCamera] = useState(false);
  const [cameraBusy, setCameraBusy] = useState(false);
  const localVideoEl = useRef<HTMLVideoElement>(null);
  const remoteVideoEl = useRef<HTMLVideoElement>(null);
  const cameraControl = useRef<(on: boolean) => Promise<void>>(async () => {});
  const startVideoRef = useRef(startWithVideo);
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
    let videoSender: RTCRtpSender | null = null;
    let videoTrack: MediaStreamTrack | null = null;
    let translationStarted = false, subscribed = false;
    const pendingIce: RTCIceCandidateInit[] = [];
    const channel = supabase.channel(`call:${callId}`, { config: { presence: { key: meId }, broadcast: { self: false } } });

    const cleanup = () => {
      session?.close(); session = null;
      videoTrack?.stop(); videoTrack = null;
      pc?.close(); pc = null;
      localStream.current?.getTracks().forEach((t) => t.stop()); localStream.current = null;
      supabase.removeChannel(channel);
    };
    const finish = async (notify: boolean, status: "ended" | "missed" = "ended") => {
      if (finished) return; finished = true;
      setPhase((p) => nextPhase(p, "hangup")); setTState("off");
      setLocalVideo(null); setRemoteVideo(null); setRemoteCamera(false);
      if (notify) {
        channel.send({ type: "broadcast", event: "hangup", payload: {} });
        await supabase.from("calls").update({ status, ended_at: new Date().toISOString() }).eq("id", callId).in("status", ["ringing", "active"]);
      }
      await supabase.from("call_participants").update({ left_at: new Date().toISOString() }).eq("call_id", callId).eq("user_id", meId);
      cleanup();
    };
    hangupRef.current = (n) => { void finish(n); };

    const announceCamera = () => { if (subscribed) channel.send({ type: "broadcast", event: "camera", payload: { on: !!videoTrack } }); };
    /** Limita o bitrate do vídeo enviado (poupa a cota gratuita do TURN). Só funciona depois da negociação. */
    const tuneVideo = async () => {
      if (!videoSender) return;
      try {
        const params = videoSender.getParameters();
        if (!params.encodings?.length) return;
        params.encodings[0].maxBitrate = MAX_VIDEO_BITRATE;
        await videoSender.setParameters(params);
      } catch { /* melhor esforço */ }
    };
    // Liga/desliga a câmera trocando a faixa do transceptor de vídeo (criado de saída): sem renegociar a chamada.
    const setCamera = async (on: boolean) => {
      if (!videoSender || finished) return;
      if (on === !!videoTrack) return;
      if (on) {
        let stream: MediaStream;
        try { stream = await navigator.mediaDevices.getUserMedia({ video: VIDEO_CONSTRAINTS }); }
        catch (e) { setCameraError(cameraErrorMessage(e)); return; }
        if (cancelled || finished || !videoSender) { stream.getTracks().forEach((t) => t.stop()); return; }
        const track = stream.getVideoTracks()[0];
        track.onended = () => { if (videoTrack === track) void setCamera(false); }; // câmera desconectada
        videoTrack = track;
        await videoSender.replaceTrack(track).catch(() => {});
        setLocalVideo(new MediaStream([track]));
        setCameraError(null);
        void tuneVideo();
      } else {
        const track = videoTrack; videoTrack = null;
        await videoSender.replaceTrack(null).catch(() => {});
        track?.stop();
        setLocalVideo(null);
      }
      announceCamera();
    };
    cameraControl.current = setCamera;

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
      // Vídeo sempre negociado (desligado por padrão): ligar a câmera depois é só trocar a faixa.
      videoSender = pc.addTransceiver("video", { direction: "sendrecv" }).sender;
      pc.onicecandidate = (e) => { if (e.candidate) channel.send({ type: "broadcast", event: "ice", payload: e.candidate.toJSON() }); };
      pc.ontrack = (e) => {
        if (e.track.kind === "video") {
          setRemoteVideo(new MediaStream([e.track]));
          // Reforço da sinalização "camera": se os quadros pararem/voltarem, a tela acompanha.
          e.track.onunmute = () => setRemoteCamera(true);
          e.track.onmute = () => setRemoteCamera(false);
          return;
        }
        if (rawAudio.current && !rawAudio.current.srcObject) { rawAudio.current.srcObject = new MediaStream([e.track]); rawAudio.current.play().catch(() => {}); }
        if (!translationStarted) { translationStarted = true; startTranslation(e.track); }
      };
      pc.onconnectionstatechange = () => {
        const s = pc?.connectionState;
        if (s === "connected") {
          setPhase((p) => (p === "reconnecting" ? nextPhase(p, "peer_recovered") : nextPhase(p, "peer_connected")));
          announceCamera(); void tuneVideo(); // o outro lado pode ter entrado depois de a câmera ligar
        }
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
      if (startVideoRef.current) await setCamera(true);

      channel
        .on("broadcast", { event: "offer" }, async ({ payload }) => {
          if (!pc) return;
          await pc.setRemoteDescription(payload as RTCSessionDescriptionInit); await flushIce();
          const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
          channel.send({ type: "broadcast", event: "answer", payload: { type: answer.type, sdp: answer.sdp } });
        })
        .on("broadcast", { event: "answer" }, async ({ payload }) => { await pc?.setRemoteDescription(payload as RTCSessionDescriptionInit); await flushIce(); })
        .on("broadcast", { event: "ice" }, async ({ payload }) => { if (pc?.remoteDescription) await pc.addIceCandidate(payload as RTCIceCandidateInit).catch(() => {}); else pendingIce.push(payload as RTCIceCandidateInit); })
        .on("broadcast", { event: "camera" }, ({ payload }) => { const c = parseCameraSignal(payload); if (c) setRemoteCamera(c.on); })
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
        .subscribe(async (s) => { if (s === "SUBSCRIBED") { subscribed = true; await channel.track({ at: Date.now() }); announceCamera(); } });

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
  useEffect(() => { const el = localVideoEl.current; if (el) { el.srcObject = localVideo; if (localVideo) el.play().catch(() => {}); } }, [localVideo]);
  useEffect(() => { const el = remoteVideoEl.current; if (el) { el.srcObject = remoteVideo; if (remoteVideo) el.play().catch(() => {}); } }, [remoteVideo, remoteCamera]);
  const toggleCamera = async () => { setCameraBusy(true); try { await cameraControl.current(!localVideo); } finally { setCameraBusy(false); } };

  const live = phase !== "ended";
  const showRemote = live && remoteCamera && !!remoteVideo;
  return (
    <div className="relative flex flex-1 flex-col items-center justify-between overflow-hidden bg-tinta p-6 text-white">
      <audio ref={rawAudio} autoPlay /><audio ref={translatedAudio} autoPlay />
      {/* Vídeo do interlocutor: o áudio dele vai pelos elementos <audio> acima (original e traduzido). */}
      {remoteVideo && <video ref={remoteVideoEl} autoPlay playsInline muted aria-label={`Vídeo de ${other.display_name}`} className={`absolute inset-0 h-full w-full object-cover ${showRemote ? "" : "hidden"}`} />}
      {showRemote && <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/70" />}
      {localVideo && <video ref={localVideoEl} autoPlay playsInline muted aria-label="Sua câmera" className="absolute right-4 top-14 z-20 h-36 w-28 rounded-2xl object-cover shadow-lg ring-2 ring-white/40 sm:h-44 sm:w-32 [transform:scaleX(-1)]" />}
      <div className="relative z-10 w-full max-w-md text-center">
        <p className="text-sm font-semibold text-white/70" role="status">{PHASE_LABEL[phase]}</p>
      </div>
      <div className="relative z-10 flex flex-col items-center gap-4">
        {!showRemote && <span className={phase === "ringing" || phase === "connecting" || phase === "reconnecting" ? "pulso rounded-full" : "rounded-full"}><Avatar name={other.display_name} color={other.avatar_color} size={120} /></span>}
        <h1 className="text-3xl font-extrabold">{other.display_name}</h1>
        <p className="text-white/70">Fala {languageName(other.primary_language)}</p>
        {live && <p className={`rounded-full px-4 py-1.5 text-sm font-bold ${tState === "translating" ? "bg-roxo" : tState === "unavailable" ? "bg-coral" : "bg-white/10"}`}>
          {sameLanguage ? "Mesmo idioma — sem tradução" : TRANSLATION_LABEL[tState]}</p>}
        {tState === "unavailable" && live && <p className="max-w-xs text-center text-sm text-white/70">{tNotice ? `${tNotice} Você está ouvindo o áudio original.` : "Você está ouvindo o áudio original. Tente de novo mais tarde."}</p>}
        {error && <p role="alert" className="text-sm font-semibold text-amarelo">{error}</p>}
        {cameraError && <p role="alert" className="text-sm font-semibold text-amarelo">{cameraError}</p>}
      </div>
      <div className="relative z-10 w-full max-w-md">
        {live && captionsOn && tState === "translating" && (
          <div aria-live="polite" className="mb-4 min-h-16 rounded-2xl bg-black/40 p-3 text-center text-lg backdrop-blur-sm">{[...caption.final, caption.partial].filter(Boolean).join(" ")}</div>)}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {live ? <>
            <Button variant="soft" onClick={() => setMuted((m) => !m)} aria-pressed={muted}>{muted ? "Ativar microfone" : "Silenciar"}</Button>
            <Button variant="soft" onClick={toggleCamera} disabled={cameraBusy || phase === "ringing"} aria-pressed={!!localVideo}>{localVideo ? "Desligar câmera" : "Ligar câmera"}</Button>
            {!sameLanguage && <Button variant="soft" onClick={() => setCaptionsOn((c) => !c)} aria-pressed={captionsOn}>{captionsOn ? "Ocultar legendas" : "Legendas"}</Button>}
            <Button variant="danger" onClick={() => hangupRef.current(true)}>Encerrar</Button>
          </> : <Link href={`/c/${conversationId}`} className="rounded-full bg-roxo px-6 py-3 font-bold">Voltar à conversa</Link>}
        </div>
        <p className="mt-4 text-center text-xs text-white/50">Use fones para evitar eco. As chamadas não são gravadas.</p>
      </div>
    </div>
  );
}
