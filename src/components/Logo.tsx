export function LogoMark({ size = 36 }: { size?: number }) {
  // Dois balões de conversa que se encontram; a interseção vira amarelo.
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Junto">
      <defs>
        <clipPath id="jb-a"><path d="M4 8a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H16l-7 6v-6a6 6 0 0 1-5-6z" /></clipPath>
      </defs>
      <path d="M4 8a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H16l-7 6v-6a6 6 0 0 1-5-6z" fill="#8263DC" />
      <path d="M44 28a6 6 0 0 0-6-6H22a6 6 0 0 0-6 6v12a6 6 0 0 0 6 6h10l7 6v-6a6 6 0 0 0 5-6z" fill="#FF866C" transform="translate(0 -4)" />
      <g clipPath="url(#jb-a)"><path d="M44 28a6 6 0 0 0-6-6H22a6 6 0 0 0-6 6v12a6 6 0 0 0 6 6h10l7 6v-6a6 6 0 0 0 5-6z" fill="#F5BC64" transform="translate(0 -4)" /></g>
    </svg>
  );
}
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark size={size} />
      <span className="text-2xl font-extrabold tracking-tight text-roxo">junto</span>
    </span>
  );
}
