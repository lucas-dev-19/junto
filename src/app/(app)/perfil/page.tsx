"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { LANGUAGES } from "@/lib/languages";
import { BUCKET_FOTOS, CORES_AVATAR, caminhoFotoValido, corDoAvatar, nomeDaCor, novoCaminhoFoto, prepararFoto, problemaDaFoto } from "@/lib/avatar";
import type { Profile } from "@/lib/types";
import { Avatar, Button, Field } from "@/components/ui";

type Aviso = { texto: string; erro: boolean } | null;

export default function ProfilePage() {
  const supabase = useMemo(() => createClient(), []);
  const [p, setP] = useState<Profile | null>(null);
  const [msg, setMsg] = useState<Aviso>(null);
  const [enviando, setEnviando] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);
  useEffect(() => { (async () => {
    // Sessão local: o middleware já validou o login; evita outra ida ao Supabase ao abrir a aba.
    const { data: { session } } = await supabase.auth.getSession(); const user = session?.user;
    if (user) { const { data } = await supabase.from("profiles").select("id, username, display_name, primary_language, avatar_color, avatar_path").eq("id", user.id).single(); setP(data); }
  })(); }, [supabase]);
  if (!p) return <div className="m-auto text-tinta-suave">Carregando…</div>;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    const name = p.display_name.trim();
    if (!name || name.length > 60) return setMsg({ texto: "Informe um nome de até 60 caracteres.", erro: true });
    const { error } = await supabase.from("profiles").update({ display_name: name, primary_language: p.primary_language, avatar_color: p.avatar_color, updated_at: new Date().toISOString() }).eq("id", p.id);
    setMsg(error ? { texto: "Não foi possível salvar.", erro: true } : { texto: "Perfil salvo. Mensagens novas já chegam no idioma escolhido.", erro: false });
  }

  /** Grava a foto nova (ou nenhuma) no perfil e apaga o arquivo antigo do Storage. */
  async function trocarFoto(novo: string | null) {
    if (!p) return false;
    const antigo = p.avatar_path;
    const { error } = await supabase.from("profiles").update({ avatar_path: novo, updated_at: new Date().toISOString() }).eq("id", p.id);
    if (error) return false;
    setP({ ...p, avatar_path: novo });
    if (caminhoFotoValido(antigo) && antigo !== novo) await supabase.storage.from(BUCKET_FOTOS).remove([antigo]);
    return true;
  }

  async function escolherFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite escolher a mesma foto de novo
    if (!file || !p) return;
    const problema = problemaDaFoto(file);
    if (problema) return setMsg({ texto: problema, erro: true });
    setEnviando(true); setMsg(null);
    try {
      let foto: Blob;
      try { foto = await prepararFoto(file); } catch { return setMsg({ texto: "Não foi possível abrir essa imagem. Tente uma foto JPG ou PNG.", erro: true }); }
      const caminho = novoCaminhoFoto(p.id);
      const { error } = await supabase.storage.from(BUCKET_FOTOS).upload(caminho, foto, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
      if (error) return setMsg({ texto: "Não foi possível enviar a foto. Tente de novo.", erro: true });
      if (!(await trocarFoto(caminho))) {
        await supabase.storage.from(BUCKET_FOTOS).remove([caminho]);
        return setMsg({ texto: "Não foi possível salvar a foto. Tente de novo.", erro: true });
      }
      setMsg({ texto: "Foto atualizada.", erro: false });
    } finally { setEnviando(false); }
  }

  async function removerFoto() {
    setEnviando(true); setMsg(null);
    const ok = await trocarFoto(null);
    setEnviando(false);
    setMsg(ok ? { texto: "Foto removida.", erro: false } : { texto: "Não foi possível remover a foto.", erro: true });
  }

  const cor = corDoAvatar(p.avatar_color);
  return (
    <div className="flex-1 overflow-y-auto p-5"><form onSubmit={save} className="mx-auto max-w-md space-y-5">
      <h1 className="text-2xl font-extrabold">Seu perfil</h1>
      <section className="flex items-center gap-4 rounded-3xl bg-cartao p-4 ring-1 ring-marca/10">
        <button type="button" onClick={() => arquivo.current?.click()} disabled={enviando} aria-label="Escolher foto de perfil"
          className={`relative shrink-0 rounded-full ${enviando ? "pulso" : ""}`}>
          <Avatar name={p.display_name || "?"} color={p.avatar_color} photo={p.avatar_path} size={80} />
        </button>
        <div className="min-w-0 space-y-2">
          <p className="truncate text-tinta-suave">@{p.username}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="soft" disabled={enviando} onClick={() => arquivo.current?.click()}>{enviando ? "Enviando…" : p.avatar_path ? "Trocar foto" : "Escolher foto"}</Button>
            {p.avatar_path && <Button type="button" variant="soft" disabled={enviando} onClick={removerFoto}>Remover</Button>}
          </div>
        </div>
        <input ref={arquivo} type="file" accept="image/*" className="hidden" onChange={escolherFoto} />
      </section>
      {msg && <p role="status" className={`rounded-2xl px-4 py-2 text-sm font-semibold ${msg.erro ? "text-perigo" : "bg-acento-claro"}`}>{msg.texto}</p>}
      <Field label="Nome" value={p.display_name} maxLength={60} onChange={(e) => setP({ ...p, display_name: e.target.value })} />
      <label className="block text-sm font-semibold">Idioma principal
        <select className="mt-1 w-full rounded-2xl border border-marca/20 bg-cartao px-4 py-3 font-normal" value={p.primary_language} onChange={(e) => setP({ ...p, primary_language: e.target.value })}>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}</option>)}</select></label>
      <fieldset><legend className="text-sm font-semibold">Cor {p.avatar_path ? "(aparece quando a foto não carrega)" : "do avatar"}</legend><div className="mt-2 flex gap-2">
        {CORES_AVATAR.map((c) => <button type="button" key={c} aria-label={`Cor ${nomeDaCor(c)}`} title={nomeDaCor(c)} aria-pressed={cor === c} onClick={() => setP({ ...p, avatar_color: c })} className="h-9 w-9 rounded-full" style={{ background: c, outline: cor === c ? "3px solid var(--color-tinta)" : "none", outlineOffset: 2 }} />)}</div></fieldset>
      <Button type="submit">Salvar</Button>
    </form></div>
  );
}
