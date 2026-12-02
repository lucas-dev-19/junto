"use client";
import { useActionState } from "react";
import { delegarPedido, salvarConfig, salvarDono, type ResultadoAcao } from "@/app/reino/acoes";
import type { Aparencia } from "./cena/tipos";

function Aviso({ r }: { r: ResultadoAcao | null }) {
  if (!r) return null;
  return <p role="status" className={`text-sm ${r.ok ? "text-[var(--r-verde)]" : "text-[var(--r-erro)]"}`}>{r.mensagem}</p>;
}

export function FormPedido({ funcionarios, para }: { funcionarios: { slug: string; nome: string; cargo: string; motorLigado: boolean }[]; para?: string }) {
  const [r, acao, enviando] = useActionState(delegarPedido, null);
  return (
    <form action={acao} className="grid gap-3" key={r?.ok ? r.mensagem : "form"}>
      <label className="grid gap-1 text-sm">
        <span className="text-[var(--r-texto-suave)]">Para quem</span>
        <select name="funcionario" defaultValue={para ?? funcionarios[0]?.slug} className="reino-campo">
          {funcionarios.map((f) => (
            <option key={f.slug} value={f.slug}>{f.nome} · {f.cargo}{f.motorLigado ? "" : " (motor ainda não ligado)"}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-[var(--r-texto-suave)]">Título</span>
        <input name="titulo" required minLength={3} maxLength={140} className="reino-campo" placeholder="Ex.: Planejar a tela de histórico de chamadas" />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-[var(--r-texto-suave)]">O que você quer</span>
        <textarea name="descricao" required minLength={3} maxLength={8000} rows={5} className="reino-campo" placeholder="Descreva o pedido com o contexto que o funcionário precisa." />
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={enviando} className="reino-botao">{enviando ? "Entregando…" : "Delegar pedido"}</button>
        <Aviso r={r} />
      </div>
    </form>
  );
}

export function FormConfig({ max, modo }: { max: number; modo: string }) {
  const [r, acao, enviando] = useActionState(salvarConfig, null);
  return (
    <form action={acao} className="grid max-w-md gap-4">
      <label className="grid gap-1 text-sm">
        <span className="text-[var(--r-texto-suave)]">Agentes trabalhando ao mesmo tempo (1 a 6)</span>
        <input type="number" name="max_agentes_simultaneos" min={1} max={6} defaultValue={max} className="reino-campo" />
      </label>
      <label className="grid gap-1 text-sm">
        <span className="text-[var(--r-texto-suave)]">Modo de operação</span>
        <select name="modo" defaultValue={modo} className="reino-campo">
          <option value="economico">Econômico: prioriza opções gratuitas</option>
          <option value="equilibrado">Equilibrado: qualidade e preço</option>
          <option value="especializado">Especializado: modelos melhores para tarefas difíceis</option>
          <option value="offline">Offline: só modelos locais</option>
        </select>
      </label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={enviando} className="reino-botao">{enviando ? "Salvando…" : "Salvar"}</button>
        <Aviso r={r} />
      </div>
    </form>
  );
}

export function FormDono({ nome, aparencia }: { nome: string; aparencia: Aparencia }) {
  const [r, acao, enviando] = useActionState(salvarDono, null);
  const cor = (campo: "pele" | "roupa" | "detalhe", rotulo: string) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span className="text-[var(--r-texto-suave)]">{rotulo}</span>
      <input type="color" name={campo} defaultValue={aparencia[campo]} className="h-8 w-14 cursor-pointer rounded border border-[var(--r-borda)] bg-transparent" />
    </label>
  );
  return (
    <form action={acao} className="grid max-w-sm gap-3">
      <label className="grid gap-1 text-sm">
        <span className="text-[var(--r-texto-suave)]">Nome no Reino</span>
        <input name="dono_nome" defaultValue={nome} maxLength={40} required className="reino-campo" />
      </label>
      {cor("pele", "Pele")}
      {cor("roupa", "Manto")}
      {cor("detalhe", "Detalhes")}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="capuz" defaultChecked={aparencia.capuz} /> Capuz</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="chifres" defaultChecked={aparencia.chifres} /> Chifres</label>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={enviando} className="reino-botao">{enviando ? "Salvando…" : "Salvar avatar"}</button>
        <Aviso r={r} />
      </div>
    </form>
  );
}
