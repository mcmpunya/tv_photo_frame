"use client";

import { ArrowLeft, Check, Copy, Keyboard, Smartphone, Tv } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

/**
 * Helper page for connecting the TV app: shows this gallery's own address
 * big and copyable, so nobody has to hunt for a browser address bar.
 * Reached from the "Connect a TV" tile on the home screen.
 */
export default function TvSetupPage() {
  const [origin, setOrigin] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Client-only: window.location is meaningless during SSR
    const o = window.location.origin;
    setOrigin(o);
    let alive = true;
    import("qrcode")
      .then((QR) =>
        QR.toDataURL(o, {
          width: 480,
          margin: 2,
          errorCorrectionLevel: "M",
          color: { dark: "#0b0b0e", light: "#ffffff" },
        })
      )
      .then((d) => {
        if (alive) setQr(d);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const copy = useCallback(async () => {
    if (!origin) return;
    try {
      await navigator.clipboard.writeText(origin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable — the readonly input below still allows
      // native long-press copy.
    }
  }, [origin]);

  const selectAll = useCallback(() => {
    const el = document.getElementById("tv-url-input") as HTMLInputElement | null;
    el?.select();
  }, []);

  return (
    <div className="min-h-screen w-full" style={{ background: "#0b0b0e" }}>
      <div className="mx-auto w-full max-w-3xl px-5 py-10">
        {/* ---------------- header ---------------- */}
        <div className="flex items-center gap-4">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
            style={{ background: "linear-gradient(135deg,#ff8a3d 0%,#ff6900 100%)" }}
          >
            <Tv className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white sm:text-3xl">
              Connect this gallery to your TV
            </h1>
            <p className="mt-0.5 text-sm text-white/50 sm:text-base">
              The TV app asks for one address — this one. Type it once and you
              are done.
            </p>
          </div>
        </div>

        {/* ---------------- the address ---------------- */}
        <div className="mt-8 rounded-2xl border border-white/12 bg-white/[0.04] p-6">
          <div className="text-sm font-semibold uppercase tracking-widest text-[#ff8a3d]">
            Step 1 — this is your gallery address
          </div>
          <div className="mt-4 select-all break-all font-mono text-2xl font-bold leading-snug text-white sm:text-3xl">
            {origin || "…"}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void copy()}
              disabled={!origin}
              className="flex items-center gap-2 rounded-xl px-5 py-2.5 text-base font-semibold text-white disabled:opacity-40"
              style={{ background: "linear-gradient(135deg,#ff8a3d 0%,#ff6900 100%)" }}
            >
              {copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}
              {copied ? "Copied!" : "Copy address"}
            </button>
            <input
              id="tv-url-input"
              readOnly
              value={origin}
              onFocus={selectAll}
              className="w-full rounded-xl border border-white/15 bg-black/40 px-4 py-2.5 font-mono text-sm text-white/70 sm:w-auto sm:flex-1"
              aria-label="Gallery address (select to copy)"
            />
          </div>
        </div>

        {/* ---------------- steps ---------------- */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Tv className="h-5 w-5 text-[#ff8a3d]" />
              Step 2 — on the TV
            </div>
            <ol className="mt-3 space-y-2 text-sm leading-relaxed text-white/60">
              <li>
                <span className="font-semibold text-white/85">1.</span> Open the
                TV Photo Frame app — the setup screen appears.
              </li>
              <li>
                <span className="font-semibold text-white/85">2.</span> Type the
                address above into the field. The{" "}
                <span className="text-white/85">https://</span> part is added
                automatically if you leave it out.
              </li>
              <li>
                <span className="font-semibold text-white/85">3.</span> Choose{" "}
                <span className="text-white/85">Connect</span>. The gallery opens
                on the TV.
              </li>
            </ol>
            <div className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-white/40">
              <Keyboard className="mt-0.5 h-4 w-4 shrink-0" />
              Typing works with the Mi Remote app&apos;s keyboard, a USB
              keyboard, or the TV&apos;s on-screen keyboard (press OK on the
              field).
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Smartphone className="h-5 w-5 text-[#ff8a3d]" />
              Step 3 — send your own photos
            </div>
            <ol className="mt-3 space-y-2 text-sm leading-relaxed text-white/60">
              <li>
                <span className="font-semibold text-white/85">1.</span> On the
                TV, go to <span className="text-white/85">My Photos</span> and
                choose <span className="text-white/85">Add photos</span>.
              </li>
              <li>
                <span className="font-semibold text-white/85">2.</span> A QR
                code appears — scan it with your phone&apos;s camera.
              </li>
              <li>
                <span className="font-semibold text-white/85">3.</span> Pick
                photos on the phone; they show up on the TV within seconds.
              </li>
            </ol>
            <div className="mt-3 text-xs leading-relaxed text-white/40">
              Photos are stored on this gallery server and shown only on your
              own frame.
            </div>
          </div>
        </div>

        {/* ---------------- QR ---------------- */}
        <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:flex-row sm:gap-6">
          <div className="flex h-40 w-40 shrink-0 items-center justify-center rounded-xl bg-white p-2">
            {qr ? (
              <img
                src={qr}
                alt="QR code of this gallery address"
                className="h-full w-full"
              />
            ) : (
              <div className="text-black/40 text-xs">Making QR…</div>
            )}
          </div>
          <div className="text-sm leading-relaxed text-white/55">
            <span className="font-semibold text-white/85">
              Scan to open this gallery on a phone.
            </span>{" "}
            Handy for uploading photos, or for reading the address on another
            device. The address above is exactly what the TV app needs — the
            same link, on any screen.
          </div>
        </div>

        <div className="mt-10 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-white/50 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to gallery
          </Link>
        </div>
      </div>
    </div>
  );
}
