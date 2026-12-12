"use client";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  ativarNotificacoes, desativarNotificacoes, ehIphone, estaInstalado, instalar, notificacoesLigadas, podeInstalar, suportaNotificacoes,
} from "@/lib/push-cliente";
import { Button } from "./ui";
import { Icone } from "./Icone";

type Estado = "carregando" | "ligadas" | "desligadas" | "bloqueadas" | "iphone" | "sem-suporte";

/** Ajustes > Notificações e app: ligar ou desligar os avisos neste aparelho e instalar o Junto na tela inicial. */
export function NotificacoesEApp() {
  const supabase = useMemo(() => createClient(), []);
  const [meId, setMeId] = useState<string | null>(null);
  const [estado, setEstado] = useState<Estado>("carregando");
  const [instalavel, setInstalavel] = useState(false);
  const [instalado, setInstalado] = useState(false);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const { data } = await supabase.auth.getSession();
      const id = data.session?.user.id ?? null;
      if (!vivo) return;
      setMeId(id);
      setInstalado(estaInstalado());
      setInstalavel(podeInstalar());
      if (!suportaNotificacoes()) return setEstado(ehIphone() && !estaInstalado() ? "iphone" : "sem-suporte");
      if (Notification.permission === "denied") return setEstado("bloqueadas");
      const ligadas = id ? await notificacoesLigadas(id) : false;
      if (vivo) setEstado(ligadas ? "ligadas" : "desligadas");
    })();
    const mudou = () => { setInstalavel(podeInstalar()); setInstalado(estaInstalado()); };
    window.addEventListener("junto:instalavel", mudou);
    return () => { vivo = false; window.removeEventListener("junto:instalavel", mudou); };
  }, [supabase]);

  async function ativar() {
    if (!meId) return;
    setBusy(true); setErro(null);
    const r = await ativarNotificacoes(supabase, meId);
    setBusy(false);
    if (r === "ativado") setEstado("ligadas");
    else if (r === "negado") setEstado(Notification.permission === "denied" ? "bloqueadas" : "desligadas");
    else if (r === "recusado-pelo-navegador") setErro("O navegador não deixou ativar. Em janela anônima as notificações não funcionam: abra o Junto numa janela normal.");
    else setErro("Não foi possível ativar agora. Confira a internet e tente de novo.");
  }
  async function desativar() {
    if (!meId) return;
    setBusy(true);
    await desativarNotificacoes(supabase, meId);
    setBusy(false);
    setEstado("desligadas");
  }

  return (
    <section className="rounded-3xl bg-cartao p-5 ring-1 ring-marca/10">
      <h2 className="flex items-center gap-2 font-extrabold"><Icone nome="sino" /> Notificações e app</h2>
      <div className="mt-2 space-y-3 text-sm">
        {estado === "carregando" && <p className="text-tinta-suave">Verificando…</p>}
        {estado === "ligadas" && (
          <>
            <p>Ligadas neste aparelho. Você recebe mensagens e ligações mesmo com o Junto fechado.</p>
            <Button variant="soft" onClick={desativar} disabled={busy}>Desligar notificações</Button>
          </>
        )}
        {estado === "desligadas" && (
          <>
            <p className="text-tinta-suave">Desligadas neste aparelho. Ative para saber quando chegar mensagem ou ligação, mesmo com o Junto fechado.</p>
            <Button onClick={ativar} disabled={busy || !meId}>{busy ? "Aguarde…" : "Ativar notificações"}</Button>
          </>
        )}
        {estado === "bloqueadas" && (
          <p role="alert" className="rounded-2xl bg-acento-claro p-3">O navegador bloqueou as notificações do Junto. Toque no cadeado ao lado do endereço do site, permita <b>Notificações</b> e volte aqui.</p>
        )}
        {estado === "iphone" && (
          <p className="rounded-2xl bg-marca-clara p-3">No iPhone, as notificações só funcionam com o Junto na Tela de Início: no Safari, toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>. Abra o Junto por lá e volte aqui para ativar.</p>
        )}
        {estado === "sem-suporte" && <p className="text-tinta-suave">Este navegador não recebe notificações de sites.</p>}
        {erro && <p role="alert" className="font-semibold text-perigo">{erro}</p>}
        <p className="text-xs text-tinta-suave">O aviso passa pelo serviço de notificações do seu navegador (Google, Apple, Mozilla ou Microsoft) já cifrado: esse serviço entrega, mas não consegue ler.</p>

        <div className="border-t border-marca/10 pt-3">
          <p className="flex items-center gap-2 font-bold"><Icone nome="instalar" /> App na tela inicial</p>
          {instalado ? <p className="mt-1 text-tinta-suave">O Junto já está instalado neste aparelho.</p>
            : instalavel ? (
              <>
                <p className="mt-1 text-tinta-suave">Abra o Junto como um app, direto da tela inicial, sem a barra do navegador.</p>
                <Button className="mt-2" onClick={() => void instalar()}>Instalar o Junto</Button>
              </>
            ) : ehIphone() ? <p className="mt-1 text-tinta-suave">No Safari, toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.</p>
              : <p className="mt-1 text-tinta-suave">Use o menu do navegador: <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</p>}
        </div>
      </div>
    </section>
  );
}
