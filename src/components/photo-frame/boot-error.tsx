"use client";

import { CloudOff, Images, RefreshCw } from "lucide-react";
import { isBackKey, isOkKey, useWindowKey } from "@/hooks/use-window-key";

export function BootScreen() {
  return (
    <div className="h-full w-full flex flex-col items-center justify-center gap-8">
      <div
        className="w-24 h-24 rounded-3xl flex items-center justify-center animate-pulse"
        style={{
          background: "linear-gradient(135deg, #ff8a3d 0%, #ff6900 100%)",
          boxShadow: "0 16px 48px rgba(255, 105, 0, 0.35)",
        }}
      >
        <Images className="w-12 h-12 text-white" />
      </div>
      <div className="text-center">
        <div className="text-3xl font-bold text-white">TV Photo Frame</div>
        <div className="text-lg text-white/50 mt-2">
          Fetching today&apos;s photos from the web…
        </div>
      </div>
      <div
        className="w-10 h-10 rounded-full border-4 border-white/15 mt-2"
        style={{
          borderTopColor: "#ff6900",
          animation: "spinSlow 0.9s linear infinite",
        }}
      />
    </div>
  );
}

export function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  useWindowKey((e) => {
    if (isOkKey(e) || isBackKey(e)) {
      e.preventDefault();
      e.stopPropagation();
      onRetry();
    }
  });

  return (
    <div className="h-full w-full flex flex-col items-center justify-center gap-6 px-16">
      <div className="w-24 h-24 rounded-3xl bg-white/5 flex items-center justify-center">
        <CloudOff className="w-12 h-12 text-white/40" />
      </div>
      <div className="text-center max-w-2xl">
        <div className="text-3xl font-bold text-white">Couldn&apos;t reach the gallery</div>
        <div className="text-lg text-white/50 mt-3 leading-relaxed">
          The live photo service could not be loaded. Check that the TV is
          connected to the internet, then try again.
        </div>
      </div>
      <button
        onClick={onRetry}
        className="tv-btn mt-2 flex items-center gap-3 px-10 py-4 rounded-2xl text-xl font-semibold text-white"
        style={{ background: "linear-gradient(135deg, #ff8a3d 0%, #ff6900 100%)" }}
      >
        <RefreshCw className="w-6 h-6" />
        Retry
      </button>
      <div className="text-base text-white/35 mt-1">Press OK to retry</div>
    </div>
  );
}
