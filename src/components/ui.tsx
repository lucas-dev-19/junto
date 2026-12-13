"use client";
import { forwardRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes } from "react";
import { corDoAvatar, urlDaFoto } from "@/lib/avatar";
import { Icone } from "./Icone";

export { COR_AVATAR_PADRAO, corDoAvatar } from "@/lib/avatar";

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "soft" | "danger" | "claro" }>(
  function Button({ variant = "primary", className = "", ...p }, ref) {
    const v = { primary: "bg-marca text-white shadow-sm hover:bg-marca-escura", soft: "bg-marca-clara text-realce hover:brightness-95", danger: "bg-perigo text-white hover:brightness-95", claro: "bg-acento text-noite hover:brightness-95" }[variant];
    return <button ref={ref} className={`rounded-full px-5 py-2.5 text-sm font-bold transition disabled:opacity-50 ${v} ${className}`} {...p} />;
  });

export const Field = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string }>(
  function Field({ label, className = "", ...p }, ref) {
    return (
      <label className="block text-sm font-semibold">
        {label}
        <input ref={ref} className={`mt-1 w-full rounded-2xl border border-marca/20 bg-cartao px-4 py-3 font-normal outline-none focus:border-marca ${className}`} {...p} />
      </label>
    );
  });

/** Avatar de grupo: o ícone de pessoas sobre a cor clara da marca. */
export function AvatarDoGrupo({ size = 40 }: { size?: number }) {
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full bg-marca-clara text-realce" style={{ width: size, height: size }}>
      <Icone nome="people" className="h-[55%] w-[55%]" />
    </span>
  );
}

/** Foto de perfil quando existe; senão a inicial sobre a cor escolhida. Se a foto não carregar, volta para a inicial. */
export function Avatar({ name, color, photo, size = 40 }: { name: string; color?: string | null; photo?: string | null; size?: number }) {
  const url = urlDaFoto(photo);
  const [falhou, setFalhou] = useState<string | null>(null);
  return (
    <span aria-hidden className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-extrabold text-white" style={{ background: corDoAvatar(color), width: size, height: size, fontSize: size * 0.42 }}>
      {name.trim().charAt(0).toUpperCase()}
      {url && falhou !== url && (
        <img src={url} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setFalhou(url)} className="absolute inset-0 h-full w-full object-cover" />
      )}
    </span>
  );
}
