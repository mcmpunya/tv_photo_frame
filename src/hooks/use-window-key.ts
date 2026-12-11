"use client";

import { useEffect, useRef } from "react";

type Handler = (e: KeyboardEvent) => void;

/**
 * TV remotes (Android TV / Xiaomi PatchWall) surface a handful of key
 * codes in the browser. These helpers normalize them:
 *  - OK / Enter: key "Enter", " " (space), keyCode 23 (DPAD_CENTER on some WebViews)
 *  - Back: "Escape", "Backspace", keyCode 461 (WinCE), 10009 (Tizen-style),
 *          and "GoBack" which some Android TV browsers emit for KEYCODE_BACK.
 */
export function isOkKey(e: KeyboardEvent): boolean {
  return e.key === "Enter" || e.key === " " || e.keyCode === 23;
}

export function isBackKey(e: KeyboardEvent): boolean {
  return (
    e.key === "Escape" ||
    e.key === "Backspace" ||
    e.key === "GoBack" ||
    e.keyCode === 461 ||
    e.keyCode === 10009
  );
}

export function isArrowKey(e: KeyboardEvent): boolean {
  return (
    e.key === "ArrowUp" ||
    e.key === "ArrowDown" ||
    e.key === "ArrowLeft" ||
    e.key === "ArrowRight"
  );
}

/**
 * Subscribes to window keydown. The handler is kept in a ref so the
 * listener never needs to be re-attached on re-renders.
 */
export function useWindowKey(
  handler: Handler,
  opts?: { capture?: boolean; enabled?: boolean }
) {
  const { capture = false, enabled = true } = opts ?? {};
  const ref = useRef(handler);

  // Keep the latest handler without re-attaching the listener
  useEffect(() => {
    ref.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!enabled) return;
    const fn = (e: KeyboardEvent) => ref.current(e);
    window.addEventListener("keydown", fn, capture);
    return () => window.removeEventListener("keydown", fn, capture);
  }, [capture, enabled]);
}
