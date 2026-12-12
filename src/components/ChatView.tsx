"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { messageSchema } from "@/lib/validation";
import { languageName, vozDoIdioma } from "@/lib/languages";
import { translationErrorMessage } from "@/lib/translation/errors";
import { EMOJIS_REACAO, type GrupoAberto, type Message, type Profile, type Reaction, type Translation } from "@/lib/types";
import { AVISO_DIGITANDO_MS, DIGITANDO_MS, contarReacoes, digitandoAgora, quantosViram, resumoDaMensagem } from "@/lib/conversa";
import { Avatar, AvatarDoGrupo, Button } from "./ui";
import { AdicionarAoGrupo, RenomearGrupo } from "./Grupos";
import { erroDoGrupo, juntarNomes, MAX_PESSOAS_GRUPO, quemDigita, vistoNoGrupo } from "@/lib/grupos";
import { Icone } from "./Icone";
import { problemaDaFoto } from "@/lib/avatar";
import { BUCKET_FOTOS_CHAT, EMOJIS, inserirNoCursor, novoCaminhoFotoChat, reduzirFotoChat } from "@/lib/fotos-chat";
import { notificar } from "@/lib/push-cliente";
import { BUCKET_AUDIOS_CHAT, BYTES_MAX_AUDIO, duracaoCurta, gravar, novoCaminhoAudio, podeGravar, SEGUNDOS_MAX_AUDIO, type Gravacao, type Gravador } from "@/lib/audios-chat";

/** Motivos de denúncia (os valores são os aceitos pelo banco). */
const MOTIVOS = [
  { valor: "spam", nome: "Spam ou propaganda" },
  { valor: "harassment", nome: "Assédio ou ofensa" },
  { valor: "inappropriate", nome: "Conteúdo impróprio" },
  { valor: "impersonation", nome: "Fingindo ser outra pessoa" },
  { valor: "other", nome: "Outro motivo" },
] as const;

type Local = Message & { _status?: "sending" | "failed" };

/** Tem texto para mostrar e traduzir? (apagada, só foto ou voz ainda sem transcrição: não) */
const temTexto = (m: Message) => !m.deleted_at && m.original_text.trim() !== "";

/**
 * Tela da conversa. Na conversa 1:1, membros tem a outra pessoa; no grupo (0018), as outras pessoas do grupo cujo perfil
 * você pode ver (quem bloqueou ou foi bloqueado por você aparece como "Alguém").
 */
export function ChatView({ conversationId, meId, myLanguage, membros, grupo }: { conversationId: string; meId: string; myLanguage: string; membros: Profile[]; grupo: GrupoAberto | null }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const other = grupo ? undefined : membros[0];
  const perfis = useMemo(() => new Map(membros.map((p) => [p.id, p])), [membros]);
  const [nomeGrupo, setNomeGrupo] = useState(grupo?.nome ?? "");
  useEffect(() => { if (grupo) setNomeGrupo(grupo.nome); }, [grupo?.nome]); // eslint-disable-line react-hooks/exhaustive-deps
  const [janela, setJanela] = useState<"adicionar" | "renomear" | null>(null);
  const [msgs, setMsgs] = useState<Local[]>([]);
  const [tr, setTr] = useState<Record<string, Translation>>({});
  const [showOrig, setShowOrig] = useState<Set<string>>(new Set());
  const [text, setText] = useState(""); const [err, setErr] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [denunciando, setDenunciando] = useState(false);
  const [editando, setEditando] = useState<Local | null>(null);
  const [respondendo, setRespondendo] = useState<Local | null>(null);
  const [menuDe, setMenuDe] = useState<string | null>(null);
  const [emojis, setEmojis] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [gravando, setGravando] = useState<{ gravador: Gravador; segundos: number } | null>(null);
  const [enviandoAudio, setEnviandoAudio] = useState(false);
  const [podeAudio, setPodeAudio] = useState(false);
  const transcricoesPedidas = useRef(new Set<string>());
  const gravadorAtual = useRef<Gravador | null>(null);
  // Saiu da conversa gravando: descarta a gravação e solta o microfone.
  useEffect(() => () => { gravadorAtual.current?.cancelar(); }, []);
  const [urls, setUrls] = useState<Record<string, string>>({});
  /** Reações: mensagem → pessoa → emoji (vazio = tirou). */
  const [reacoes, setReacoes] = useState<Record<string, Record<string, string | null>>>({});
  /** Até quando cada membro leu a conversa (last_read_at): é o "visto". */
  const [leituras, setLeituras] = useState<Record<string, string>>({});
  /** Último aviso de "digitando" de cada pessoa. */
  const [avisos, setAvisos] = useState<Record<string, number>>({});
  const [agora, setAgora] = useState(() => Date.now());
  const [podeOuvir, setPodeOuvir] = useState(false);
  const [falando, setFalando] = useState<string | null>(null);
  const [destaque, setDestaque] = useState<string | null>(null);
  const urlsPedidas = useRef(new Set<string>());
  const campo = useRef<HTMLInputElement>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const canal = useRef<RealtimeChannel | null>(null);
  const ultimoAviso = useRef(0);
  const trRef = useRef(tr); trRef.current = tr;
  const pulled = useRef(new Set<string>());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // Só marca como lida com a conversa à vista: com a aba escondida, a outra pessoa veria "Visto" sem ninguém ter lido.
  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    supabase.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", conversationId).eq("user_id", meId).then(() => {});
  }, [supabase, conversationId, meId]);
  useEffect(() => {
    const voltou = () => { if (document.visibilityState === "visible") markRead(); };
    document.addEventListener("visibilitychange", voltou); window.addEventListener("focus", voltou);
    return () => { document.removeEventListener("visibilitychange", voltou); window.removeEventListener("focus", voltou); };
  }, [markRead]);

  /**
   * Notificação para quem recebe, já com a tradução no idioma dela: espera a tradução terminar, mas no máximo 4 s
   * (8 s na mensagem de voz, que ainda é transcrita): o aviso não pode atrasar por causa do tradutor.
   */
  const avisarQuemRecebe = useCallback((id: string, traduzindo: Promise<unknown>, maximo = 4000) => {
    let feito = false;
    const ir = () => { if (!feito) { feito = true; notificar({ tipo: "mensagem", id }); } };
    void traduzindo.finally(ir);
    setTimeout(ir, maximo);
  }, []);

  const requestTranslation = useCallback(async (id: string) => {
    try {
      const r = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message_id: id }) });
      const body = (await r.json().catch(() => null)) as { reason?: string; results?: { target_language: string; status: string; reason?: string; translated_text?: string }[] } | null;
      const mineOk = body?.results?.find((x) => x.target_language === myLanguage && x.status === "ok" && x.translated_text);
      // Sem chave de serviço no servidor a tradução vem na resposta (não fica gravada): mostramos direto.
      if (mineOk?.translated_text) { setTr((c) => (c[id]?.status === "ok" ? c : { ...c, [id]: { id: `local-${id}`, message_id: id, target_language: myLanguage, translated_text: mineOk.translated_text!, status: "ok" } })); return; }
      const failed = body?.results?.find((x) => x.status === "failed");
      // O original continua visível; só explicamos, em linguagem simples, por que não houve tradução.
      if (failed || r.status >= 400) {
        const reason = failed?.reason ?? body?.reason ?? (r.status === 429 ? "throttled" : r.status === 503 ? "not_configured" : "unavailable");
        setErr(translationErrorMessage(reason));
        setTr((c) => (c[id] ? c : { ...c, [id]: { id: `local-${id}`, message_id: id, target_language: myLanguage, translated_text: null, status: "failed" } }));
      }
    } catch {
      setErr(translationErrorMessage("network"));
      setTr((c) => (c[id] ? c : { ...c, [id]: { id: `local-${id}`, message_id: id, target_language: myLanguage, translated_text: null, status: "failed" } }));
    }
  }, [myLanguage]);

  // Traduções pendentes: consulta a cada 2 s (até ~40 s). Mais leve para o Realtime do que assinar todas as traduções do idioma.
  useEffect(() => {
    const pending = () => msgs.filter((m) => m.sender_id !== meId && m.original_language !== myLanguage && temTexto(m) && !m.id.startsWith("tmp-") && !trRef.current[m.id]).map((m) => m.id);
    if (!pending().length) return;
    let tries = 0;
    const t = setInterval(async () => {
      const ids = pending();
      if (!ids.length || ++tries > 20) { clearInterval(t); return; }
      const { data } = await supabase.from("message_translations").select("*").in("message_id", ids).eq("target_language", myLanguage);
      if (data?.length) setTr((cur) => ({ ...cur, ...Object.fromEntries((data as Translation[]).map((x) => [x.message_id, x])) }));
    }, 2000);
    return () => clearInterval(t);
  }, [msgs, meId, myLanguage, supabase]);

  // Quem recebe também pede a tradução se ela não chegou em ~2,5 s (o remetente pode ter fechado a página).
  useEffect(() => {
    for (const m of msgs) {
      if (m.sender_id === meId || m.original_language === myLanguage || !temTexto(m) || m.id.startsWith("tmp-") || pulled.current.has(m.id) || trRef.current[m.id]) continue;
      pulled.current.add(m.id);
      setTimeout(() => { if (alive.current && !trRef.current[m.id]) void requestTranslation(m.id); }, 2500);
    }
  }, [msgs, meId, myLanguage, requestTranslation]);

  useEffect(() => {
    let cancelled = false;
    const guardarReacao = (r: Reaction) => setReacoes((cur) => ({ ...cur, [r.message_id]: { ...cur[r.message_id], [r.user_id]: r.emoji } }));
    (async () => {
      const [{ data }, { data: membros }, { data: rs }] = await Promise.all([
        supabase.from("messages").select("*").eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(200),
        supabase.from("conversation_members").select("user_id, last_read_at").eq("conversation_id", conversationId),
        supabase.from("message_reactions").select("message_id, user_id, conversation_id, emoji").eq("conversation_id", conversationId),
      ]);
      if (cancelled) return;
      setMsgs((data ?? []) as Message[]);
      setLeituras(Object.fromEntries((membros ?? []).map((m) => [m.user_id as string, m.last_read_at as string])));
      const mapa: Record<string, Record<string, string | null>> = {};
      for (const r of (rs ?? []) as Reaction[]) (mapa[r.message_id] ??= {})[r.user_id] = r.emoji;
      setReacoes(mapa);
      const ids = (data ?? []).map((m) => m.id);
      if (ids.length) {
        const { data: t } = await supabase.from("message_translations").select("*").in("message_id", ids).eq("target_language", myLanguage);
        if (!cancelled) setTr(Object.fromEntries(((t ?? []) as Translation[]).map((x) => [x.message_id, x])));
      }
      markRead();
    })();

    let wasDown = false;
    const catchUp = async () => {
      const { data } = await supabase.from("messages").select("*").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(50);
      if (cancelled || !data) return;
      setMsgs((cur) => { const have = new Set(cur.map((x) => x.id)); const add = (data as Message[]).filter((x) => !have.has(x.id)).reverse(); return add.length ? [...cur, ...add] : cur; });
    };
    const filtro = `conversation_id=eq.${conversationId}`;
    const ch = supabase.channel(`chat:${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: filtro }, (p) => {
        const m = p.new as Message;
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
        if (m.sender_id !== meId) { markRead(); setAvisos((a) => { if (!a[m.sender_id]) return a; const n = { ...a }; delete n[m.sender_id]; return n; }); }
      })
      // Editada ou apagada (pela própria pessoa, em qualquer aparelho): troca na tela e esquece a tradução antiga.
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: filtro }, (p) => {
        const m = p.new as Message;
        setMsgs((cur) => cur.map((x) => (x.id === m.id ? { ...x, ...m } : x)));
        setTr((c) => { if (!c[m.id]) return c; const n = { ...c }; delete n[m.id]; return n; });
        pulled.current.delete(m.id);
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_reactions", filter: filtro }, (p) => guardarReacao(p.new as Reaction))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "message_reactions", filter: filtro }, (p) => guardarReacao(p.new as Reaction))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_members", filter: filtro }, (p) => {
        const r = p.new as { user_id: string; last_read_at: string };
        setLeituras((l) => ({ ...l, [r.user_id]: r.last_read_at }));
      })
      // Grupo: alguém entrou (recarrega os membros) ou trocou o nome.
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "conversation_members", filter: filtro }, (p) => {
        const r = p.new as { user_id: string; last_read_at: string };
        setLeituras((l) => ({ ...l, [r.user_id]: r.last_read_at }));
        router.refresh();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations", filter: `id=eq.${conversationId}` }, (p) => {
        const nome = (p.new as { nome?: string | null }).nome;
        if (nome) setNomeGrupo(nome);
      })
      .subscribe((s) => {
        setLive(s === "SUBSCRIBED");
        // Voltou a conectar depois de uma queda: busca o que chegou enquanto estava fora.
        if (s === "SUBSCRIBED" && wasDown) { void catchUp(); }
        wasDown = s !== "SUBSCRIBED";
      });
    return () => { cancelled = true; supabase.removeChannel(ch); };
  }, [supabase, conversationId, meId, myLanguage, markRead, router]);

  // "Digitando…": canal privado da conversa (migration 0015), só os membros enviam e recebem. Nada fica gravado.
  useEffect(() => {
    const ch = supabase.channel(`conversa:${conversationId}`, { config: { private: true, broadcast: { self: false } } })
      .on("broadcast", { event: "digitando" }, ({ payload }) => {
        const de = (payload as { de?: unknown } | null)?.de;
        if (typeof de === "string" && de !== meId) { setAvisos((a) => ({ ...a, [de]: Date.now() })); setAgora(Date.now()); }
      })
      .subscribe();
    canal.current = ch;
    return () => { canal.current = null; supabase.removeChannel(ch); };
  }, [supabase, conversationId, meId]);
  useEffect(() => {
    if (!Object.keys(avisos).length) return;
    const t = setTimeout(() => setAgora(Date.now()), DIGITANDO_MS);
    return () => clearTimeout(t);
  }, [avisos, agora]);
  const quemEstaDigitando = digitandoAgora(avisos, agora);
  const digitando = quemEstaDigitando.length > 0;

  // Ler em voz alta: a voz do próprio aparelho (não gasta cota nem manda nada para fora).
  useEffect(() => {
    setPodeOuvir(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); };
  }, []);
  function ouvir(id: string, texto: string, idioma: string) {
    setMenuDe(null);
    const s = window.speechSynthesis;
    s.cancel();
    if (falando === id) { setFalando(null); return; }
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = vozDoIdioma(idioma);
    const vozes = s.getVoices();
    u.voice = vozes.find((v) => v.lang.toLowerCase() === u.lang.toLowerCase()) ?? vozes.find((v) => v.lang.toLowerCase().startsWith(idioma)) ?? null;
    u.onend = u.onerror = () => setFalando((f) => (f === id ? null : f));
    setFalando(id);
    s.speak(u);
  }

  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  // Fotos e áudios: os buckets são privados; cada arquivo ganha um link temporário (1 h), pedido em lote.
  useEffect(() => {
    for (const [bucket, campo] of [[BUCKET_FOTOS_CHAT, "image_path"], [BUCKET_AUDIOS_CHAT, "audio_path"]] as const) {
      const faltam = [...new Set(msgs.map((m) => m[campo]).filter((p): p is string => !!p && !urlsPedidas.current.has(p)))];
      if (!faltam.length) continue;
      faltam.forEach((p) => urlsPedidas.current.add(p));
      void supabase.storage.from(bucket).createSignedUrls(faltam, 3600).then(({ data }) => {
        const novas = (data ?? []).filter((d) => d.path && d.signedUrl).map((d) => [d.path as string, d.signedUrl as string] as const);
        if (novas.length && alive.current) setUrls((u) => ({ ...u, ...Object.fromEntries(novas) }));
      });
    }
  }, [msgs, supabase]);

  // Gravar áudio: só onde o navegador sabe (MediaRecorder).
  useEffect(() => { setPodeAudio(podeGravar()); }, []);
  useEffect(() => {
    if (!gravando) return;
    const t = setInterval(() => setGravando((g) => (g ? { ...g, segundos: (Date.now() - g.gravador.inicio) / 1000 } : g)), 250);
    return () => clearInterval(t);
  }, [gravando?.gravador]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Pede a transcrição da mensagem de voz (o servidor grava o texto) e, com o texto, a tradução. */
  const transcrever = useCallback(async (id: string) => {
    transcricoesPedidas.current.add(id);
    try {
      const r = await fetch("/api/audio/transcrever", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message_id: id }) });
      const j = (await r.json().catch(() => null)) as { texto?: string; idioma?: string; reason?: string } | null;
      if (!r.ok) { if (j?.reason) setErr(translationErrorMessage(j.reason)); return; }
      if (j?.texto) {
        setMsgs((c) => c.map((x) => (x.id === id && !x.original_text ? { ...x, original_text: j.texto!, original_language: j.idioma ?? x.original_language } : x)));
        await requestTranslation(id);
      }
    } catch { /* sem rede: quem abrir a conversa depois pede de novo */ }
  }, [requestTranslation]);

  // Voz ainda sem transcrição (quem enviou pode ter fechado a página): quem está com a conversa aberta pede, uma vez.
  useEffect(() => {
    for (const m of msgs) {
      if (!m.audio_path || m.deleted_at || m.original_text.trim() || m.id.startsWith("tmp-") || transcricoesPedidas.current.has(m.id)) continue;
      transcricoesPedidas.current.add(m.id);
      const espera = Math.max(0, 15_000 - (Date.now() - Date.parse(m.created_at)));
      setTimeout(() => { if (alive.current) void transcrever(m.id); }, espera);
    }
  }, [msgs, transcrever]);

  /** Texto que aparece na tela para a mensagem: a tradução (se houver e não pediram o original) ou o original. */
  function textoVisivel(m: Message): { texto: string; idioma: string } {
    const t = tr[m.id];
    const traduzida = m.sender_id !== meId && m.original_language !== myLanguage && !showOrig.has(m.id) && t?.status === "ok" && t.translated_text;
    return traduzida ? { texto: t.translated_text!, idioma: myLanguage } : { texto: m.original_text, idioma: m.original_language };
  }
  const nomeDe = (id: string) => (id === meId ? "Você" : perfis.get(id)?.display_name ?? "Alguém");

  function irPara(id: string) {
    document.getElementById(`msg-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    setDestaque(id);
    setTimeout(() => setDestaque((d) => (d === id ? null : d)), 1600);
  }

  function aoDigitar(v: string) {
    setText(v);
    if (editando || !v.trim() || Date.now() - ultimoAviso.current < AVISO_DIGITANDO_MS) return;
    ultimoAviso.current = Date.now();
    void canal.current?.send({ type: "broadcast", event: "digitando", payload: { de: meId } });
  }

  function comecarEdicao(m: Local) {
    setMenuDe(null); setRespondendo(null); setEditando(m); setText(m.original_text); setEmojis(false);
    setTimeout(() => campo.current?.focus(), 0);
  }
  function cancelarEdicao() { setEditando(null); setText(""); }
  function responder(m: Local) {
    setMenuDe(null); if (editando) cancelarEdicao(); setRespondendo(m);
    setTimeout(() => campo.current?.focus(), 0);
  }

  async function reagir(m: Local, emoji: string | null) {
    setMenuDe(null);
    const antes = reacoes[m.id]?.[meId] ?? null;
    const novo = emoji === antes ? null : emoji;
    setReacoes((r) => ({ ...r, [m.id]: { ...r[m.id], [meId]: novo } }));
    const { error } = await supabase.from("message_reactions").upsert({ message_id: m.id, user_id: meId, conversation_id: conversationId, emoji: novo }, { onConflict: "message_id,user_id" });
    if (error) { setReacoes((r) => ({ ...r, [m.id]: { ...r[m.id], [meId]: antes } })); setErr("Não foi possível reagir. Tente de novo."); }
  }

  async function salvarEdicao() {
    const m = editando; if (!m) return;
    const novo = text.trim();
    if (!novo && !m.image_path && !m.audio_path) return setErr("A mensagem não pode ficar vazia. Para tirar, use Apagar.");
    if (novo.length > 4000) return setErr("Mensagem muito longa");
    setEditando(null); setText("");
    if (novo === m.original_text) return;
    const antes = msgs.find((x) => x.id === m.id);
    setMsgs((c) => c.map((x) => (x.id === m.id ? { ...x, original_text: novo, edited_at: new Date().toISOString() } : x)));
    const { error } = await supabase.from("messages").update({ original_text: novo }).eq("id", m.id);
    if (error) { if (antes) setMsgs((c) => c.map((x) => (x.id === m.id ? antes : x))); return setErr("Não foi possível editar a mensagem. Tente de novo."); }
    setTr((c) => { const n = { ...c }; delete n[m.id]; return n; });
    if (novo) void requestTranslation(m.id);
  }

  async function apagar(m: Local) {
    setMenuDe(null);
    if (!confirm("Apagar esta mensagem para todos?")) return;
    const antes = msgs.find((x) => x.id === m.id);
    setMsgs((c) => c.map((x) => (x.id === m.id ? { ...x, original_text: "", image_path: null, audio_path: null, audio_segundos: null, deleted_at: new Date().toISOString() } : x)));
    const { error } = await supabase.from("messages").update({ deleted_at: new Date().toISOString() }).eq("id", m.id);
    if (error) { if (antes) setMsgs((c) => c.map((x) => (x.id === m.id ? antes : x))); return setErr("Não foi possível apagar a mensagem. Tente de novo."); }
    if (m.image_path) await supabase.storage.from(BUCKET_FOTOS_CHAT).remove([m.image_path]);
    if (m.audio_path) await supabase.storage.from(BUCKET_AUDIOS_CHAT).remove([m.audio_path]);
    if (editando?.id === m.id) cancelarEdicao();
    if (respondendo?.id === m.id) setRespondendo(null);
  }

  async function enviarFoto(file: File) {
    setErr(null); setEmojis(false);
    const problema = problemaDaFoto(file);
    if (problema) return setErr(problema);
    setEnviandoFoto(true);
    const legenda = text.trim().slice(0, 4000);
    const resposta = respondendo?.id ?? null;
    try {
      let foto: Blob;
      try { foto = await reduzirFotoChat(file); } catch { return setErr("Não foi possível abrir essa imagem. Tente outra (JPG ou PNG)."); }
      const caminho = novoCaminhoFotoChat(meId);
      const up = await supabase.storage.from(BUCKET_FOTOS_CHAT).upload(caminho, foto, { contentType: "image/jpeg" });
      if (up.error) return setErr("Não foi possível enviar a foto. Confira a internet e tente de novo.");
      const { data, error } = await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: meId, original_text: legenda, original_language: myLanguage, image_path: caminho, reply_to: resposta }).select().single();
      if (error || !data) {
        await supabase.storage.from(BUCKET_FOTOS_CHAT).remove([caminho]);
        return setErr(error?.message?.includes("rate_limited") ? "Você está enviando mensagens rápido demais. Aguarde alguns segundos." : "Não foi possível enviar a foto. Tente de novo.");
      }
      setText(""); setRespondendo(null);
      setMsgs((c) => (c.some((m) => m.id === data.id) ? c : [...c, data as Message]));
      avisarQuemRecebe(data.id, legenda ? requestTranslation(data.id) : Promise.resolve());
    } finally {
      setEnviandoFoto(false);
    }
  }

  async function comecarGravacao() {
    setErr(null); setEmojis(false);
    try {
      // Chegou ao limite de 2 minutos: envia sozinho.
      const g = await gravar(() => { void pararGravacao(true); });
      gravadorAtual.current = g;
      setGravando({ gravador: g, segundos: 0 });
    } catch {
      setErr("Não foi possível usar o microfone. Toque no cadeado ao lado do endereço do site e permita o Microfone.");
    }
  }
  async function pararGravacao(enviar: boolean) {
    const g = gravadorAtual.current;
    gravadorAtual.current = null;
    setGravando(null);
    if (!g) return;
    if (!enviar) { g.cancelar(); return; }
    const gravacao = await g.parar();
    if (gravacao) await enviarAudio(gravacao);
  }
  async function enviarAudio({ blob, segundos, formato }: Gravacao) {
    if (blob.size > BYTES_MAX_AUDIO) return setErr("O áudio ficou grande demais. Grave uma mensagem mais curta.");
    setEnviandoAudio(true);
    const resposta = respondendo?.id ?? null;
    try {
      const caminho = novoCaminhoAudio(meId, formato.ext);
      const up = await supabase.storage.from(BUCKET_AUDIOS_CHAT).upload(caminho, blob, { contentType: formato.tipo });
      if (up.error) return setErr("Não foi possível enviar o áudio. Confira a internet e tente de novo.");
      const { data, error } = await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: meId, original_text: "", original_language: myLanguage, audio_path: caminho, audio_segundos: segundos, reply_to: resposta }).select().single();
      if (error || !data) {
        await supabase.storage.from(BUCKET_AUDIOS_CHAT).remove([caminho]);
        return setErr(error?.message?.includes("rate_limited") ? "Você está enviando mensagens rápido demais. Aguarde alguns segundos." : "Não foi possível enviar o áudio. Tente de novo.");
      }
      setRespondendo(null);
      setMsgs((c) => (c.some((m) => m.id === data.id) ? c : [...c, data as Message]));
      avisarQuemRecebe(data.id, transcrever(data.id), 8000);
    } finally {
      setEnviandoAudio(false);
    }
  }

  function porEmoji(e: string) {
    const el = campo.current;
    const r = inserirNoCursor(text, e, el?.selectionStart, el?.selectionEnd);
    setText(r.texto);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(r.cursor, r.cursor); });
  }

  async function send(e: React.FormEvent, retry?: Local) {
    e.preventDefault(); setErr(null); setEmojis(false);
    if (editando && !retry) return salvarEdicao();
    const parsed = messageSchema.safeParse({ conversation_id: conversationId, text: retry?.original_text ?? text });
    if (!parsed.success) return setErr(parsed.error.issues[0].message);
    const resposta = retry ? retry.reply_to ?? null : respondendo?.id ?? null;
    const tempId = retry?.id ?? `tmp-${crypto.randomUUID()}`;
    const temp: Local = { id: tempId, conversation_id: conversationId, sender_id: meId, original_text: parsed.data.text, original_language: myLanguage, created_at: new Date().toISOString(), reply_to: resposta, _status: "sending" };
    setMsgs((c) => (retry ? c.map((m) => (m.id === tempId ? temp : m)) : [...c, temp]));
    if (!retry) { setText(""); setRespondendo(null); }
    const { data, error } = await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: meId, original_text: parsed.data.text, original_language: myLanguage, reply_to: resposta }).select().single();
    if (error || !data) {
      setMsgs((c) => c.map((m) => (m.id === tempId ? { ...m, _status: "failed" } : m)));
      if (error?.message?.includes("rate_limited")) setErr("Você está enviando mensagens rápido demais. Aguarde alguns segundos.");
      return;
    }
    // o evento realtime pode chegar antes do retorno: evitamos duplicar
    setMsgs((c) => { const without = c.filter((m) => m.id !== tempId); return without.some((m) => m.id === data.id) ? without : [...without, data as Message]; });
    avisarQuemRecebe(data.id, requestTranslation(data.id));
  }

  /**
   * Ligar. No grupo, a chamada vai para a primeira pessoa e as outras (até 4 no total) recebem o convite já enquanto
   * toca; quem atender primeiro entra, e os outros podem entrar depois.
   */
  async function startCall(video = false) {
    const alvo = membros[0];
    if (!alvo) return setErr("Ninguém do grupo pode receber a chamada agora.");
    const { data, error } = await supabase.from("calls").insert({ conversation_id: conversationId, caller_id: meId, callee_id: alvo.id }).select("id").single();
    if (error || !data) return setErr("Não foi possível iniciar a chamada.");
    if (grupo) {
      for (const p of membros.slice(1, MAX_PESSOAS_GRUPO - 1)) await supabase.from("call_invites").insert({ call_id: data.id, user_id: p.id, invited_by: meId });
    }
    notificar({ tipo: "chamada", id: data.id });
    router.push(`/chamada/${data.id}${video ? "?video=1" : ""}`);
  }
  async function sairDoGrupo() {
    if (!confirm(`Sair do grupo "${nomeGrupo}"? Você deixa de ver as mensagens dele. Se você for a última pessoa, o grupo é apagado.`)) return;
    const r = await fetch("/api/grupos/sair", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ conversation_id: conversationId }) }).catch(() => null);
    const j = (await r?.json().catch(() => null)) as { error?: string } | null;
    if (!r?.ok) return setErr(erroDoGrupo(j?.error));
    window.dispatchEvent(new Event("junto:conversas"));
    router.push("/");
    router.refresh();
  }
  async function block() {
    if (!other) return;
    if (!confirm(`Bloquear ${other.display_name}? Vocês não poderão trocar mensagens nem chamadas.`)) return;
    const { error } = await supabase.from("blocks").insert({ blocker_id: meId, blocked_id: other.id });
    setErr(error ? "Não foi possível bloquear." : `${other.display_name} foi bloqueado.`);
  }
  async function report(reason: string) {
    setDenunciando(false);
    if (!other) return;
    const { error } = await supabase.from("reports").insert({ reporter_id: meId, reported_id: other.id, reason });
    setErr(error ? "Não foi possível enviar a denúncia. Tente de novo." : "Denúncia enviada. Obrigado.");
  }

  const porId = useMemo(() => new Map(msgs.map((m) => [m.id, m])), [msgs]);

  return (
    <>
      <header className="flex items-center gap-3 border-b border-marca/10 bg-cartao p-3">
        <Link href="/" className="-ml-1 rounded-full p-2 md:hidden" aria-label="Voltar para as conversas"><Icone nome="back" className="h-6 w-6" /></Link>
        {grupo ? <AvatarDoGrupo /> : other && <Avatar name={other.display_name} color={other.avatar_color} photo={other.avatar_path} />}
        <div className="min-w-0 flex-1">
          <p className="truncate font-extrabold">{grupo ? nomeGrupo : other?.display_name}</p>
          <p className={`truncate text-xs ${digitando ? "font-bold text-realce" : "text-tinta-suave"}`} aria-live="polite">
            {grupo
              ? (digitando ? quemDigita(quemEstaDigitando.map(nomeDe)) : `${juntarNomes(["Você", ...membros.map((p) => p.display_name), ...(grupo.total - 1 > membros.length ? ["mais alguém"] : [])])} · ${live ? "conectado" : "reconectando…"}`)
              : (digitando ? "digitando…" : `Fala ${languageName(other?.primary_language ?? myLanguage)} · ${live ? "conectado" : "reconectando…"}`)}
          </p>
        </div>
        <Button variant="soft" onClick={() => startCall(false)} aria-label="Ligar (voz)" title="Chamada de voz com tradução" className="flex items-center gap-1.5 px-3.5 sm:px-5"><Icone nome="phone" className="h-[18px] w-[18px]" /><span className="hidden sm:inline">Ligar</span></Button>
        <Button variant="primary" onClick={() => startCall(true)} aria-label="Chamada de vídeo" title="Chamada de vídeo com tradução" className="flex items-center gap-1.5 px-3.5 sm:px-5"><Icone nome="cam" className="h-[18px] w-[18px]" /><span className="hidden sm:inline">Vídeo</span></Button>
        {/* Escolher um item fecha o menu (o <details> ficaria aberto por trás da janela que abre). */}
        <details className="relative" onClick={(e) => { if ((e.target as HTMLElement).closest("button")) e.currentTarget.open = false; }}>
          <summary className="flex cursor-pointer list-none items-center rounded-full p-2 text-tinta-suave hover:bg-fundo" aria-label="Mais opções" title="Mais opções"><Icone nome="more" className="h-6 w-6" /></summary>
          <div className="absolute right-0 z-10 mt-1 w-48 rounded-2xl bg-cartao p-1 text-sm font-semibold shadow-lg ring-1 ring-marca/10">
            {grupo ? (<>
              <button onClick={() => setJanela("renomear")} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-fundo">Renomear grupo</button>
              {grupo.total < MAX_PESSOAS_GRUPO && <button onClick={() => setJanela("adicionar")} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-fundo">Adicionar pessoa</button>}
              <button onClick={() => void sairDoGrupo()} className="block w-full rounded-xl px-3 py-2 text-left text-perigo hover:bg-fundo">Sair do grupo</button>
            </>) : (<>
              <button onClick={() => setDenunciando(true)} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-fundo">Denunciar</button>
              <button onClick={block} className="block w-full rounded-xl px-3 py-2 text-left text-perigo hover:bg-fundo">Bloquear</button>
            </>)}
          </div>
        </details>
      </header>

      {/* Toque fora fecha o menu da mensagem. */}
      {menuDe && <div className="fixed inset-0 z-10" aria-hidden onClick={() => setMenuDe(null)} />}
      <div className="flex-1 space-y-2 overflow-y-auto p-4" role="log" aria-live="polite">
        {msgs.length === 0 && <p className="m-auto mt-16 text-center text-tinta-suave">{grupo || !other ? "Escreva no seu idioma. Cada pessoa do grupo recebe no idioma dela." : `Escreva no seu idioma. ${other.display_name} recebe em ${languageName(other.primary_language)}.`}</p>}
        {msgs.map((m, i) => {
          const mine = m.sender_id === meId;
          const comNome = !!grupo && !mine && (i === 0 || msgs[i - 1].sender_id !== m.sender_id);
          const t = tr[m.id];
          const apagada = !!m.deleted_at;
          const texto = temTexto(m);
          const needs = !mine && m.original_language !== myLanguage && texto;
          const orig = showOrig.has(m.id);
          const body = !needs || orig ? m.original_text : t?.status === "ok" && t.translated_text ? t.translated_text : null;
          const podeMenu = !apagada && !m.id.startsWith("tmp-") && !m._status;
          const url = m.image_path ? urls[m.image_path] : undefined;
          const citada = m.reply_to ? porId.get(m.reply_to) : undefined;
          const pills = apagada ? [] : contarReacoes(reacoes[m.id], meId);
          const minha = reacoes[m.id]?.[meId] ?? null;
          const viram = mine && !m._status ? quantosViram(leituras, m.created_at, meId) : 0;
          const visto = viram > 0;
          const situacao = grupo ? vistoNoGrupo(viram, grupo.total - 1) : visto ? "Visto" : "Enviado";
          const visivel = textoVisivel(m);
          const menu = podeMenu && (
            <div className="relative">
              <button type="button" onClick={() => setMenuDe(menuDe === m.id ? null : m.id)} aria-label="Opções da mensagem" aria-expanded={menuDe === m.id} title="Reagir, responder e mais"
                className="rounded-full p-1.5 text-tinta-suave opacity-60 hover:bg-cartao hover:opacity-100 focus:opacity-100"><Icone nome="more" className="h-5 w-5" /></button>
              {menuDe === m.id && (
                <div className={`absolute ${mine ? "right-0" : "left-0"} top-full z-20 mt-1 w-60 rounded-2xl bg-cartao p-1 text-sm font-semibold shadow-lg ring-1 ring-marca/10`}>
                  <div role="group" aria-label="Reagir" className="flex justify-between border-b border-marca/10 px-1 pb-1">
                    {EMOJIS_REACAO.map((e) => (
                      <button key={e} type="button" onClick={() => reagir(m, e)} aria-label={`Reagir com ${e}`} aria-pressed={minha === e}
                        className={`rounded-xl p-1.5 text-xl leading-none hover:bg-fundo ${minha === e ? "bg-marca-clara" : ""}`}>{e}</button>
                    ))}
                  </div>
                  <button type="button" onClick={() => responder(m)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-fundo"><Icone nome="reply" className="h-4 w-4" />Responder</button>
                  {texto && podeOuvir && <button type="button" onClick={() => ouvir(m.id, visivel.texto, visivel.idioma)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-fundo"><Icone nome="volume" className="h-4 w-4" />{falando === m.id ? "Parar de ouvir" : "Ouvir em voz alta"}</button>}
                  {mine && (!m.audio_path || texto) && <button type="button" onClick={() => comecarEdicao(m)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left hover:bg-fundo"><Icone nome="edit" className="h-4 w-4" />{m.audio_path ? "Corrigir transcrição" : "Editar"}</button>}
                  {mine && <button type="button" onClick={() => apagar(m)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-perigo hover:bg-fundo"><Icone nome="trash" className="h-4 w-4" />Apagar</button>}
                </div>
              )}
            </div>
          );
          return (
            <div key={m.id} id={`msg-${m.id}`} className={`group flex items-center gap-1 ${mine ? "justify-end" : "justify-start"}`}>
              {mine && menu}
              <div className={`flex max-w-[80%] flex-col ${mine ? "items-end" : "items-start"}`}>
                {comNome && <p className="px-3 pb-0.5 text-xs font-bold text-realce">{nomeDe(m.sender_id)}</p>}
                <div className={`max-w-full rounded-3xl px-4 py-2.5 transition ${apagada ? "bg-transparent italic ring-1 ring-marca/15" : mine ? "rounded-br-md bg-marca text-white" : "rounded-bl-md bg-cartao shadow-sm ring-1 ring-marca/10"} ${editando?.id === m.id || destaque === m.id ? "ring-2 ring-acento" : ""}`}>
                  {apagada ? <p className="text-sm text-tinta-suave">Mensagem apagada</p> : (<>
                    {m.reply_to && (
                      <button type="button" onClick={() => citada && irPara(citada.id)} aria-label={citada ? `Resposta a ${nomeDe(citada.sender_id)}: ver mensagem` : "Resposta a uma mensagem anterior"}
                        className={`-mx-1 mb-1.5 block w-[calc(100%+0.5rem)] rounded-2xl border-l-4 px-3 py-1.5 text-left text-sm ${mine ? "border-white/70 bg-white/15" : "border-marca bg-fundo"}`}>
                        <span className="block text-xs font-extrabold">{citada ? nomeDe(citada.sender_id) : "Mensagem anterior"}</span>
                        <span className="line-clamp-2 opacity-90">{citada ? resumoDaMensagem(citada, textoVisivel(citada).texto) : "Role para cima para ver."}</span>
                      </button>
                    )}
                    {m.image_path && (url
                      ? <a href={url} target="_blank" rel="noreferrer" className="-mx-2 -mt-1 mb-1 block"><img src={url} alt={`Foto enviada por ${mine ? "você" : nomeDe(m.sender_id)}`} loading="lazy" className="max-h-80 w-full rounded-2xl object-cover" /></a>
                      : <div className="-mx-2 -mt-1 mb-1 flex h-40 w-56 items-center justify-center rounded-2xl bg-black/10 text-sm opacity-70">Carregando foto…</div>)}
                    {m.audio_path && (
                      <div className="mb-1 flex items-center gap-2">
                        <Icone nome="mic" className="h-4 w-4 shrink-0 opacity-80" />
                        {urls[m.audio_path]
                          ? <audio controls preload="none" src={urls[m.audio_path]} aria-label={`Mensagem de voz de ${mine ? "você" : nomeDe(m.sender_id)}, ${duracaoCurta(m.audio_segundos ?? 0)}`} className="h-10 w-56 max-w-full" />
                          : <span className="text-sm opacity-70">Carregando áudio…</span>}
                        <span className="text-xs opacity-80">{duracaoCurta(m.audio_segundos ?? 0)}</span>
                      </div>
                    )}
                    {m.audio_path && !texto && <p className="text-xs italic opacity-70">Transcrevendo…</p>}
                    {/* A mensagem nunca some: enquanto traduz (ou se a tradução falhar), o original aparece. */}
                    {texto && (body !== null ? <p className="whitespace-pre-wrap break-words">{body}</p>
                      : <p className="whitespace-pre-wrap break-words opacity-80">{m.original_text}</p>)}
                    {needs && body === null && <p className="mt-1 text-xs italic opacity-70">{t?.status === "failed" ? "Tradução indisponível, mostrando o original" : "Traduzindo…"}</p>}
                  </>)}
                  <p className={`mt-1 flex flex-wrap items-center gap-x-2 text-[11px] ${mine && !apagada ? "text-white/75" : "text-tinta-suave"}`}>
                    {new Date(m.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    {m.edited_at && !apagada && <span>editada</span>}
                    {mine && !apagada && <span className={visto ? "font-bold text-white" : undefined}>{m._status === "sending" ? "Enviando…" : m._status === "failed" ? "Falhou" : situacao}</span>}
                    {needs && t?.status === "ok" && !orig && <span className="flex items-center gap-1"><Icone nome="globe" className="h-3 w-3" />Traduzido do {languageName(m.original_language)}</span>}
                    {needs && t?.status === "ok" && <button className="font-bold underline" onClick={() => setShowOrig((s) => { const n = new Set(s); n.has(m.id) ? n.delete(m.id) : n.add(m.id); return n; })}>{orig ? "Ver tradução" : "Ver original"}</button>}
                    {needs && t?.status === "failed" && <button className="font-bold underline" onClick={() => requestTranslation(m.id)}>Tentar de novo</button>}
                    {/* Voz de quem fala outro idioma: ouvir a tradução na voz do próprio aparelho. */}
                    {m.audio_path && needs && t?.status === "ok" && !orig && podeOuvir && falando !== m.id && (
                      <button className="flex items-center gap-1 font-bold underline" onClick={() => ouvir(m.id, visivel.texto, visivel.idioma)}><Icone nome="volume" className="h-3 w-3" />Ouvir em {languageName(myLanguage)}</button>
                    )}
                    {falando === m.id && <button className="flex items-center gap-1 font-bold underline" onClick={() => ouvir(m.id, visivel.texto, visivel.idioma)}><Icone nome="volume" className="h-3 w-3" />Parar</button>}
                    {mine && m._status === "failed" && <button className="font-bold underline" onClick={(e) => send(e, m)}>Reenviar</button>}
                  </p>
                </div>
                {pills.length > 0 && (
                  <div className="-mt-1.5 flex gap-1 px-2">
                    {pills.map((p) => (
                      <button key={p.emoji} type="button" onClick={() => reagir(m, p.emoji)} aria-pressed={p.minha}
                        aria-label={`${p.emoji}: ${p.n} ${p.n === 1 ? "reação" : "reações"}${p.minha ? ", inclusive a sua. Toque para tirar a sua" : ". Toque para reagir igual"}`}
                        className={`flex items-center rounded-full bg-cartao px-2 py-0.5 text-sm shadow-sm ring-1 ${p.minha ? "ring-2 ring-marca" : "ring-marca/15"}`}>
                        {p.emoji}{p.n > 1 && <span className="ml-1 text-xs font-bold text-tinta">{p.n}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!mine && menu}
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      {err && <p role="alert" className="px-4 pb-1 text-sm font-semibold text-perigo">{err}</p>}
      {editando && (
        <div className="flex items-center gap-2 border-t border-marca/10 bg-marca-clara px-4 py-2 text-sm">
          <Icone nome="edit" className="h-4 w-4 text-realce" />
          <span className="min-w-0 flex-1 truncate"><b>Editando mensagem.</b> Corrija o texto e toque em Salvar.</span>
          <button type="button" onClick={cancelarEdicao} className="rounded-full px-3 py-1 font-bold text-realce hover:bg-cartao">Cancelar</button>
        </div>
      )}
      {respondendo && !editando && (
        <div className="flex items-center gap-2 border-t border-marca/10 bg-marca-clara px-4 py-2 text-sm">
          <Icone nome="reply" className="h-4 w-4 text-realce" />
          <span className="min-w-0 flex-1 truncate"><b>Respondendo {respondendo.sender_id === meId ? "a você" : `a ${nomeDe(respondendo.sender_id)}`}:</b> {resumoDaMensagem(respondendo, textoVisivel(respondendo).texto)}</span>
          <button type="button" onClick={() => setRespondendo(null)} aria-label="Cancelar resposta" className="rounded-full px-3 py-1 font-bold text-realce hover:bg-cartao">Cancelar</button>
        </div>
      )}
      {emojis && (
        <div role="dialog" aria-label="Emojis" className="max-h-56 overflow-y-auto border-t border-marca/10 bg-cartao px-3 py-2">
          {EMOJIS.map((g) => (
            <div key={g.nome} className="mb-1">
              <p className="px-1 text-xs font-bold text-tinta-suave">{g.nome}</p>
              <div className="flex flex-wrap">
                {g.lista.map((e) => <button key={e} type="button" onClick={() => porEmoji(e)} aria-label={`Emoji ${e}`} className="rounded-xl p-1.5 text-2xl leading-none hover:bg-fundo">{e}</button>)}
              </div>
            </div>
          ))}
        </div>
      )}
      {gravando && (
        <div role="group" aria-label="Gravando mensagem de voz" className="flex items-center gap-2 border-t border-marca/10 bg-cartao p-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          <span className="pulso h-3 w-3 shrink-0 rounded-full bg-perigo" aria-hidden />
          <span className="min-w-0 flex-1 text-sm font-bold" aria-live="off">
            Gravando {duracaoCurta(gravando.segundos)} <span className="font-normal text-tinta-suave">de {duracaoCurta(SEGUNDOS_MAX_AUDIO)} · fale em {languageName(myLanguage)}</span>
          </span>
          <Button type="button" variant="soft" onClick={() => void pararGravacao(false)}>Cancelar</Button>
          <Button type="button" onClick={() => void pararGravacao(true)} aria-label="Enviar áudio" className="flex items-center gap-1.5 px-4"><Icone nome="send" className="h-[18px] w-[18px]" /><span className="hidden sm:inline">Enviar</span></Button>
        </div>
      )}
      <form onSubmit={(e) => send(e)} className={`${gravando ? "hidden" : "flex"} items-center gap-1.5 border-t border-marca/10 bg-cartao p-3`} style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        <button type="button" onClick={() => setEmojis((v) => !v)} aria-label="Emojis" aria-pressed={emojis} title="Emojis"
          className={`rounded-full p-2 ${emojis ? "bg-marca-clara text-realce" : "text-tinta-suave hover:bg-fundo"}`}><Icone nome="smile" className="h-6 w-6" /></button>
        {!editando && (
          <button type="button" onClick={() => arquivo.current?.click()} disabled={enviandoFoto} aria-label="Enviar foto" title="Enviar foto (o texto escrito vira legenda)"
            className="rounded-full p-2 text-tinta-suave hover:bg-fundo disabled:opacity-40"><Icone nome="image" className="h-6 w-6" /></button>
        )}
        {!editando && podeAudio && (
          <button type="button" onClick={() => void comecarGravacao()} disabled={enviandoAudio} aria-label="Gravar mensagem de voz" title="Mensagem de voz (até 2 minutos), transcrita e traduzida"
            className="rounded-full p-2 text-tinta-suave hover:bg-fundo disabled:opacity-40"><Icone nome="mic" className="h-6 w-6" /></button>
        )}
        <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void enviarFoto(f); }} />
        <input ref={campo} aria-label="Mensagem" value={text} onChange={(e) => aoDigitar(e.target.value)} maxLength={4000}
          placeholder={enviandoFoto ? "Enviando foto…" : enviandoAudio ? "Enviando áudio…" : editando ? "Texto da mensagem" : `Escreva em ${languageName(myLanguage)}`}
          onKeyDown={(e) => { if (e.key === "Escape") { if (editando) cancelarEdicao(); else setRespondendo(null); } }}
          className="min-w-0 flex-1 rounded-full bg-fundo px-4 py-3 outline-none focus:ring-2 focus:ring-marca/40" />
        <Button type="submit" disabled={editando ? !text.trim() && !editando.image_path && !editando.audio_path : !text.trim()} aria-label={editando ? "Salvar edição" : "Enviar"} className="flex items-center gap-1.5 px-4">
          <Icone nome={editando ? "check" : "send"} className="h-[18px] w-[18px]" /><span className="hidden sm:inline">{editando ? "Salvar" : "Enviar"}</span>
        </Button>
      </form>
      {grupo && janela === "adicionar" && (
        <AdicionarAoGrupo conversationId={conversationId} meId={meId} membros={[meId, ...membros.map((p) => p.id)]} total={grupo.total}
          onClose={() => setJanela(null)} onAdicionado={() => router.refresh()} />
      )}
      {grupo && janela === "renomear" && <RenomearGrupo conversationId={conversationId} nomeAtual={nomeGrupo} onClose={() => setJanela(null)} onRenomeado={setNomeGrupo} />}
      {denunciando && other && (
        <div role="dialog" aria-label="Denunciar" className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => setDenunciando(false)}>
          <div className="w-full max-w-sm rounded-3xl bg-cartao p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-extrabold">Denunciar {other.display_name}</h2>
            <p className="mb-3 text-sm text-tinta-suave">Qual é o problema? Escolha o motivo.</p>
            <div className="grid gap-1.5">
              {MOTIVOS.map((m) => <button key={m.valor} onClick={() => report(m.valor)} className="rounded-2xl bg-fundo px-4 py-3 text-left font-semibold hover:bg-marca-clara">{m.nome}</button>)}
            </div>
            <button onClick={() => setDenunciando(false)} className="mt-3 w-full rounded-full py-2 text-sm font-bold text-tinta-suave">Cancelar</button>
          </div>
        </div>
      )}
    </>
  );
}
