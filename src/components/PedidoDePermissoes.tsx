"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { VERSAO_PRIVACIDADE } from "@/lib/privacidade";
import { marcarPermissoesDadas, pedirMicrofoneECamera } from "@/lib/permissoes";
import { desativarNotificacoes } from "@/lib/push-cliente";
import { Button } from "./ui";
import { Icone, type NomeIcone } from "./Icone";

/**
 * Pedido de permissões na primeira entrada (por aparelho) e sempre que a política muda.
 * "Permitir": registra o aceite da política (se faltar) e pede microfone e câmera ao navegador.
 * "Não permitir": o Junto fecha (sai da conta). Na próxima entrada, pergunta de novo, até a pessoa permitir.
 * LGPD: consentimento por ação clara da pessoa (botão), com o que está sendo pedido escrito antes do botão.
 */
export function PedidoDePermissoes({ precisaAceite, onPronto }: { precisaAceite: boolean; onPronto(): void }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [bloqueado, setBloqueado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function permitir() {
    setBusy(true); setErro(null);
    if (precisaAceite) {
      const { error } = await supabase.rpc("aceitar_privacidade", { p_versao: VERSAO_PRIVACIDADE });
      if (error) { setBusy(false); return setErro("Não foi possível registrar agora. Confira a internet e tente de novo."); }
    }
    const r = await pedirMicrofoneECamera();
    setBusy(false);
    if (r === "bloqueado") return setBloqueado(true);
    marcarPermissoesDadas();
    onPronto();
  }
  async function naoPermitir() {
    setBusy(true);
    await desativarNotificacoes(supabase);
    await supabase.auth.signOut();
    router.replace("/login?fechado=1"); router.refresh();
  }

  const itens: { icone: NomeIcone; titulo: string; texto: string }[] = [
    { icone: "mic", titulo: "Microfone", texto: "Para você falar nas chamadas." },
    { icone: "cam", titulo: "Câmera", texto: "Para chamadas de vídeo. Ela só liga quando você tocar em Câmera." },
    { icone: "globe", titulo: "Tradução pelo Google", texto: "Mensagens e voz passam pelo Google Gemini para serem traduzidas. No plano gratuito, o Google pode usar esse conteúdo para melhorar os produtos dele. Os dados ficam nos Estados Unidos." },
  ];
  return (
    <div className="space-y-5">
      <ul className="space-y-3">
        {itens.map((i) => (
          <li key={i.titulo} className="flex gap-3 rounded-2xl bg-cartao p-3 ring-1 ring-marca/10">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-marca-clara text-realce"><Icone nome={i.icone} /></span>
            <span className="text-sm"><b className="block text-base">{i.titulo}</b>{i.texto}</span>
          </li>
        ))}
      </ul>
      {bloqueado ? (
        <div role="alert" className="space-y-1 rounded-2xl bg-acento-claro p-4 text-sm">
          <p className="font-bold">O navegador bloqueou o microfone.</p>
          <p>Toque no cadeado ao lado do endereço do site, permita <b>Microfone</b> e <b>Câmera</b> e depois toque em <b>Tentar de novo</b>.</p>
        </div>
      ) : precisaAceite && (
        <p className="text-sm text-tinta-suave">Ao tocar em <b>Permitir</b>, você confirma que tem 18 anos ou mais e aceita a <Link href="/privacidade" target="_blank" className="font-semibold text-realce underline">Política de Privacidade</Link>.</p>
      )}
      {erro && <p role="alert" className="text-sm font-semibold text-perigo">{erro}</p>}
      <div className="grid gap-2">
        <Button onClick={permitir} disabled={busy} className="w-full py-3.5 text-base">{busy ? "Aguarde…" : bloqueado ? "Tentar de novo" : "Permitir"}</Button>
        <Button variant="soft" onClick={naoPermitir} disabled={busy} className="w-full py-3.5 text-base">Não permitir</Button>
      </div>
      <p className="text-xs text-tinta-suave">Sem permitir, o Junto não funciona e fecha. Quando você entrar de novo, vamos perguntar outra vez.</p>
    </div>
  );
}
