"use client";
import { useEffect, useRef } from "react";
import { languageName } from "@/lib/languages";
import { languageLine } from "@/lib/call-room";
import type { TranslationState } from "@/lib/call-state";
import { Avatar } from "./ui";

/** Estado de uma pessoa da chamada, como a tela precisa. */
export type PeerView = {
  id: string; name: string; color: string; language: string;
  conn: "waiting" | "connecting" | "connected" | "lost";
  video: MediaStream | null; camera: boolean;
  translation: TranslationState; speaking: boolean; notice: string | null;
  caption: { final: string[]; partial: string; source: string }; captionAt: number;
};

type Props = { view: PeerView; self?: boolean; myLanguage: string; captionsOn: boolean; avatarPx: number; className?: string };

/**
 * Um quadro de vídeo. Tamanhos em `em`: tudo acompanha a escala definida pela sala. Nunca espelhado.
 * O posicionamento (`relative` numa grade, `absolute inset-0` em tela cheia) vem de quem usa: o quadro não define o próprio,
 * porque `relative` e `absolute` na mesma classe brigam e o `relative` vence (o quadro encolhia a altura zero).
 */
export function CallTile({ view, self = false, myLanguage, captionsOn, avatarPx, className = "" }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const showVideo = !!view.video && view.camera;
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.srcObject = view.video;
    if (view.video) el.play().catch(() => {});
  }, [view.video]);

  const caption = [...view.caption.final, view.caption.partial].filter(Boolean).join(" ");
  const source = view.caption.source.trim();
  const hasText = !!caption || !!source;
  const lang = self ? myLanguage : view.language;
  return (
    <div className={`overflow-hidden bg-[#3d3450] ${view.speaking ? "ring-[0.3em] ring-inset ring-amarelo" : ""} ${className}`}
      aria-label={self ? "Você" : view.name}>
      {view.video && <video ref={videoRef} autoPlay playsInline muted className={`absolute inset-0 h-full w-full object-cover ${showVideo ? "" : "hidden"}`} />}
      {!showVideo && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={view.conn === "waiting" || view.conn === "connecting" ? "pulso rounded-full" : "rounded-full"}>
            <Avatar name={self ? "Você" : view.name} color={view.color} size={avatarPx} />
          </span>
        </div>
      )}
      {view.speaking && !self && (
        <p className="absolute left-[0.8em] top-[0.8em] rounded-full bg-amarelo px-[0.8em] py-[0.25em] text-[0.8em] font-extrabold text-tinta shadow">
          Falando em {languageName(view.language)}
        </p>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-[0.8em] pb-[0.7em] pt-[2.5em]">
        {captionsOn && !self && hasText && (
          <div aria-live="polite" className="mb-[0.5em] rounded-[0.8em] bg-black/65 px-[0.9em] py-[0.5em] text-center leading-snug backdrop-blur-sm">
            {caption && <p className="text-[1.2em] font-semibold">{caption}</p>}
            {source && <p className={`${caption ? "mt-[0.2em] text-[0.8em]" : "text-[1.1em]"} italic text-white/70`}>{caption ? `Disse: ${source}` : source}</p>}
          </div>
        )}
        {captionsOn && !self && !hasText && view.translation === "translating" && (
          <p className="mb-[0.4em] text-center text-[0.7em] text-white/55">Legendas ligadas · aparecem quando {view.name} falar</p>
        )}
        {!self && view.translation === "unavailable" && view.notice && (
          <p className="mb-[0.4em] text-[0.75em] font-semibold text-amarelo">{view.notice} Você está ouvindo o áudio original.</p>
        )}
        <div className="flex items-center gap-[0.6em]">
          <span aria-hidden className={`inline-block h-[0.65em] w-[0.65em] shrink-0 rounded-full ${view.speaking ? "animate-pulse bg-emerald-400" : "bg-white/40"}`} />
          <div className="min-w-0">
            <p className="truncate text-[0.95em] font-extrabold leading-tight">{self ? "Você" : view.name}</p>
            <p className="truncate text-[0.75em] text-white/85" lang={lang}>{languageLine({ self, language: view.language, myLanguage, translation: view.translation })}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
