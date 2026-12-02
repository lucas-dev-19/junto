"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { TIPOS_PEDIDO, type TipoPedido } from "@/lib/privacidade";
import { Button } from "./ui";
import { ExcluirConta } from "./ExcluirConta";

/** Ajustes → Seus dados: os direitos da LGPD (art. 18) que a pessoa exerce sozinha, e o canal para o resto. */
export function SeusDados() {
  const supabase = useMemo(() => createClient(), []);
  const [baixando, setBaixando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);
  const [form, setForm] = useState<{ aberto: boolean; tipo: TipoPedido; mensagem: string }>({ aberto: false, tipo: "duvida", mensagem: "" });
  const [enviando, setEnviando] = useState(false);

  async function baixar() {
    setBaixando(true); setAviso(null);
    try {
      const r = await fetch("/api/conta/dados", { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const url = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: `junto-meus-dados-${new Date().toISOString().slice(0, 10)}.json` });
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    } catch (e) {
      setAviso({ texto: String(e).includes("429") ? "Você já baixou várias vezes. Tente de novo em uma hora." : "Não foi possível gerar o arquivo. Tente de novo.", erro: true });
    } finally { setBaixando(false); }
  }

  async function enviarPedido(e: React.FormEvent) {
    e.preventDefault();
    const mensagem = form.mensagem.trim();
    if (!mensagem) return setAviso({ texto: "Escreva o seu pedido.", erro: true });
    setEnviando(true); setAviso(null);
    const { error } = await supabase.from("privacidade_pedidos").insert({ tipo: form.tipo, mensagem: mensagem.slice(0, 2000) });
    setEnviando(false);
    if (error) return setAviso({ texto: "Não foi possível enviar. Você pode mandar até 5 pedidos por dia.", erro: true });
    setForm({ aberto: false, tipo: "duvida", mensagem: "" });
    setAviso({ texto: "Pedido recebido. A resposta chega em até 15 dias.", erro: false });
  }

  return (
    <section className="space-y-4 rounded-3xl bg-cartao p-5 ring-1 ring-marinho/10">
      <div>
        <h2 className="font-extrabold">Seus dados</h2>
        <p className="mt-2 text-sm text-tinta-suave">As traduções passam pelo Google Gemini: no plano gratuito, o Google pode usar o conteúdo para melhorar os produtos dele. O Junto não grava as chamadas. Os dados ficam nos Estados Unidos. As mensagens não têm criptografia de ponta a ponta. <Link href="/privacidade" className="font-semibold text-realce underline">Política de Privacidade</Link></p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="soft" disabled={baixando} onClick={baixar}>{baixando ? "Gerando…" : "Baixar meus dados"}</Button>
        <Button type="button" variant="soft" onClick={() => setForm({ ...form, aberto: !form.aberto })}>Falar sobre meus dados</Button>
      </div>
      {form.aberto && (
        <form onSubmit={enviarPedido} className="space-y-3">
          <label className="block text-sm font-semibold">Assunto
            <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoPedido })} className="mt-1 w-full rounded-2xl border border-marinho/20 bg-cartao px-4 py-3 font-normal">
              {TIPOS_PEDIDO.map((t) => <option key={t.valor} value={t.valor}>{t.nome}</option>)}
            </select></label>
          <label className="block text-sm font-semibold">Seu pedido
            <textarea value={form.mensagem} maxLength={2000} rows={4} onChange={(e) => setForm({ ...form, mensagem: e.target.value })} className="mt-1 w-full rounded-2xl border border-marinho/20 bg-cartao px-4 py-3 font-normal outline-none focus:border-marinho" />
          </label>
          <Button type="submit" disabled={enviando}>{enviando ? "Enviando…" : "Enviar pedido"}</Button>
        </form>
      )}
      {aviso && <p role="status" className={`rounded-2xl px-4 py-2 text-sm font-semibold ${aviso.erro ? "text-perigo" : "bg-salvia-clara"}`}>{aviso.texto}</p>}
      <div className="border-t border-marinho/10 pt-4"><ExcluirConta /></div>
    </section>
  );
}
