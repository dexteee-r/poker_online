"use client";

import { useEffect, useRef, useState } from "react";
import { Music, Volume2, VolumeX } from "lucide-react";
import { updateFxSettings, useFxSettings } from "@/lib/fx/sound-player";

function Slider({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (v: number) => void }) {
  return (
    <label className={`flex flex-col gap-1 text-xs text-zinc-400 ${disabled ? "opacity-40" : ""}`}>
      {label} : {Math.round(value * 100)} %
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(value * 100)}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="accent-emerald-500"
      />
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 text-sm text-zinc-200">
      {label}
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-emerald-500" />
    </label>
  );
}

/** Bouton de la barre du haut : couper les sons, régler les volumes, allumer la musique. */
export function SoundControls({ buttonClassName }: { buttonClassName: string }) {
  const settings = useFxSettings();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  // Un clic ailleurs ou Échap referme le menu.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!panelRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const Icon = settings.soundOn ? Volume2 : VolumeX;
  return (
    <div ref={panelRef} className="relative">
      <button onClick={() => setOpen(!open)} aria-label="Réglages du son" title="Réglages du son" aria-expanded={open} className={buttonClassName}>
        <Icon size={14} />
        {settings.musicOn && <Music size={12} className="text-emerald-400" />}
        <span className="hidden md:inline">Son</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 flex w-60 flex-col gap-4 rounded-2xl border border-white/10 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur-xl">
          <Toggle label="Sons du jeu" checked={settings.soundOn} onChange={(soundOn) => updateFxSettings({ soundOn })} />
          <Slider label="Volume" value={settings.volume} disabled={!settings.soundOn} onChange={(volume) => updateFxSettings({ volume })} />
          <Toggle label="Musique de fond" checked={settings.musicOn} onChange={(musicOn) => updateFxSettings({ musicOn })} />
          <Slider
            label="Volume de la musique"
            value={settings.musicVolume}
            disabled={!settings.musicOn}
            onChange={(musicVolume) => updateFxSettings({ musicVolume })}
          />
        </div>
      )}
    </div>
  );
}
