import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes } from "react";

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "soft" | "danger" }>(
  function Button({ variant = "primary", className = "", ...p }, ref) {
    const v = { primary: "bg-roxo text-white hover:bg-roxo-escuro", soft: "bg-roxo-claro text-roxo-escuro hover:bg-[#ddd2f8]", danger: "bg-coral text-white hover:brightness-95" }[variant];
    return <button ref={ref} className={`rounded-full px-5 py-2.5 text-sm font-bold transition disabled:opacity-50 ${v} ${className}`} {...p} />;
  });

export const Field = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label: string }>(
  function Field({ label, className = "", ...p }, ref) {
    return (
      <label className="block text-sm font-semibold">
        {label}
        <input ref={ref} className={`mt-1 w-full rounded-2xl border border-roxo/20 bg-white px-4 py-3 font-normal outline-none focus:border-roxo ${className}`} {...p} />
      </label>
    );
  });

export function Avatar({ name, color = "#8263DC", size = 40 }: { name: string; color?: string; size?: number }) {
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-extrabold text-white" style={{ background: color, width: size, height: size, fontSize: size * 0.42 }}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
