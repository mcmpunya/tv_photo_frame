"use client";

import { useCallback, useRef, useState } from "react";
import {
  isArrowKey,
  isBackKey,
  isOkKey,
  useWindowKey,
} from "@/hooks/use-window-key";
import type { FrameSettings } from "@/hooks/use-frame-settings";

interface SettingsDialogProps {
  settings: FrameSettings;
  onChange: (patch: Partial<FrameSettings>) => void;
  onClose: () => void;
}

type ItemDef = {
  key: keyof Omit<FrameSettings, never>;
  label: string;
  hint: string;
  options?: { value: number | string; label: string }[];
};

const ITEMS: ItemDef[] = [
  {
    key: "interval",
    label: "Slide Interval",
    hint: "How long each photo stays on screen",
    options: [5, 10, 15, 30, 60].map((v) => ({
      value: v,
      label: v >= 60 ? "1 minute" : `${v} seconds`,
    })),
  },
  {
    key: "transition",
    label: "Transition",
    hint: "Animation between photos",
    options: [
      { value: "fade", label: "Crossfade" },
      { value: "slide", label: "Slide" },
    ],
  },
  { key: "kenburns", label: "Ken Burns Effect", hint: "Slow cinematic zoom & pan" },
  { key: "shuffle", label: "Shuffle Photos", hint: "Randomize playback order" },
  { key: "bw", label: "Black & White Mode", hint: "Monochrome gallery filter" },
];

export function SettingsDialog({ settings, onChange, onClose }: SettingsDialogProps) {
  const [row, setRow] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const cycle = useCallback(
    (itemIndex: number, dir: 1 | -1) => {
      const item = ITEMS[itemIndex];
      if (item.options) {
        const values = item.options.map((o) => o.value);
        const current = settings[item.key] as number | string;
        const idx = Math.max(values.indexOf(current), 0);
        const next = (idx + dir + values.length) % values.length;
        onChange({ [item.key]: values[next] } as Partial<FrameSettings>);
      } else {
        onChange({ [item.key]: !settings[item.key] } as Partial<FrameSettings>);
      }
    },
    [settings, onChange]
  );

  useWindowKey(
    useCallback(
      (e: KeyboardEvent) => {
        // Dialog owns ALL keys while open — stop propagation to screens below
        e.preventDefault();
        e.stopPropagation();
        if (isArrowKey(e)) {
          if (e.key === "ArrowDown") setRow((r) => Math.min(r + 1, ITEMS.length - 1));
          else if (e.key === "ArrowUp") setRow((r) => Math.max(r - 1, 0));
          else if (e.key === "ArrowRight") cycle(row, 1);
          else cycle(row, -1);
          return;
        }
        if (isOkKey(e)) {
          cycle(row, 1);
          return;
        }
        if (isBackKey(e)) onClose();
      },
      [row, cycle, onClose]
    ),
    { capture: true }
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(5,5,8,0.72)" }}
    >
      <div
        ref={panelRef}
        className="w-[860px] max-w-[90vw] rounded-3xl border border-white/10 p-10"
        style={{ background: "#17171d", boxShadow: "0 32px 80px rgba(0,0,0,0.7)" }}
      >
        <div className="flex items-baseline justify-between mb-8">
          <h2 className="text-3xl font-bold text-white">Slideshow Settings</h2>
          <span className="text-base text-white/40">Saved automatically</span>
        </div>

        <div className="flex flex-col gap-1.5">
          {ITEMS.map((item, i) => {
            const isFocused = row === i;
            return (
              <div
                key={item.key}
                className={`flex items-center justify-between rounded-2xl px-6 transition-colors duration-150 ${
                  isFocused ? "bg-white/10" : ""
                }`}
                style={{ paddingTop: "0.9rem", paddingBottom: "0.9rem" }}
              >
                <div>
                  <div
                    className={`text-xl font-semibold ${
                      isFocused ? "text-white" : "text-white/80"
                    }`}
                  >
                    {item.label}
                  </div>
                  <div className="text-sm text-white/40 mt-0.5">{item.hint}</div>
                </div>

                {item.options ? (
                  <div className="flex items-center gap-3">
                    <Chevron side="left" visible={isFocused} />
                    <span
                      className={`text-lg font-bold min-w-[150px] text-center ${
                        isFocused ? "text-[#ff8a3d]" : "text-white/70"
                      }`}
                    >
                      {item.options.find(
                        (o) => o.value === (settings[item.key] as number | string)
                      )?.label ?? "—"}
                    </span>
                    <Chevron side="right" visible={isFocused} />
                  </div>
                ) : (
                  <div
                    className="relative w-[64px] h-[34px] rounded-full transition-colors duration-200"
                    style={{
                      background: settings[item.key] ? "#ff6900" : "rgba(255,255,255,0.15)",
                    }}
                  >
                    <span
                      className="absolute top-[3px] w-[28px] h-[28px] rounded-full bg-white transition-all duration-200"
                      style={{ left: settings[item.key] ? "33px" : "3px" }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-8 pt-6 border-t border-white/10 flex items-center gap-8 text-white/40 text-base">
          <span>↑↓ change setting</span>
          <span>←→ / OK adjust value</span>
          <span>Back close</span>
        </div>
      </div>
    </div>
  );
}

function Chevron({ side, visible }: { side: "left" | "right"; visible: boolean }) {
  return (
    <span
      className="text-white/50 text-2xl font-bold select-none transition-opacity duration-150"
      style={{ opacity: visible ? 1 : 0 }}
    >
      {side === "left" ? "‹" : "›"}
    </span>
  );
}
