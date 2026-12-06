"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { messageSchema } from "@/lib/validation";
import { languageName } from "@/lib/languages";
import { translationErrorMessage } from "@/lib/translation/errors";
import type { Message, Profile, Translation } from "@/lib/types";
import { Avatar, Button } from "./ui";
import { Icone } from "./Icone";

/** Motivos de denúncia (os valores são os aceitos pelo banco). */
const MOTIVOS = [
  { valor: "spam", nome: "Spam ou propaganda" },
  { valor: "harassment", nome: "Assédio ou ofensa" },
  { valor: "inappropriate", nome: "Conteúdo impróprio" },
  { valor: "impersonation", nome: "Fingindo ser outra pessoa" },
  { valor: "other", nome: "Outro motivo" },
] as const;

type Local = Message & { _status?: "sending" | "failed" };

export function ChatView({ conversationId, meId, myLanguage, other }: { conversationId: string; meId: string; myLanguage: string; other: Profile }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [msgs, setMsgs] = useState<Local[]>([]);
  const [tr, setTr] = useState<Record<string, Translation>>({});
  const [showOrig, setShowOrig] = useState<Set<string>>(new Set());
  const [text, setText] = useState(""); const [err, setErr] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [denunciando, setDenunciando] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const trRef = useRef(tr); trRef.current = tr;
  const pulled = useRef(new Set<string>());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const markRead = useCallback(() => {
    supabase.from("conversation_members").update({ last_read_at: new Date().toISOString() }).eq("conversation_id", conversationId).eq("user_id", meId).then(() => {});
  }, [supabase, conversationId, meId]);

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
    const pending = () => msgs.filter((m) => m.sender_id !== meId && m.original_language !== myLanguage && !m.id.startsWith("tmp-") && !trRef.current[m.id]).map((m) => m.id);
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
      if (m.sender_id === meId || m.original_language === myLanguage || m.id.startsWith("tmp-") || pulled.current.has(m.id) || trRef.current[m.id]) continue;
      pulled.current.add(m.id);
      setTimeout(() => { if (alive.current && !trRef.current[m.id]) void requestTranslation(m.id); }, 2500);
    }
  }, [msgs, meId, myLanguage, requestTranslation]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.from("messages").select("*").eq("conversation_id", conversationId).order("created_at", { ascending: true }).limit(200);
      if (cancelled) return;
      setMsgs((data ?? []) as Message[]);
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
    const ch = supabase.channel(`chat:${conversationId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, (p) => {
        const m = p.new as Message;
        setMsgs((cur) => (cur.some((x) => x.id === m.id) ? cur : [...cur, m]));
        if (m.sender_id !== meId) markRead();
      })
      .subscribe((s) => {
        setLive(s === "SUBSCRIBED");
        // Voltou a conectar depois de uma queda: busca o que chegou enquanto estava fora.
        if (s === "SUBSCRIBED" && wasDown) { void catchUp(); }
        wasDown = s !== "SUBSCRIBED";
      });
    return () => { cancelled = true; supabase.removeChannel(ch); };
  }, [supabase, conversationId, meId, myLanguage, markRead]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  async function send(e: React.FormEvent, retry?: Local) {
    e.preventDefault(); setErr(null);
    const parsed = messageSchema.safeParse({ conversation_id: conversationId, text: retry?.original_text ?? text });
    if (!parsed.success) return setErr(parsed.error.issues[0].message);
    const tempId = retry?.id ?? `tmp-${crypto.randomUUID()}`;
    const temp: Local = { id: tempId, conversation_id: conversationId, sender_id: meId, original_text: parsed.data.text, original_language: myLanguage, created_at: new Date().toISOString(), _status: "sending" };
    setMsgs((c) => (retry ? c.map((m) => (m.id === tempId ? temp : m)) : [...c, temp]));
    if (!retry) setText("");
    const { data, error } = await supabase.from("messages").insert({ conversation_id: conversationId, sender_id: meId, original_text: parsed.data.text, original_language: myLanguage }).select().single();
    if (error || !data) {
      setMsgs((c) => c.map((m) => (m.id === tempId ? { ...m, _status: "failed" } : m)));
      if (error?.message?.includes("rate_limited")) setErr("Você está enviando mensagens rápido demais. Aguarde alguns segundos.");
      return;
    }
    // o evento realtime pode chegar antes do retorno: evitamos duplicar
    setMsgs((c) => { const without = c.filter((m) => m.id !== tempId); return without.some((m) => m.id === data.id) ? without : [...without, data as Message]; });
    void requestTranslation(data.id);
  }

  async function startCall(video = false) {
    const { data, error } = await supabase.from("calls").insert({ conversation_id: conversationId, caller_id: meId, callee_id: other.id }).select("id").single();
    if (error || !data) return setErr("Não foi possível iniciar a chamada.");
    router.push(`/chamada/${data.id}${video ? "?video=1" : ""}`);
  }
  async function block() {
    if (!confirm(`Bloquear ${other.display_name}? Vocês não poderão trocar mensagens nem chamadas.`)) return;
    const { error } = await supabase.from("blocks").insert({ blocker_id: meId, blocked_id: other.id });
    setErr(error ? "Não foi possível bloquear." : `${other.display_name} foi bloqueado.`);
  }
  async function report(reason: string) {
    setDenunciando(false);
    const { error } = await supabase.from("reports").insert({ reporter_id: meId, reported_id: other.id, reason });
    setErr(error ? "Não foi possível enviar a denúncia. Tente de novo." : "Denúncia enviada. Obrigado.");
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b border-marca/10 bg-cartao p-3">
        <Link href="/" className="-ml-1 rounded-full p-2 md:hidden" aria-label="Voltar para as conversas"><Icone nome="back" className="h-6 w-6" /></Link>
        <Avatar name={other.display_name} color={other.avatar_color} photo={other.avatar_path} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-extrabold">{other.display_name}</p>
          <p className="truncate text-xs text-tinta-suave">Fala {languageName(other.primary_language)} · {live ? "conectado" : "reconectando…"}</p>
        </div>
        <Button variant="soft" onClick={() => startCall(false)} aria-label="Ligar (voz)" title="Chamada de voz com tradução" className="flex items-center gap-1.5 px-3.5 sm:px-5"><Icone nome="phone" className="h-[18px] w-[18px]" /><span className="hidden sm:inline">Ligar</span></Button>
        <Button variant="primary" onClick={() => startCall(true)} aria-label="Chamada de vídeo" title="Chamada de vídeo com tradução" className="flex items-center gap-1.5 px-3.5 sm:px-5"><Icone nome="cam" className="h-[18px] w-[18px]" /><span className="hidden sm:inline">Vídeo</span></Button>
        <details className="relative">
          <summary className="flex cursor-pointer list-none items-center rounded-full p-2 text-tinta-suave hover:bg-fundo" aria-label="Mais opções" title="Mais opções"><Icone nome="more" className="h-6 w-6" /></summary>
          <div className="absolute right-0 z-10 mt-1 w-48 rounded-2xl bg-cartao p-1 text-sm font-semibold shadow-lg ring-1 ring-marca/10">
            <button onClick={() => setDenunciando(true)} className="block w-full rounded-xl px-3 py-2 text-left hover:bg-fundo">Denunciar</button>
            <button onClick={block} className="block w-full rounded-xl px-3 py-2 text-left text-perigo hover:bg-fundo">Bloquear</button>
          </div>
        </details>
      </header>

      <div className="flex-1 space-y-2 overflow-y-auto p-4" role="log" aria-live="polite">
        {msgs.length === 0 && <p className="m-auto mt-16 text-center text-tinta-suave">Escreva no seu idioma. {other.display_name} recebe em {languageName(other.primary_language)}.</p>}
        {msgs.map((m) => {
          const mine = m.sender_id === meId;
          const t = tr[m.id];
          const needs = !mine && m.original_language !== myLanguage;
          const orig = showOrig.has(m.id);
          const body = !needs || orig ? m.original_text : t?.status === "ok" && t.translated_text ? t.translated_text : null;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-3xl px-4 py-2.5 ${mine ? "rounded-br-md bg-marca text-white" : "rounded-bl-md bg-cartao shadow-sm ring-1 ring-marca/10"}`}>
                {/* A mensagem nunca some: enquanto traduz (ou se a tradução falhar), o original aparece. */}
                {body !== null ? <p className="whitespace-pre-wrap break-words">{body}</p>
                  : <p className="whitespace-pre-wrap break-words opacity-80">{m.original_text}</p>}
                {needs && body === null && <p className="mt-1 text-xs italic opacity-70">{t?.status === "failed" ? "Tradução indisponível, mostrando o original" : "Traduzindo…"}</p>}
                <p className={`mt-1 flex items-center gap-2 text-[11px] ${mine ? "text-white/75" : "text-tinta-suave"}`}>
                  {new Date(m.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                  {mine && <span>{m._status === "sending" ? "Enviando…" : m._status === "failed" ? "Falhou" : "Enviado"}</span>}
                  {needs && t?.status === "ok" && !orig && <span className="flex items-center gap-1"><Icone nome="globe" className="h-3 w-3" />Traduzido do {languageName(m.original_language)}</span>}
                  {needs && t?.status === "ok" && <button className="font-bold underline" onClick={() => setShowOrig((s) => { const n = new Set(s); n.has(m.id) ? n.delete(m.id) : n.add(m.id); return n; })}>{orig ? "Ver tradução" : "Ver original"}</button>}
                  {needs && t?.status === "failed" && <button className="font-bold underline" onClick={() => requestTranslation(m.id)}>Tentar de novo</button>}
                  {mine && m._status === "failed" && <button className="font-bold underline" onClick={(e) => send(e, m)}>Reenviar</button>}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>

      {err && <p role="alert" className="px-4 pb-1 text-sm font-semibold text-perigo">{err}</p>}
      <form onSubmit={(e) => send(e)} className="flex gap-2 border-t border-marca/10 bg-cartao p-3">
        <input aria-label="Mensagem" value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder={`Escreva em ${languageName(myLanguage)}`} className="min-w-0 flex-1 rounded-full bg-fundo px-5 py-3 outline-none focus:ring-2 focus:ring-marca/40" />
        <Button type="submit" disabled={!text.trim()} aria-label="Enviar" className="flex items-center gap-1.5"><Icone nome="send" className="h-[18px] w-[18px]" /><span className="hidden sm:inline">Enviar</span></Button>
      </form>
      {denunciando && (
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
