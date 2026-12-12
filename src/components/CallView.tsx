"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { notificar } from "@/lib/push-cliente";
import type { Profile } from "@/lib/types";
import { PHASE_LABEL, type CallPhase } from "@/lib/call-state";
import { openTranslationSession, preloadTranslation, type TranslationSession } from "@/lib/realtime-translation";
import { isLanguage } from "@/lib/languages";
import { CAMERA_FIRST_FRAME_MS, CAMERA_LOST_MESSAGE, CAMERA_NO_FRAMES_MESSAGE, CAMERA_OPEN_ATTEMPTS, CAMERA_RETRY_DELAY_MS, cameraErrorMessage, isTransientCameraError, parseCameraSignal, VIDEO_CONSTRAINTS, waitFirstFrame } from "@/lib/call-media";
import { createFlippedTrack } from "@/lib/flip-video";
import { bestGrid, isSpeaking, MAX_CALL_PARTICIPANTS, shouldOffer, uiScale, videoBitrateFor } from "@/lib/call-room";
import { CallTile, type PeerView } from "./CallTile";
import { CallControls, InviteSheet, LanguageSheet } from "./CallControls";
import { COR_AVATAR_PADRAO } from "./ui";

type Props = { callId: string; conversationId: string; meId: string; isCaller: boolean; initialStatus: string; startWithVideo?: boolean; myLanguage: string; myName: string; myColor?: string | null; myPhoto?: string | null; initialPeers: Profile[];
  /** Nome do grupo, quando a chamada começou num grupo (0018): a sala já abre no modo grupo. */
  grupo?: string | null };
const RING_TIMEOUT_MS = 45_000;
const ALONE_TIMEOUT_MS = 8_000;

/** Tudo que é "vivo" de uma conexão com uma pessoa (fora do React). */
type Runtime = {
  id: string; sid?: string; lang: string; pc: RTCPeerConnection; videoSender: RTCRtpSender | null;
  raw: HTMLAudioElement; translated: HTMLAudioElement; pendingIce: RTCIceCandidateInit[];
  offered: boolean; audioTrack: MediaStreamTrack | null; session: TranslationSession | null; sessionLang: string | null;
  speaking: boolean; speakTimer?: ReturnType<typeof setInterval>;
};
type RoomApi = { setCamera(on: boolean): Promise<void>; flipChanged(): void; languageChanged(): void; hangup(): void; invited(): void };

const emptyCaption = { final: [] as string[], partial: "", source: "" };
const CAPTION_TTL_MS = 8_000;

export function CallView({ callId, conversationId, meId, isCaller, initialStatus, startWithVideo = false, myLanguage, myName, myColor, myPhoto, initialPeers, grupo = null }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const ended0 = ["ended", "declined", "missed"].includes(initialStatus);
  const [ended, setEnded] = useState(ended0);
  const [everConnected, setEverConnected] = useState(false);
  const [peers, setPeers] = useState<Record<string, PeerView>>({});
  const [myLang, setMyLang] = useState(myLanguage);
  const [muted, setMuted] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(true);
  const [localVideo, setLocalVideo] = useState<MediaStream | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [flip, setFlip] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<"lang" | "invite" | null>(null);
  const [invitedCount, setInvitedCount] = useState(0);
  const [stage, setStage] = useState({ w: 0, h: 0 });

  const stageRef = useRef<HTMLDivElement>(null);
  const localStream = useRef<MediaStream | null>(null);
  const runtimes = useRef(new Map<string, Runtime>());
  const flipRef = useRef(false);
  const api = useRef<RoomApi>({ setCamera: async () => {}, flipChanged: () => {}, languageChanged: () => {}, hangup: () => {}, invited: () => {} });
  const myLangRef = useRef(myLanguage);
  const startVideoRef = useRef(startWithVideo);

  useEffect(() => {
    if (ended0) return;
    // Grupo: quem sai não derruba os outros, e a chamada só termina quando a última pessoa sai.
    let cancelled = false, finished = false, subscribed = false, groupMode = !!grupo, connectedOnce = false;
    let videoTrack: MediaStreamTrack | null = null, myStream: MediaStream | null = null;
    let autoCam = false;
    let camSource: MediaStreamTrack | null = null, flipper: { stop(): void } | null = null;
    let aloneTimer: ReturnType<typeof setTimeout> | undefined;
    let iceServers: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
    const sid = Math.random().toString(36).slice(2);
    const rts = runtimes.current;
    const profiles = new Map<string, Profile>(initialPeers.map((p) => [p.id, p]));
    // Canal privado: só quem faz parte da chamada entra (policies em realtime.messages, migration 0006).
    const channel = supabase.channel(`call:${callId}`, { config: { private: true, presence: { key: meId }, broadcast: { self: false } } });

    const update = (id: string, fn: (v: PeerView) => PeerView) => setPeers((cur) => (cur[id] ? { ...cur, [id]: fn(cur[id]) } : cur));
    const patch = (id: string, p: Partial<PeerView>) => update(id, (v) => ({ ...v, ...p }));
    const send = (event: string, to: string | null, data?: unknown) => channel.send({ type: "broadcast", event, payload: { from: meId, to, data } });
    const announceCamera = () => { if (subscribed) void send("camera", null, { on: !!videoTrack }); };

    const loadProfile = async (id: string): Promise<Profile | null> => {
      const hit = profiles.get(id); if (hit) return hit;
      const { data } = await supabase.from("profiles").select("id, username, display_name, primary_language, avatar_color, avatar_path").eq("id", id).maybeSingle();
      if (data) profiles.set(id, data as Profile);
      return (data as Profile | null) ?? null;
    };

    const tuneVideo = async (rt: Runtime) => {
      try {
        if (!rt.videoSender) return;
        const params = rt.videoSender.getParameters();
        if (!params.encodings?.length) return;
        params.encodings[0].maxBitrate = videoBitrateFor(rts.size);
        await rt.videoSender.setParameters(params);
      } catch { /* melhor esforço */ }
    };

    /**
     * Abre ou troca a tradução desta pessoa para o meu idioma. Fica SEMPRE ligada enquanto houver áudio, mesmo com o
     * mesmo idioma no perfil: o cadastro vem com Português marcado e muita gente não troca. O modelo detecta o idioma
     * falado; se já for o meu, não gera voz e o original toca sem atraso (echoTargetLanguage: false).
     */
    const syncTranslation = (rt: Runtime) => {
      const want = rt.audioTrack ? myLangRef.current : null;
      if (rt.sessionLang === want && (want === null || rt.session)) return;
      if (rt.sessionLang === want && want !== null) return; // sessão já está sendo aberta
      rt.session?.close(); rt.session = null; rt.sessionLang = want;
      rt.translated.srcObject = null; rt.raw.muted = false;
      if (!want) { patch(rt.id, { translation: "off", caption: emptyCaption, captionAt: 0, notice: null }); return; }
      void openTranslationSession({
        callId, targetLanguage: want, input: rt.audioTrack!,
        onState: (s) => { if (rt.sessionLang === want) patch(rt.id, { translation: s }); },
        onError: (m) => { if (rt.sessionLang === want) patch(rt.id, { notice: m }); },
        onCaption: (text, fin) => { if (rt.sessionLang !== want) return; update(rt.id, (v) => ({ ...v, captionAt: Date.now(), caption: fin ? { ...v.caption, final: [...v.caption.final.slice(-1), text], partial: "" } : { ...v.caption, partial: v.caption.partial + text } })); },
        onSourceCaption: (text) => { if (rt.sessionLang !== want) return; update(rt.id, (v) => ({ ...v, captionAt: Date.now(), caption: { ...v.caption, source: (v.caption.source + text).slice(-160) } })); },
        onAudio: (s) => { rt.translated.srcObject = s; rt.translated.play().catch(() => {}); },
        // O original só fica mudo enquanto a voz traduzida toca: mesmo idioma, conexão ou falha = voz original, sem espera.
        onDublagem: (on) => { if (rt.sessionLang === want) rt.raw.muted = on; },
      }).then((s) => { if (!s) return; if (finished || rt.sessionLang !== want || rts.get(rt.id) !== rt) s.close(); else rt.session = s; });
    };

    const watchSpeaking = (rt: Runtime) => {
      clearInterval(rt.speakTimer);
      rt.speakTimer = setInterval(() => {
        const recv = rt.pc.getReceivers().find((r) => r.track.kind === "audio");
        const level = recv?.getSynchronizationSources?.()[0]?.audioLevel;
        const now = isSpeaking(level);
        if (now !== rt.speaking) { rt.speaking = now; patch(rt.id, { speaking: now }); }
      }, 250);
    };

    const updateAloneTimer = () => {
      clearTimeout(aloneTimer);
      if (groupMode && !finished && rts.size === 0) aloneTimer = setTimeout(() => { void finish(true); }, ALONE_TIMEOUT_MS);
    };

    const removePeer = (id: string) => {
      const rt = rts.get(id); if (!rt) return;
      rts.delete(id);
      clearInterval(rt.speakTimer);
      rt.session?.close(); rt.session = null;
      try { rt.pc.close(); } catch { /* já fechada */ }
      rt.raw.srcObject = null; rt.translated.srcObject = null;
      setPeers((cur) => { const next = { ...cur }; delete next[id]; return next; });
      updateAloneTimer();
    };

    const ensurePeer = async (id: string): Promise<Runtime | null> => {
      const hit = rts.get(id); if (hit) return hit;
      if (finished || cancelled || !localStream.current || rts.size >= MAX_CALL_PARTICIPANTS - 1) return null;
      const prof = await loadProfile(id);
      const again = rts.get(id); if (again) return again;
      if (finished || cancelled || !localStream.current) return null;

      const pc = new RTCPeerConnection({ iceServers });
      localStream.current.getTracks().forEach((t) => pc.addTrack(t, localStream.current!));
      // O transceptor de vídeo NÃO é criado aqui: quem oferece o cria em maybeOffer; quem atende usa o que a oferta criou
      // (veja o handler "offer"). Criar um de saída em quem atende não funciona: o navegador abre outro e o seu vídeo nunca sai.
      const raw = new Audio(); raw.autoplay = true;
      const translated = new Audio(); translated.autoplay = true;
      const lang = prof?.primary_language && isLanguage(prof.primary_language) ? prof.primary_language : "pt";
      const rt: Runtime = { id, lang, pc, videoSender: null, raw, translated, pendingIce: [], offered: false, audioTrack: null, session: null, sessionLang: null, speaking: false };
      rts.set(id, rt);
      if (rts.size >= 2) groupMode = true;
      clearTimeout(aloneTimer);
      setPeers((cur) => ({ ...cur, [id]: {
        id, name: prof?.display_name ?? "Participante", color: prof?.avatar_color ?? COR_AVATAR_PADRAO, photo: prof?.avatar_path ?? null, language: lang, conn: "connecting",
        video: null, camera: false, frames: false, translation: "off", speaking: false, notice: null, caption: emptyCaption, captionAt: 0 } }));

      pc.onicecandidate = (e) => { if (e.candidate) void send("ice", id, e.candidate.toJSON()); };
      pc.ontrack = (e) => {
        if (e.track.kind === "video") {
          // "frames": a imagem está chegando de fato. A faixa remota nasce "muted" e só desmuta quando chega o primeiro quadro.
          patch(id, { video: new MediaStream([e.track]), frames: !e.track.muted, ...(e.track.muted ? {} : { camera: true }) });
          e.track.onunmute = () => patch(id, { camera: true, frames: true });
          e.track.onmute = () => patch(id, { camera: false, frames: false });
          return;
        }
        rt.audioTrack = e.track;
        raw.srcObject = new MediaStream([e.track]); raw.play().catch(() => {});
        syncTranslation(rt); watchSpeaking(rt);
      };
      pc.onconnectionstatechange = () => {
        const s = pc.connectionState;
        if (s === "connected") {
          patch(id, { conn: "connected" }); setEverConnected(true); connectedOnce = true; announceCamera(); void tuneVideo(rt);
          // Quem entra pelo link (sem tocar em "Atender") deixava a chamada "tocando": depois de 45 s ela virava "perdida"
          // e caía no meio da conversa, levando a tradução junto. Conectou = chamada atendida.
          // (o .then é obrigatório: a consulta do Supabase só é enviada quando alguém espera o resultado)
          supabase.from("calls").update({ status: "active", answered_at: new Date().toISOString() }).eq("id", callId).eq("status", "ringing").then(() => {}, () => {});
        }
        else if (s === "disconnected") patch(id, { conn: "lost" });
        else if (s === "failed") {
          if (rts.size <= 1 && !groupMode) { setError("A conexão caiu."); void finish(true); } else removePeer(id);
        }
      };
      return rt;
    };

    const flushIce = async (rt: Runtime) => { while (rt.pendingIce.length) await rt.pc.addIceCandidate(rt.pendingIce.shift()!).catch(() => {}); };
    const maybeOffer = async (rt: Runtime) => {
      if (rt.offered || !subscribed || !shouldOffer(meId, rt.id)) return;
      rt.offered = true;
      try {
        // Vídeo sempre negociado (câmera desligada por padrão): ligar depois é só trocar a faixa, sem renegociar.
        if (!rt.videoSender) {
          rt.videoSender = rt.pc.addTransceiver("video", { direction: "sendrecv" }).sender;
          if (videoTrack) await rt.videoSender.replaceTrack(videoTrack).catch(() => {});
        }
        const offer = await rt.pc.createOffer(); await rt.pc.setLocalDescription(offer);
        void send("offer", rt.id, { type: offer.type, sdp: offer.sdp });
      } catch { rt.offered = false; }
    };

    /** Escolhe a faixa que será enviada (câmera crua ou invertida) e a coloca em todas as conexões e no preview. */
    const publishVideo = async () => {
      flipper?.stop(); flipper = null;
      if (camSource && flipRef.current) { const f = createFlippedTrack(camSource); flipper = f; videoTrack = f.track; }
      else videoTrack = camSource;
      const track = videoTrack;
      await Promise.all([...rts.values()].map((rt) => rt.videoSender?.replaceTrack(track).catch(() => {})));
      setLocalVideo(track ? new MediaStream([track]) : null);
      rts.forEach((rt) => { void tuneVideo(rt); });
    };
    /**
     * Abre a câmera e só devolve a faixa depois do primeiro quadro: algumas câmeras abrem e não entregam imagem
     * (presas por outro app, driver travado). Sem isso, o outro lado via só o avatar e ninguém sabia por quê.
     */
    const openCamera = async (): Promise<MediaStreamTrack | null> => {
      let lastError: unknown = null;
      for (let attempt = 0; attempt < CAMERA_OPEN_ATTEMPTS; attempt++) {
        // Erro passageiro (câmera ocupada por um instante, driver acordando): espera um pouco e tenta de novo,
        // da segunda vez com pedido mais simples (algumas câmeras recusam resolução e quadros por segundo).
        if (attempt > 0) await new Promise((r) => setTimeout(r, CAMERA_RETRY_DELAY_MS * attempt));
        if (cancelled || finished) return null;
        let stream: MediaStream;
        try { stream = await navigator.mediaDevices.getUserMedia({ video: attempt === 0 ? VIDEO_CONSTRAINTS : true }); }
        catch (e) { lastError = e; if (!isTransientCameraError(e)) break; continue; }
        const track = stream.getVideoTracks()[0];
        if (cancelled || finished) { stream.getTracks().forEach((t) => t.stop()); return null; }
        if (track && await waitFirstFrame(track, CAMERA_FIRST_FRAME_MS)) return track;
        stream.getTracks().forEach((t) => t.stop());
        lastError = null; // abriu, mas não entregou imagem
        if (cancelled || finished) return null;
      }
      setCameraError(lastError ? cameraErrorMessage(lastError) : CAMERA_NO_FRAMES_MESSAGE);
      return null;
    };
    // Uma operação de câmera por vez: clicar no botão enquanto a câmera ainda abre não cria duas capturas.
    let cameraOp: Promise<void> = Promise.resolve();
    const queueCamera = (op: () => Promise<void>) => (cameraOp = cameraOp.then(op, op));
    const useTrack = (track: MediaStreamTrack, recovered: boolean) => {
      // Câmera caiu no meio da chamada (desconectada, tomada por outro app): reabre uma vez; se cair de novo, desliga e avisa.
      track.onended = () => {
        if (camSource !== track) return;
        if (recovered) { void queueCamera(() => applyCamera(false)).then(() => setCameraError(CAMERA_LOST_MESSAGE)); return; }
        void queueCamera(async () => {
          if (camSource !== track || finished) return;
          camSource = null;
          const again = await openCamera();
          if (again && !finished && !cancelled) { useTrack(again, true); setCameraError(null); }
          await publishVideo();
          announceCamera();
        });
      };
      camSource = track;
    };
    const applyCamera = async (on: boolean) => {
      if (finished || on === !!camSource) return;
      if (on) {
        const track = await openCamera();
        if (!track) return;
        if (cancelled || finished) { track.stop(); return; }
        useTrack(track, false);
        setCameraError(null);
      } else {
        camSource?.stop(); camSource = null;
      }
      await publishVideo();
      announceCamera();
    };
    const setCamera = (on: boolean) => queueCamera(() => applyCamera(on));

    const cleanup = () => {
      clearTimeout(aloneTimer);
      [...rts.keys()].forEach(removePeer);
      flipper?.stop(); flipper = null; camSource?.stop(); camSource = null; videoTrack = null;
      myStream?.getTracks().forEach((t) => t.stop());
      if (localStream.current === myStream) localStream.current = null;
      supabase.removeChannel(channel);
    };
    const finish = async (notify: boolean, status: "ended" | "missed" = "ended") => {
      if (finished) return; finished = true;
      setEnded(true); setLocalVideo(null);
      const othersLeft = rts.size, group = groupMode || rts.size >= 2;
      if (notify) {
        await send("hangup", null);
        // Em chamada de grupo, sair não derruba os outros: a chamada só termina quando o último sai.
        if (!group || othersLeft === 0) await supabase.from("calls").update({ status, ended_at: new Date().toISOString() }).eq("id", callId).in("status", ["ringing", "active"]);
        // Ninguém atendeu (deu o tempo ou quem ligou desistiu): quem foi chamado recebe o aviso de chamada perdida,
        // no lugar do "está ligando". O servidor confere que a chamada terminou sem ser atendida.
        if (isCaller && initialStatus === "ringing" && !connectedOnce) notificar({ tipo: "chamada_perdida", id: callId });
      }
      await supabase.from("call_participants").update({ left_at: new Date().toISOString() }).eq("call_id", callId).eq("user_id", meId);
      cleanup();
    };

    api.current = {
      setCamera,
      flipChanged: () => { if (camSource) void publishVideo(); },
      hangup: () => { void finish(true); },
      invited: () => { groupMode = true; },
      languageChanged: () => {
        if (subscribed) void channel.track({ lang: myLangRef.current, sid, video: startVideoRef.current });
        rts.forEach(syncTranslation);
      },
    };

    (async () => {
      let stream: MediaStream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
      catch { if (!cancelled) { setError("Permita o acesso ao microfone para fazer chamadas."); await finish(true); } return; }
      if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
      myStream = stream; localStream.current = stream;

      await supabase.from("call_participants").upsert({ call_id: callId, user_id: meId }, { onConflict: "call_id,user_id", ignoreDuplicates: true });
      const ice = await fetch("/api/ice").then((r) => r.json()).catch(() => null);
      if (ice?.iceServers?.length) iceServers = ice.iceServers;
      if (startVideoRef.current) await setCamera(true);
      await supabase.realtime.setAuth(); // canal privado: o Realtime confere o login de quem entra

      channel
        .on("broadcast", { event: "offer" }, async ({ payload }) => {
          if (payload.to !== meId) return;
          let rt = await ensurePeer(payload.from);
          if (rt && rt.pc.remoteDescription) { removePeer(payload.from); rt = await ensurePeer(payload.from); } // a pessoa voltou (recarregou a página)
          if (!rt) return;
          await rt.pc.setRemoteDescription(payload.data as RTCSessionDescriptionInit); await flushIce(rt);
          // Quem atende envia vídeo pelo transceptor que a oferta criou (por padrão ele só receberia).
          const vt = rt.pc.getTransceivers().find((t) => t.receiver.track.kind === "video");
          if (vt) {
            vt.direction = "sendrecv"; rt.videoSender = vt.sender;
            if (videoTrack) await vt.sender.replaceTrack(videoTrack).catch(() => {});
          }
          const answer = await rt.pc.createAnswer(); await rt.pc.setLocalDescription(answer);
          void send("answer", rt.id, { type: answer.type, sdp: answer.sdp });
        })
        .on("broadcast", { event: "answer" }, async ({ payload }) => {
          if (payload.to !== meId) return;
          const rt = rts.get(payload.from); if (!rt) return;
          await rt.pc.setRemoteDescription(payload.data as RTCSessionDescriptionInit); await flushIce(rt);
        })
        .on("broadcast", { event: "ice" }, async ({ payload }) => {
          if (payload.to !== meId) return;
          const rt = await ensurePeer(payload.from); if (!rt) return;
          if (rt.pc.remoteDescription) await rt.pc.addIceCandidate(payload.data as RTCIceCandidateInit).catch(() => {});
          else rt.pendingIce.push(payload.data as RTCIceCandidateInit);
        })
        .on("broadcast", { event: "camera" }, ({ payload }) => { const c = parseCameraSignal(payload.data); if (c && rts.has(payload.from)) patch(payload.from, { camera: c.on }); })
        .on("broadcast", { event: "hangup" }, ({ payload }) => {
          if (!groupMode && rts.size < 2) { void finish(false); return; } // chamada 1:1: quem desliga encerra para os dois
          removePeer(payload.from);
        })
        .on("presence", { event: "sync" }, () => {
          const state = channel.presenceState<{ lang?: string; sid?: string; video?: boolean }>();
          for (const id of Object.keys(state).filter((k) => k !== meId)) {
            const meta = state[id]?.[0];
            void (async () => {
              let rt = rts.get(id);
              if (rt && meta?.sid && rt.sid && rt.sid !== meta.sid) { removePeer(id); rt = undefined; } // nova sessão da mesma pessoa
              rt = rt ?? (await ensurePeer(id) ?? undefined);
              if (!rt) return;
              if (meta?.sid) rt.sid = meta.sid;
              // Chamada de vídeo iniciada por outra pessoa: liga a minha câmera também (uma vez; dá para desligar no botão).
              if (meta?.video && !autoCam && !camSource && !startVideoRef.current) { autoCam = true; void setCamera(true); }
              if (meta?.lang && isLanguage(meta.lang) && meta.lang !== rt.lang) { rt.lang = meta.lang; patch(id, { language: meta.lang }); syncTranslation(rt); }
              void maybeOffer(rt);
            })();
          }
        })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "calls", filter: `id=eq.${callId}` }, (p) => {
          const st = (p.new as { status: string }).status;
          if (st === "declined" || st === "ended" || st === "missed") void finish(false);
        })
        .subscribe(async (s) => {
          // Recusado pelo canal privado (por exemplo, convite desfeito): não fica esperando para sempre.
          if (s === "CHANNEL_ERROR" && !subscribed && !cancelled) { setError("Não foi possível entrar na chamada. Tente de novo."); return; }
          if (s !== "SUBSCRIBED") return;
          subscribed = true;
          await channel.track({ lang: myLangRef.current, sid, video: startVideoRef.current });
          announceCamera();
        });

      if (isCaller && initialStatus === "ringing") {
        setTimeout(async () => {
          const { data } = await supabase.from("calls").select("status").eq("id", callId).single();
          if (!cancelled && !connectedOnce && data?.status === "ringing") void finish(true, "missed");
        }, RING_TIMEOUT_MS);
      }
    })();

    return () => { cancelled = true; if (!finished) { finished = true; cleanup(); } };
  }, [supabase, callId, meId, isCaller, initialStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { try { const v = localStorage.getItem("junto.flip") === "1"; flipRef.current = v; setFlip(v); } catch { /* sem armazenamento */ } }, []);
  // Legendas somem sozinhas depois de alguns segundos sem fala nova.
  useEffect(() => {
    const t = setInterval(() => setPeers((cur) => {
      const now = Date.now(); let changed = false; const next = { ...cur };
      for (const [id, v] of Object.entries(cur)) {
        const c = v.caption;
        if (v.captionAt && now - v.captionAt > CAPTION_TTL_MS && (c.final.length || c.partial || c.source)) { next[id] = { ...v, caption: emptyCaption }; changed = true; }
      }
      return changed ? next : cur;
    }), 1000);
    return () => clearInterval(t);
  }, []);
  const toggleFlip = () => { const v = !flipRef.current; flipRef.current = v; setFlip(v); try { localStorage.setItem("junto.flip", v ? "1" : "0"); } catch { /* ignore */ } api.current.flipChanged(); };
  useEffect(() => { myLangRef.current = myLang; api.current.languageChanged(); }, [myLang]);
  useEffect(() => { localStream.current?.getAudioTracks().forEach((t) => (t.enabled = !muted)); }, [muted]);
  // O SDK da tradução começa a carregar assim que a tela abre, antes de a outra pessoa atender.
  useEffect(() => { preloadTranslation(); }, []);
  useEffect(() => {
    const el = stageRef.current; if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setStage({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const live = !ended;
  // Quem já está na chamada; antes da primeira conexão, mostra também quem foi chamado (quadro aguardando).
  const remote: PeerView[] = Object.values(peers);
  if (!everConnected) for (const p of initialPeers) if (!peers[p.id]) remote.push({
    id: p.id, name: p.display_name, color: p.avatar_color, photo: p.avatar_path ?? null, language: p.primary_language, conn: "waiting", video: null, camera: false, frames: false,
    translation: "off", speaking: false, notice: null, caption: emptyCaption, captionAt: 0 });
  const group = remote.length >= 2;
  const self: PeerView = { id: meId, name: myName, color: myColor ?? COR_AVATAR_PADRAO, photo: myPhoto ?? null, language: myLang, conn: "connected", video: localVideo, camera: !!localVideo, frames: !!localVideo, translation: "off", speaking: false, notice: null, caption: emptyCaption, captionAt: 0 };
  const total = group ? remote.length + 1 : 1;
  const grid = bestGrid(total, stage.w, stage.h);
  const cellW = stage.w / (group ? grid.cols : 1), cellH = stage.h / (group ? grid.rows : 1);
  const u = uiScale(cellW, cellH);
  const avatarPx = Math.round(Math.max(48, Math.min(150, Math.min(cellW, cellH) * 0.3)));

  const connectedCount = remote.filter((p) => p.conn === "connected").length;
  const phase: CallPhase = ended ? "ended"
    : connectedCount > 0 ? "connected"
    : everConnected ? "reconnecting"
    : isCaller && initialStatus === "ringing" && Object.keys(peers).length === 0 ? "ringing" : "connecting";
  const slotsLeft = Math.max(0, MAX_CALL_PARTICIPANTS - (Object.keys(peers).length + 1) - invitedCount);

  return (
    <div className="escuro relative flex flex-1 flex-col overflow-hidden bg-noite text-white" style={{ fontSize: `${16 * u}px` }}>
      <div ref={stageRef} className="relative min-h-0 flex-1">
        {stage.w > 0 && (group ? (
          <div className="absolute inset-0 grid gap-[0.4em] p-[0.4em]" style={{ gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))` }}>
            {remote.map((p) => <CallTile key={p.id} view={p} myLanguage={myLang} captionsOn={captionsOn} avatarPx={avatarPx} className="relative rounded-[1em]" />)}
            <CallTile view={self} self myLanguage={myLang} captionsOn={captionsOn} avatarPx={avatarPx} className="relative rounded-[1em]" />
          </div>
        ) : (
          <>
            {remote[0] && <CallTile view={remote[0]} myLanguage={myLang} captionsOn={captionsOn} avatarPx={avatarPx} className="absolute inset-0" />}
            {localVideo && (
              <div className="absolute right-[0.8em] top-[2.6em] z-20 h-[11em] w-[8em] overflow-hidden rounded-[1em] shadow-lg ring-2 ring-white/50 sm:h-[12em] sm:w-[9em]">
                <CallTile view={self} self myLanguage={myLang} captionsOn={false} avatarPx={40} className="relative h-full w-full [&_p]:hidden" />
              </div>
            )}
          </>
        ))}
        <p role="status" className="pointer-events-none absolute left-1/2 top-[0.7em] z-20 -translate-x-1/2 rounded-full bg-black/45 px-[0.9em] py-[0.25em] text-[0.8em] font-semibold backdrop-blur">{grupo && phase === "ringing" ? `Chamando o grupo ${grupo}…` : PHASE_LABEL[phase]}</p>
        {(error || cameraError) && <p role="alert" className="absolute inset-x-0 top-[2.6em] z-20 mx-auto w-fit max-w-[80%] rounded-full bg-perigo px-[1em] py-[0.3em] text-center text-[0.8em] font-semibold text-white">{error ?? cameraError}</p>}

        {live && panel === "lang" && <LanguageSheet current={myLang} onPick={(c) => { setMyLang(c); setPanel(null); }} onClose={() => setPanel(null)} />}
        {live && panel === "invite" && <InviteSheet callId={callId} meId={meId} slotsLeft={slotsLeft}
          excludeIds={[meId, ...Object.keys(peers), ...initialPeers.map((p) => p.id)]}
          onInvited={() => { setInvitedCount((n) => n + 1); api.current.invited(); }} onClose={() => setPanel(null)} />}
      </div>
      {live ? (
        <CallControls muted={muted} cameraOn={!!localVideo} cameraBusy={cameraBusy} captionsOn={captionsOn} flip={flip} language={myLang}
          canInvite={slotsLeft > 0 && phase === "connected"}
          onMute={() => setMuted((m) => !m)}
          onCamera={async () => { setCameraBusy(true); try { await api.current.setCamera(!localVideo); } finally { setCameraBusy(false); } }}
          onFlip={toggleFlip} onCaptions={() => setCaptionsOn((c) => !c)} onLanguage={() => setPanel("lang")} onInvite={() => setPanel("invite")} onHangup={() => api.current.hangup()} />
      ) : (
        <div className="flex justify-center py-[0.8em]"><Link href={`/c/${conversationId}`} className="rounded-full bg-acento px-[1.5em] py-[0.8em] font-bold text-noite">Voltar à conversa</Link></div>
      )}
      <p className="px-[1em] pb-[0.5em] text-center text-[0.68em] text-white/50" style={{ paddingBottom: "max(0.5em, env(safe-area-inset-bottom))" }}>Use fones para evitar eco. As chamadas não são gravadas.</p>
    </div>
  );
}
