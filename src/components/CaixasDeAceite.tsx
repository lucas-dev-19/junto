"use client";
import Link from "next/link";

export type Aceite = { politica: boolean; idade: boolean };

/** Consentimento do cadastro e da tela de aceite: específico, em destaque e sem nada pré-marcado (LGPD, arts. 8º e 33, VIII). */
export function CaixasDeAceite({ valor, onChange }: { valor: Aceite; onChange: (v: Aceite) => void }) {
  return (
    <div className="space-y-3 text-sm">
      <label className="flex items-start gap-3">
        <input type="checkbox" required checked={valor.politica} onChange={(e) => onChange({ ...valor, politica: e.target.checked })} className="mt-1 h-4 w-4 shrink-0 accent-marinho" />
        <span>Li e aceito a <Link href="/privacidade" target="_blank" className="font-semibold text-realce underline">Política de Privacidade</Link>, inclusive a tradução das mensagens e chamadas pelo Google Gemini (que, no plano gratuito, pode usar o conteúdo para melhorar os produtos dele) e a guarda dos dados nos Estados Unidos.</span>
      </label>
      <label className="flex items-start gap-3">
        <input type="checkbox" required checked={valor.idade} onChange={(e) => onChange({ ...valor, idade: e.target.checked })} className="mt-1 h-4 w-4 shrink-0 accent-marinho" />
        <span>Tenho 18 anos ou mais.</span>
      </label>
    </div>
  );
}
