"use client";

import { Images } from "lucide-react";
import { useSyncExternalStore } from "react";

function subscribe(onChange: () => void) {
  const t = setInterval(onChange, 15000);
  return () => clearInterval(t);
}

function useClock(): Date | null {
  // 15-second resolution tick; server snapshot = 0 -> renders placeholder
  const tick = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 15000),
    () => 0
  );
  return tick === 0 ? null : new Date(tick * 15000);
}

export function TopBar() {
  const now = useClock();
  return (
    <header className="flex items-center justify-between px-16 pt-8 pb-2 shrink-0">
      <div className="flex items-center gap-4">
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center"
          style={{
            background: "linear-gradient(135deg, #ff8a3d 0%, #ff6900 100%)",
            boxShadow: "0 8px 24px rgba(255, 105, 0, 0.35)",
          }}
        >
          <Images className="w-8 h-8 text-white" />
        </div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white leading-tight">
            TV Photo Frame
          </h1>
          <p className="text-sm text-white/45 font-medium">
            Xiaomi TV Edition · Live Gallery
          </p>
        </div>
      </div>

      <div className="text-right">
        <div className="text-4xl font-bold text-white tabular-nums leading-none">
          {now
            ? now.toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              })
            : "--:--"}
        </div>
        <div className="text-sm text-white/45 mt-1">
          {now
            ? now.toLocaleDateString("en-US", {
                weekday: "long",
                month: "short",
                day: "numeric",
              })
            : "\u00A0"}
        </div>
      </div>
    </header>
  );
}
