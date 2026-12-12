"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";
import { languageName } from "@/lib/languages";
import { erroDoGrupo, MAX_AMIGOS_GRUPO, MAX_PESSOAS_GRUPO, MIN_AMIGOS_GRUPO, NOME_MAX_GRUPO, nomeDoGrupoValido } from "@/lib/grupos";
import { Avatar, Button, Field } from "./ui";

type Cliente = ReturnType<typeof createClient>;
const CAMPOS_PERFIL = "id, username, display_name, primary_language, avatar_color, avatar_path";

/** Amigos aceitos, com o perfil (quem bloqueou ou foi bloqueado não aparece: a RLS esconde o perfil). */
export async function carregarAmigos(supabase: Cliente, meId: string): Promise<Profile[]> {
  const { data } = await supabase.from("friendships").select("requester_id, addressee_id").eq("status", "accepted");
  const ids = [...new Set((data ?? []).map((f) => (f.requester_id === meId ? f.addressee_id : f.requester_id) as string))];
  if (!ids.length) return [];
  const { data: ps } = await supabase.from("profiles").select(CAMPOS_PERFIL).in("id", ids);
  return ((ps ?? []) as Profile[]).sort((a, b) => a.display_name.localeCompare(b.display_name, "pt-BR"));
}

/** Janela por cima da tela, que fecha tocando fora ou em Cancelar. */
function Janela({ titulo, onClose, children }: { titulo: string; onClose(): void; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={onClose}>
      <div className="flex max-h-[85dvh] w-full max-w-sm flex-col rounded-3xl bg-cartao p-5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-extrabold">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

/** Lista de amigos para marcar (caixas nunca vêm marcadas). */
function EscolherAmigos({ amigos, marcados, limite, onTrocar }: { amigos: Profile[]; marcados: Set<string>; limite: number; onTrocar(id: string): void }) {
  return (
    <ul className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto">
      {amigos.map((p) => {
        const marcado = marcados.has(p.id);
        const bloqueado = !marcado && marcados.size >= limite;
        return (
          <li key={p.id}>
            <label className={`flex items-center gap-3 rounded-2xl p-2.5 ${bloqueado ? "opacity-50" : "cursor-pointer hover:bg-fundo"} ${marcado ? "bg-marca-clara" : ""}`}>
              <input type="checkbox" checked={marcado} disabled={bloqueado} onChange={() => onTrocar(p.id)} className="h-5 w-5 accent-marca" />
              <Avatar name={p.display_name} color={p.avatar_color} photo={p.avatar_path} size={36} />
              <span className="min-w-0 flex-1"><b className="block truncate">{p.display_name}</b><span className="block text-xs text-tinta-suave">{languageName(p.primary_language)}</span></span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

/** Criar grupo: nome e de 2 a 3 amigos. Abre o grupo ao terminar. */
export function CriarGrupo({ amigos, onClose }: { amigos: Profile[]; onClose(): void }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const trocar = (id: string) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const nomeOk = nomeDoGrupoValido(nome);
  const pronto = !!nomeOk && marcados.size >= MIN_AMIGOS_GRUPO && marcados.size <= MAX_AMIGOS_GRUPO;

  async function criar(e: React.FormEvent) {
    e.preventDefault();
    if (!pronto || criando) return;
    setCriando(true); setErro(null);
    const { data, error } = await supabase.rpc("criar_grupo", { p_nome: nomeOk, p_membros: [...marcados] });
    setCriando(false);
    if (error || !data) return setErro(erroDoGrupo(error?.message));
    onClose();
    router.push(`/c/${data as string}`);
  }

  return (
    <Janela titulo="Criar grupo" onClose={onClose}>
      <form onSubmit={criar} className="mt-2 flex min-h-0 flex-1 flex-col">
        <Field label="Nome do grupo" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={NOME_MAX_GRUPO} placeholder="Ex.: Viagem de julho" autoFocus />
        <p className="mt-3 text-sm font-semibold">Quem participa <span className="font-normal text-tinta-suave">· escolha {MIN_AMIGOS_GRUPO} ou {MAX_AMIGOS_GRUPO} amigos ({marcados.size} de {MAX_AMIGOS_GRUPO})</span></p>
        {amigos.length < MIN_AMIGOS_GRUPO
          ? <p className="mt-2 text-sm text-tinta-suave">Para criar um grupo você precisa de pelo menos {MIN_AMIGOS_GRUPO} amigos no Junto.</p>
          : <EscolherAmigos amigos={amigos} marcados={marcados} limite={MAX_AMIGOS_GRUPO} onTrocar={trocar} />}
        <p className="mt-2 text-xs text-tinta-suave">Cada pessoa escreve e fala no próprio idioma e recebe tudo traduzido.</p>
        {erro && <p role="alert" className="mt-2 text-sm font-semibold text-perigo">{erro}</p>}
        <div className="mt-3 flex gap-2">
          <Button type="button" variant="soft" className="flex-1" onClick={onClose}>Cancelar</Button>
          <Button type="submit" className="flex-1" disabled={!pronto || criando}>{criando ? "Criando…" : "Criar grupo"}</Button>
        </div>
      </form>
    </Janela>
  );
}

/** Adicionar ao grupo: um amigo seu que ainda não está no grupo. Quem entra vê as mensagens a partir de agora. */
export function AdicionarAoGrupo({ conversationId, meId, membros, total, onClose, onAdicionado }: {
  conversationId: string; meId: string; membros: string[]; total: number; onClose(): void; onAdicionado(): void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [amigos, setAmigos] = useState<Profile[] | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const vagas = Math.max(0, MAX_PESSOAS_GRUPO - total);
  useEffect(() => {
    void carregarAmigos(supabase, meId).then((a) => setAmigos(a.filter((p) => !membros.includes(p.id))));
  }, [supabase, meId, membros]);
  const trocar = (id: string) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  async function adicionar() {
    if (!marcados.size || salvando) return;
    setSalvando(true); setErro(null);
    for (const id of marcados) {
      const { error } = await supabase.rpc("adicionar_ao_grupo", { p_conversa: conversationId, p_pessoa: id });
      if (error) { setSalvando(false); return setErro(erroDoGrupo(error.message)); }
    }
    setSalvando(false);
    onAdicionado();
    onClose();
  }

  return (
    <Janela titulo="Adicionar ao grupo" onClose={onClose}>
      <p className="mt-1 text-sm text-tinta-suave">
        {vagas === 0 ? `O grupo já tem ${MAX_PESSOAS_GRUPO} pessoas.` : `Cabe mais ${vagas === 1 ? "1 pessoa" : `${vagas} pessoas`}. Quem entra vê as mensagens a partir de agora, não as anteriores.`}
      </p>
      {amigos === null ? <p className="mt-3 text-sm text-tinta-suave">Carregando amigos…</p>
        : amigos.length === 0 ? <p className="mt-3 text-sm text-tinta-suave">Todos os seus amigos já estão no grupo.</p>
        : vagas > 0 && <EscolherAmigos amigos={amigos} marcados={marcados} limite={vagas} onTrocar={trocar} />}
      {erro && <p role="alert" className="mt-2 text-sm font-semibold text-perigo">{erro}</p>}
      <div className="mt-3 flex gap-2">
        <Button type="button" variant="soft" className="flex-1" onClick={onClose}>Cancelar</Button>
        <Button type="button" className="flex-1" disabled={!marcados.size || salvando} onClick={() => void adicionar()}>{salvando ? "Adicionando…" : "Adicionar"}</Button>
      </div>
    </Janela>
  );
}

/** Trocar o nome do grupo: qualquer pessoa do grupo pode. */
export function RenomearGrupo({ conversationId, nomeAtual, onClose, onRenomeado }: { conversationId: string; nomeAtual: string; onClose(): void; onRenomeado(nome: string): void }) {
  const supabase = useMemo(() => createClient(), []);
  const [nome, setNome] = useState(nomeAtual);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const nomeOk = nomeDoGrupoValido(nome);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!nomeOk || salvando) return;
    if (nomeOk === nomeAtual) return onClose();
    setSalvando(true); setErro(null);
    const { error } = await supabase.rpc("renomear_grupo", { p_conversa: conversationId, p_nome: nomeOk });
    setSalvando(false);
    if (error) return setErro(erroDoGrupo(error.message));
    onRenomeado(nomeOk);
    onClose();
  }

  return (
    <Janela titulo="Renomear grupo" onClose={onClose}>
      <form onSubmit={salvar} className="mt-2">
        <Field label="Nome do grupo" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={NOME_MAX_GRUPO} autoFocus />
        <p className="mt-1 text-xs text-tinta-suave">Todos do grupo veem o nome novo.</p>
        {erro && <p role="alert" className="mt-2 text-sm font-semibold text-perigo">{erro}</p>}
        <div className="mt-3 flex gap-2">
          <Button type="button" variant="soft" className="flex-1" onClick={onClose}>Cancelar</Button>
          <Button type="submit" className="flex-1" disabled={!nomeOk || salvando}>{salvando ? "Salvando…" : "Salvar"}</Button>
        </div>
      </form>
    </Janela>
  );
}
