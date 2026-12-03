"use client";
import { useState } from "react";
import { Button } from "./ui";
import { CONFIRMACAO_EXCLUSAO, confirmacaoValida } from "@/lib/privacidade";

/** Exclusão da conta pela própria pessoa (LGPD, art. 18, VI). Pede para digitar a palavra de confirmação. */
export function ExcluirConta() {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function excluir() {
    if (!confirmacaoValida(texto)) return setErro(`Digite ${CONFIRMACAO_EXCLUSAO} para confirmar.`);
    setBusy(true); setErro(null);
    const r = await fetch("/api/conta/excluir", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmacao: texto }) }).catch(() => null);
    if (r?.ok) { location.replace("/login?conta=excluida"); return; }
    setBusy(false);
    setErro(r?.status === 429 ? "Muitas tentativas. Espere um pouco e tente de novo." : "Não foi possível excluir agora. Tente de novo ou use o canal de privacidade.");
  }

  if (!aberto) return <Button type="button" variant="danger" onClick={() => setAberto(true)}>Excluir minha conta</Button>;
  return (
    <div className="space-y-3 rounded-2xl p-4 ring-2 ring-perigo/60">
      <p className="text-sm font-semibold">Isso apaga para sempre seu perfil, sua foto, as mensagens que você enviou, amizades e o histórico de chamadas. Não dá para desfazer.</p>
      <label className="block text-sm font-semibold">Digite {CONFIRMACAO_EXCLUSAO} para confirmar
        <input value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" className="mt-1 w-full rounded-2xl border border-marinho/20 bg-cartao px-4 py-3 font-normal outline-none focus:border-perigo" />
      </label>
      {erro && <p role="alert" className="text-sm font-semibold text-perigo">{erro}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="danger" disabled={busy} onClick={excluir}>{busy ? "Excluindo…" : "Excluir para sempre"}</Button>
        <Button type="button" variant="soft" disabled={busy} onClick={() => { setAberto(false); setTexto(""); setErro(null); }}>Cancelar</Button>
      </div>
    </div>
  );
}
