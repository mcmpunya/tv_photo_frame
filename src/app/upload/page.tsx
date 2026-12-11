"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowLeft, Check, Copy, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { myPhotoSrc, type MyPhotoMeta } from "@/lib/my-photos";

/* client-only origin (SSR-safe, no eslint set-state-in-effect) */
const noopSubscribe = () => () => {};
function useFrameOrigin(): string {
  return useSyncExternalStore(noopSubscribe, () => window.location.origin, () => "");
}

function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.round(n / 1024)} KB`;
  return `${n} B`;
}

const MAX_FILE_BYTES = 30 * 1024 * 1024;
const CHUNK = 30; // files per XHR batch

function prettyDims(m: MyPhotoMeta): string {
  return `${m.w}×${m.h}`;
}

export default function UploadPage() {
  const origin = useFrameOrigin();
  const [photos, setPhotos] = useState<MyPhotoMeta[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0); // 0..100 across this batch
  const [failed, setFailed] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/my-photos", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { count: number; photos: MyPhotoMeta[] };
      setPhotos(data.photos ?? []);
      setLoaded(true);
    } catch {
      /* server unreachable — keep whatever we had */
    }
  }, []);

  useMemo(() => {
    // first-render kick: fetch the current gallery (once)
    if (!loaded) void load();
    return null;
  }, [loaded, load]);

  const copyAddress = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(origin);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = origin;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }, [origin]);

  const uploadFiles = useCallback(
    (files: FileList | File[]) => {
      const all = Array.from(files);
      const ok = all.filter(
        (f) =>
          f.size <= MAX_FILE_BYTES &&
          (f.type.startsWith("image/") ||
            /\.(jpe?g|png|webp|gif|avif|heic|heif)$/i.test(f.name)),
      );
      const bad = all
        .filter((f) => !ok.includes(f))
        .map(
          (f) =>
            `${f.name} — ${f.size > MAX_FILE_BYTES ? "over 30 MB" : "not a photo"}`,
        );
      setFailed(bad);
      if (ok.length === 0) return;

      setBusy(true);
      setProgress(0);

      const batches: File[][] = [];
      for (let i = 0; i < ok.length; i += CHUNK) batches.push(ok.slice(i, i + CHUNK));

      let done = 0;
      const collected: MyPhotoMeta[] = [];
      const failedNames: string[] = [];

      const sendBatch = (idx: number) => {
        if (idx >= batches.length) {
          setBusy(false);
          setProgress(100);
          setFailed(failedNames);
          if (collected.length > 0) setPhotos((prev) => [...collected, ...prev]);
          return;
        }
        const form = new FormData();
        for (const f of batches[idx]) form.append("files", f, f.name);
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/my-photos");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const base = (done / ok.length) * 100;
            const part = (e.loaded / e.total) * (batches[idx].length / ok.length) * 100;
            setProgress(Math.min(99, Math.round(base + part)));
          }
        };
        xhr.onload = () => {
          try {
            const data = JSON.parse(xhr.responseText) as {
              added?: MyPhotoMeta[];
              failed?: { name?: string; error?: string }[];
            };
            if (xhr.status >= 200 && xhr.status < 300) {
              if (data.added) collected.push(...data.added);
            } else {
              failedNames.push(`Batch ${idx + 1} — HTTP ${xhr.status}`);
            }
            for (const f of data.failed ?? []) {
              failedNames.push(`${f.name ?? "file"} — ${f.error ?? "rejected"}`);
            }
          } catch {
            failedNames.push(`Batch ${idx + 1} — bad response`);
          }
          done += batches[idx].length;
          setProgress(Math.round((done / ok.length) * 100));
          sendBatch(idx + 1);
        };
        xhr.onerror = () => {
          failedNames.push(`Batch ${idx + 1} — network error`);
          done += batches[idx].length;
          setProgress(Math.round((done / ok.length) * 100));
          sendBatch(idx + 1);
        };
        xhr.send(form);
      };
      sendBatch(0);
    },
    [],
  );

  const removeOne = useCallback(async (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id));
    try {
      await fetch(`/api/my-photos/${id}`, { method: "DELETE" });
    } catch {
      /* UI already updated; list refresh will reconcile */
    }
  }, []);

  const removeAll = useCallback(async () => {
    setPhotos([]);
    try {
      await fetch("/api/my-photos?all=1", { method: "DELETE" });
    } catch {
      /* same as above */
    }
  }, []);

  return (
    <main className="min-h-dvh bg-[#0b0b0e] text-zinc-100">
      <div className="mx-auto w-full max-w-md px-4 pb-24 pt-6">
        <header className="mb-5 flex items-center justify-between gap-3">
          <a
            href="/"
            className="flex items-center gap-1.5 text-sm text-zinc-400 transition-colors hover:text-zinc-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Gallery
          </a>
          <h1 className="text-base font-semibold tracking-tight">My Photos</h1>
        </header>

        {/* Frame address — the TV needs this; copy it into the TV setup screen */}
        <section className="mb-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-widest text-zinc-500">
              Frame address
            </span>
            <button
              onClick={copyAddress}
              aria-label="Copy frame address"
              className="flex items-center gap-1 rounded-lg bg-zinc-800 px-2.5 py-1 text-xs text-zinc-200 transition-colors hover:bg-zinc-700"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="break-all font-mono text-sm leading-relaxed text-emerald-300 select-all">
            {origin}
          </p>
          <p className="mt-1.5 text-xs text-zinc-500">
            Type this into the TV app&apos;s setup screen (press MENU on the
            remote).
          </p>
        </section>

        {/* Drop zone */}
        <section
          role="button"
          tabIndex={0}
          aria-label="Add photos"
          onClick={() => fileInput.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") fileInput.current?.click();
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer?.files?.length) uploadFiles(e.dataTransfer.files);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
            dragOver
              ? "border-emerald-400 bg-emerald-400/10"
              : "border-zinc-700 bg-zinc-900/40 hover:border-zinc-500"
          }`}
        >
          {busy ? (
            <Loader2 className="h-8 w-8 animate-spin text-emerald-300" />
          ) : (
            <ImagePlus className="h-8 w-8 text-zinc-400" />
          )}
          <p className="text-sm font-medium text-zinc-200">
            {busy ? `Uploading… ${progress}%` : "Tap to add photos"}
          </p>
          <p className="text-xs text-zinc-500">or drag &amp; drop · JPG PNG WebP GIF · max 30 MB</p>
          {busy && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) uploadFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </section>

        {/* Failures */}
        {failed.length > 0 && (
          <ul className="mt-3 space-y-1 rounded-xl border border-red-900/60 bg-red-950/40 p-3 text-xs text-red-300">
            {failed.map((f, i) => (
              <li key={i} className="break-all">
                {f}
              </li>
            ))}
          </ul>
        )}

        {/* Grid */}
        {photos.length > 0 ? (
          <>
            <div className="mb-2 mt-6 flex items-center justify-between">
              <h2 className="text-sm font-medium text-zinc-300">
                {photos.length} {photos.length === 1 ? "photo" : "photos"} on the frame
              </h2>
              <button
                onClick={removeAll}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-zinc-500 transition-colors hover:bg-zinc-900 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove all
              </button>
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {photos.map((p) => (
                <li
                  key={p.id}
                  className="group relative aspect-square overflow-hidden rounded-xl bg-zinc-900"
                >
                  <img
                    src={myPhotoSrc(p.id, "thumb")}
                    alt={p.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                  <button
                    onClick={() => removeOne(p.id)}
                    aria-label={`Remove ${p.name}`}
                    className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white/90 opacity-100 transition-colors hover:bg-red-600 sm:opacity-0 sm:group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1 pt-4">
                    <p className="truncate text-[10px] text-zinc-200">{p.name}</p>
                    <p className="text-[9px] text-zinc-400">
                      {formatBytes(p.bytes)} · {prettyDims(p)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : (
          loaded && (
            <p className="mt-8 text-center text-sm text-zinc-500">
              No photos yet — add some and they appear on the TV automatically.
            </p>
          )
        )}
      </div>
    </main>
  );
}
