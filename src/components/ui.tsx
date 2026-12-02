import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes } from "react";

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "soft" | "danger" | "claro" }>(
  function Button({ variant = "primary", className = "", ...p }, ref) {
    const v = { primary: "bg-marinho text-white hover:bg-marinho-escuro", soft: "bg-marinho-claro text-marinho-escuro hover:bg-[#D5DFEC]", danger: "bg-perigo text-white hover:brightness-95", claro: "bg-salvia text-tinta hover:brightness-95" }[variant];
    return <button ref={ref} className={`rounded-full px-5 py-2.5 text-sm font-bold transition disabled:opacity-50 ${v} ${className}`} {...p} />;
  });

export const Field = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string }>(
  function Field({ label, className = "", ...p }, ref) {
    return (
      <label className="block text-sm font-semibold">
        {label}
        <input ref={ref} className={`mt-1 w-full rounded-2xl border border-marinho/20 bg-white px-4 py-3 font-normal outline-none focus:border-marinho ${className}`} {...p} />
      </label>
    );
  });

/** Cor de avatar de quem ainda não escolheu uma: marinho. */
export const COR_AVATAR_PADRAO = "#1F3A5F";

/** Cores de avatar da paleta antiga (roxo, coral, amarelo…) ainda gravadas no banco viram a cor equivalente da paleta nova. */
const COR_ANTIGA: Record<string, string> = {
  "#8263DC": "#1F3A5F", "#FF866C": "#4A6B4F", "#F5BC64": "#56677F", "#4FB39A": "#3D6B62", "#4A90D9": "#2F5D8A",
};
export function corDoAvatar(color: string | null | undefined): string {
  if (!color) return COR_AVATAR_PADRAO;
  return COR_ANTIGA[color.toUpperCase()] ?? color;
}

export function Avatar({ name, color, size = 40 }: { name: string; color?: string | null; size?: number }) {
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white" style={{ background: corDoAvatar(color), width: size, height: size, fontSize: size * 0.42 }}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
