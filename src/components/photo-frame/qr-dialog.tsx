"use client";

import { Camera, Smartphone, Upload, Wifi } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { isBackKey, isOkKey, useWindowKey } from "@/hooks/use-window-key";

interface QrDialogProps {
  onClose: () => void;
}

/**
 * Full-screen dialog shown on the TV: explains how to add your own photos
 * and renders a QR code pointing at /upload so a phone can open the
 * uploader instantly (camera app -> scan -> upload).
 */
export function QrDialog({ onClose }: QrDialogProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [uploadUrl, setUploadUrl] = useState("");
  // When running inside the TV APK, the app runs a small Wi-Fi upload server
  // and reports its phone-reachable address via /api/my-tv-info. Elsewhere
  // (phone browser, chat preview) that endpoint 404s and we fall back to
  // this origin's /upload page.
  const [tvUrl, setTvUrl] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      fetch("/api/my-tv-info", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { tvUrl?: string } | null) => {
          if (j && j.tvUrl) setTvUrl(j.tvUrl);
        })
        .catch(() => {});
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    // Deferred: window.location is only meaningful on the client
    const t = setTimeout(() => {
      const url = tvUrl ?? `${window.location.origin}/upload`;
      setUploadUrl(url);
      import("qrcode")
        .then((QR) =>
          QR.toDataURL(url, {
            width: 560,
            margin: 2,
            errorCorrectionLevel: "M",
            color: { dark: "#0b0b0e", light: "#ffffff" },
          })
        )
        .then((dataUrl) => setQrDataUrl(dataUrl))
        .catch(() => setQrDataUrl(null));
    }, 0);
    return () => clearTimeout(t);
  }, [tvUrl]);

  useWindowKey(
    useCallback(
      (e: KeyboardEvent) => {
        // Dialog owns all keys while open
        e.preventDefault();
        e.stopPropagation();
        if (isOkKey(e) || isBackKey(e)) onClose();
      },
      [onClose]
    ),
    { capture: true }
  );

  const steps = [
    { icon: Smartphone, text: "Open the camera app on your phone" },
    { icon: Camera, text: "Point it at the QR code on the right" },
    { icon: Upload, text: "Upload photos — they appear here instantly" },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(5,5,8,0.82)" }}
    >
      <div
        className="w-[980px] max-w-[92vw] rounded-3xl border border-white/10 p-12"
        style={{ background: "#17171d", boxShadow: "0 32px 80px rgba(0,0,0,0.7)" }}
      >
        <div className="flex items-center gap-4 mb-8">
          <div
            className="flex items-center justify-center w-14 h-14 rounded-2xl"
            style={{ background: "linear-gradient(135deg,#ff8a3d 0%,#ff6900 100%)" }}
          >
            <Upload className="w-7 h-7 text-white" />
          </div>
          <div>
            <h2 className="text-3xl font-bold text-white">Add your own photos</h2>
            <p className="text-white/50 text-lg mt-1">
              Send pictures straight from your phone to this TV
            </p>
          </div>
        </div>

        <div className="flex items-center gap-12">
          <div className="flex-1 flex flex-col gap-6">
            {steps.map((s, i) => (
              <div key={s.text} className="flex items-center gap-5">
                <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-white/8 shrink-0">
                  <s.icon className="w-6 h-6 text-[#ff8a3d]" />
                </div>
                <div className="text-xl text-white/85 leading-snug">
                  <span className="text-white/35 font-bold mr-3">{i + 1}.</span>
                  {s.text}
                </div>
              </div>
            ))}
            <div className="flex items-center gap-3 text-base text-white/40 mt-2">
              <Wifi className="w-5 h-5 shrink-0" />
              {tvUrl
                ? "Scanning uploads straight to the TV over your Wi-Fi"
                : "Photos are stored on your gallery server — only shown on your TV frame, never shared."}
            </div>
          </div>

          <div className="shrink-0 flex flex-col items-center">
            <div className="bg-white rounded-2xl p-4 w-[300px] h-[300px] flex items-center justify-center">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Scan to open the photo uploader"
                  className="w-full h-full"
                />
              ) : (
                <div className="text-black/40 text-base text-center px-6">
                  Generating QR code…
                </div>
              )}
            </div>
            <div className="mt-4 text-white/60 text-base max-w-[300px] truncate text-center">
              {uploadUrl || "\u00A0"}
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex items-center gap-8 text-white/40 text-base">
          <span>OK / Back close</span>
          <span className="ml-auto">
            Tip: on a computer, just open the same address and go to /upload
          </span>
        </div>
      </div>
    </div>
  );
}
