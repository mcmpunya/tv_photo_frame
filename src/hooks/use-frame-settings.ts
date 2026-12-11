"use client";

import { useCallback, useEffect, useState } from "react";

export interface FrameSettings {
  /** Seconds each photo stays on screen */
  interval: number;
  /** Crossfade or horizontal slide between photos */
  transition: "fade" | "slide";
  /** Slow zoom/pan motion on photos */
  kenburns: boolean;
  /** Randomize photo order */
  shuffle: boolean;
  /** Global black & white filter */
  bw: boolean;
}

export const DEFAULT_SETTINGS: FrameSettings = {
  interval: 10,
  transition: "fade",
  kenburns: true,
  shuffle: true,
  bw: false,
};

const STORAGE_KEY = "tv-photo-frame-settings-v1";

export function useFrameSettings() {
  const [settings, setSettings] = useState<FrameSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    // Deferred: read persisted settings outside the synchronous effect body
    const t = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<FrameSettings>;
          setSettings({ ...DEFAULT_SETTINGS, ...parsed });
        }
      } catch {
        // corrupted storage -> keep defaults
      }
      setLoaded(true);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const update = useCallback((patch: Partial<FrameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // storage full / disabled -> settings stay in memory
      }
      return next;
    });
  }, []);

  return { settings, update, loaded };
}
