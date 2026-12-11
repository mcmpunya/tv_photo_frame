"use client";

import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FrameSettings } from "@/hooks/use-frame-settings";
import { isArrowKey, isBackKey, isOkKey, useWindowKey } from "@/hooks/use-window-key";
import { slideSrc, SLIDE_H, SLIDE_W, type Photo } from "@/lib/photo";

interface SlideshowProps {
  photos: Photo[];
  startIndex: number;
  title: string;
  subtitle?: string;
  bw: boolean;
  settings: FrameSettings;
  onExit: () => void;
}

interface Layer {
  key: number;
  photo: Photo;
}

export function Slideshow({
  photos,
  startIndex,
  title,
  subtitle,
  bw,
  settings,
  onExit,
}: SlideshowProps) {
  const [index, setIndex] = useState(() => Math.min(startIndex, photos.length - 1));
  const [paused, setPaused] = useState(false);
  const [hud, setHud] = useState(true);
  const [layers, setLayers] = useState<Layer[]>(() => [
    { key: 0, photo: photos[Math.min(startIndex, photos.length - 1)] },
  ]);
  const layerKey = useRef(0);
  const errorCount = useRef(0);

  const advance = useCallback(
    (dir: 1 | -1) => {
      if (photos.length <= 1) return;
      setIndex((prev) => {
        const next = (prev + dir + photos.length) % photos.length;
        layerKey.current += 1;
        setLayers((old) => [...old.slice(-1), { key: layerKey.current, photo: photos[next] }]);
        return next;
      });
      setHud(true);
    },
    [photos]
  );

  // Auto-advance timer
  useEffect(() => {
    if (paused || photos.length <= 1) return;
    const t = setTimeout(() => advance(1), Math.max(settings.interval, 3) * 1000);
    return () => clearTimeout(t);
  }, [index, paused, settings.interval, photos.length, advance]);

  // Retire old layers after their fade-out window
  useEffect(() => {
    if (layers.length > 1) {
      const t = setTimeout(() => setLayers((old) => old.slice(-1)), 1600);
      return () => clearTimeout(t);
    }
  }, [layers]);

  // Preload the next photo for seamless transitions
  useEffect(() => {
    if (photos.length <= 1) return;
    const next = photos[(index + 1) % photos.length];
    const img = new Image();
    img.src = slideSrc(next, SLIDE_W, SLIDE_H);
  }, [index, photos]);

  // HUD auto-hide while playing
  useEffect(() => {
    if (!hud || paused) return;
    const t = setTimeout(() => setHud(false), 3500);
    return () => clearTimeout(t);
  }, [hud, paused, index]);

  useWindowKey(
    useCallback(
      (e: KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (isArrowKey(e)) {
          if (e.key === "ArrowRight") advance(1);
          else if (e.key === "ArrowLeft") advance(-1);
          else if (e.key === "ArrowUp" || e.key === "ArrowDown") setHud((h) => !h);
          return;
        }
        if (isOkKey(e)) {
          setPaused((p) => !p);
          setHud(true);
          return;
        }
        if (isBackKey(e)) onExit();
      },
      [advance, onExit]
    ),
    { capture: true }
  );

  const current = photos[index] ?? photos[0];
  const transitionClass =
    settings.transition === "slide" ? "sl-anim-slide" : "sl-anim-fade";

  return (
    <div
      className="fixed inset-0 z-40 bg-black overflow-hidden"
      style={{ filter: bw ? "grayscale(1)" : undefined }}
    >
      {/* Photo layers with crossfade / slide + Ken Burns */}
      {layers.map((layer, i) => {
        const isActive = i === layers.length - 1;
        return (
          <div
            key={layer.key}
            className={`sl-layer ${isActive ? transitionClass : ""}`}
          >
            <img
              src={slideSrc(layer.photo, SLIDE_W, SLIDE_H)}
              alt={`Photo by ${layer.photo.author}`}
              className="kb-img"
              onError={() => {
                errorCount.current += 1;
                if (errorCount.current < 8) advance(1);
              }}
              style={{
                animationName: settings.kenburns ? `kb${(index % 4) + 1}` : "none",
                animationDuration: settings.kenburns
                  ? `${Math.max(settings.interval * 1.5, 12)}s`
                  : undefined,
                animationPlayState: paused ? "paused" : "running",
              }}
            />
          </div>
        );
      })}

      {/* Vignette for HUD legibility */}
      <div
        className="absolute inset-x-0 bottom-0 h-48 pointer-events-none transition-opacity duration-500"
        style={{
          background:
            "linear-gradient(0deg, rgba(0,0,0,0.75) 0%, rgba(0,0,0,0) 100%)",
          opacity: hud ? 1 : 0,
        }}
      />

      {/* Pause indicator */}
      {paused && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="flex items-center gap-4 px-10 py-6 rounded-3xl hud-in"
            style={{ background: "rgba(10,10,14,0.75)", backdropFilter: "none" }}
          >
            <Pause className="w-10 h-10 text-white" />
            <span className="text-2xl font-semibold text-white">Paused</span>
          </div>
        </div>
      )}

      {/* HUD */}
      <div
        className="absolute inset-x-0 bottom-0 px-16 pb-10 pt-6 transition-opacity duration-500"
        style={{ opacity: hud ? 1 : 0 }}
      >
        <div className="flex items-end justify-between">
          <div className="hud-in" key={`info-${index}`}>
            <div className="text-2xl font-bold text-white">
              {current?.author ?? "Unknown"}
            </div>
            <div className="text-lg text-white/60 mt-1">
              {title}
              {subtitle ? ` · ${subtitle}` : ""} · Photo {index + 1} of {photos.length}
            </div>
          </div>
          <div className="text-white/50 text-base text-right leading-relaxed">
            ←→ switch · OK pause · ↑ info
          </div>
        </div>

        {/* Interval progress bar */}
        {!paused && photos.length > 1 && (
          <div className="mt-5 h-1.5 rounded-full bg-white/15 overflow-hidden">
            <div
              key={`progress-${index}`}
              className="h-full rounded-full progress-run"
              style={{
                background: "linear-gradient(90deg, #ff8a3d 0%, #ff6900 100%)",
                animationDuration: `${Math.max(settings.interval, 3)}s`,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
