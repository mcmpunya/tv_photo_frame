"use client";

import {
  Contrast,
  Film,
  Frame,
  Images,
  MonitorSmartphone,
  Play,
  Settings,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MyPhotosRow, myPhotosTileCount } from "./my-photos-row";
import {
  isArrowKey,
  isBackKey,
  useWindowKey,
} from "@/hooks/use-window-key";
import {
  myPhotoSrc,
  myPhotosToPhotos,
  type MyPhotoMeta,
} from "@/lib/my-photos";
import { photoUrl, slideSrc, type Collection, type PhotosResponse } from "@/lib/photo";

export interface PlayRequest {
  photos: Collection["photos"];
  title: string;
  subtitle?: string;
  bw?: boolean;
  /** Start playback at this index (My Photos tiles); disables shuffle for this play */
  startIndex?: number;
}

interface HomeScreenProps {
  /** Live picsum catalogue — null when the web API is unreachable */
  data: PhotosResponse | null;
  /** User-uploaded photos (newest first); may be empty */
  myPhotos: MyPhotoMeta[];
  onPlay: (req: PlayRequest) => void;
  onOpenSettings: () => void;
  onOpenAdd: () => void;
}

const QUICK_ICONS = [Images, Film, Frame, Contrast, Sparkles];

// The gallery's own public origin — client-only value read without
// setState-in-effect (no-op store; the origin never changes mid-session)
const noopSubscribe = () => () => {};
function useFrameOrigin(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "" // server snapshot — filled in after hydration
  );
}

export function HomeScreen({
  data,
  myPhotos,
  onPlay,
  onOpenSettings,
  onOpenAdd,
}: HomeScreenProps) {
  // Spatial focus model: {row, col}
  // row 0 = hero actions, 1 = My Photos, 2 = quick start, 3 = albums
  const [pos, setPos] = useState({ row: 0, col: 0 });
  const registry = useRef(new Map<string, HTMLElement>());
  const router = useRouter();
  // Public address of this gallery, shown in the footer so it can be read
  // or copied without hunting for a browser address bar (TV setup needs it)
  const origin = useFrameOrigin();

  const rowCount = data ? 4 : 2;
  const rowLen = useCallback(
    (r: number) => {
      if (r === 0) return 3; // Play + Settings + Connect a TV
      if (r === 1) return myPhotosTileCount(myPhotos.length);
      if (r === 2) return data ? data.curated.length : 1;
      return data ? data.albums.length : 1;
    },
    [data, myPhotos]
  );

  const register = useCallback(
    (row: number, col: number) => (el: HTMLElement | null) => {
      const key = `${row}:${col}`;
      if (el) registry.current.set(key, el);
      else registry.current.delete(key);
    },
    []
  );

  // Keep DOM focus + scroll position in sync with the spatial model
  useEffect(() => {
    const el = registry.current.get(`${pos.row}:${pos.col}`);
    if (el) {
      el.focus({ preventScroll: true });
      el.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
    }
  }, [pos]);

  const move = useCallback(
    (dr: number, dc: number) => {
      setPos((prev) => {
        let row = prev.row;
        let col = prev.col;
        if (dr !== 0) {
          row = Math.min(Math.max(row + dr, 0), rowCount - 1);
          col = Math.min(col, rowLen(row) - 1);
        }
        if (dc !== 0) {
          col = Math.min(Math.max(col + dc, 0), rowLen(row) - 1);
        }
        return { row, col };
      });
    },
    [rowLen, rowCount]
  );

  useWindowKey(
    useCallback(
      (e: KeyboardEvent) => {
        if (isArrowKey(e)) {
          e.preventDefault();
          if (e.key === "ArrowRight") move(0, 1);
          else if (e.key === "ArrowLeft") move(0, -1);
          else if (e.key === "ArrowDown") move(1, 0);
          else move(-1, 0);
          return;
        }
        if (isBackKey(e)) {
          e.preventDefault(); // swallow Back on home (nothing to back out of)
        }
        if (e.key === " ") {
          e.preventDefault(); // stop page scroll; Enter must pass through so focused <button> activates
        }
      },
      [move]
    )
  );

  const playCollection = (c: Collection) =>
    onPlay({ photos: c.photos, title: c.name, subtitle: c.subtitle, bw: c.bw });

  const myPlayFrom = (index: number) => {
    const photos = myPhotosToPhotos(myPhotos);
    if (!photos.length) return;
    onPlay({
      photos,
      title: "My Photos",
      subtitle: `${photos.length} ${photos.length === 1 ? "photo" : "photos"} · added by you`,
      startIndex: index,
    });
  };

  const focused = (row: number, col: number) =>
    pos.row === row && pos.col === col;

  const featured = data?.featured;
  const myCount = myPhotos.length;
  const myCover = myPhotos[0];

  return (
    <div className="flex-1 overflow-y-auto no-scrollbar pb-4">
      {/* ---------- Hero banner (PatchWall style) ---------- */}
      <section className="px-16 mt-3">
        <div className="relative rounded-3xl overflow-hidden h-[44vh] min-h-[360px] bg-[#141419]">
          {data && featured ? (
            <img
              src={photoUrl(featured.id, 1600, 900)}
              alt={`Featured photo by ${featured.author}`}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            myCover && (
              <img
                src={myPhotoSrc(myCover.id, "raw")}
                alt={myCover.name}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )
          )}
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(90deg, rgba(8,8,11,0.92) 0%, rgba(8,8,11,0.55) 45%, rgba(8,8,11,0.05) 100%)",
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(0deg, rgba(8,8,11,0.85) 0%, rgba(8,8,11,0) 40%)",
            }}
          />
          <div className="absolute left-12 bottom-10 max-w-3xl">
            <div className="text-sm font-bold tracking-[0.35em] text-[#ff8a3d] uppercase mb-3">
              {data ? "Featured today" : "My Photos"}
            </div>
            <h2 className="text-5xl font-bold text-white leading-tight mb-2">
              {data
                ? "A living gallery for your living room"
                : "Your own photos, on the big screen"}
            </h2>
            <p className="text-xl text-white/65 mb-7">
              {data
                ? `${data.total} photos · ${data.albums.length} photographer collections · streamed live from the web`
                : `${myCount} ${myCount === 1 ? "photo" : "photos"} added by you · scan the QR code to add more`}
            </p>
            <div className="flex flex-wrap gap-5">
              <button
                ref={register(0, 0)}
                onClick={() =>
                  data && data.curated.length
                    ? playCollection(data.curated[0])
                    : myPlayFrom(0)
                }
                className={`tv-btn flex items-center gap-3 px-9 py-4 rounded-2xl text-xl font-semibold text-white ${
                  focused(0, 0) ? "tv-focus" : ""
                }`}
                style={{
                  background: "linear-gradient(135deg, #ff8a3d 0%, #ff6900 100%)",
                }}
              >
                <Play className="w-6 h-6 fill-current" />
                {data ? "Start Slideshow" : "Play My Photos"}
              </button>
              <button
                ref={register(0, 1)}
                onClick={onOpenSettings}
                className={`tv-btn flex items-center gap-3 px-9 py-4 rounded-2xl text-xl font-semibold text-white/90 bg-white/10 hover:bg-white/15 ${
                  focused(0, 1) ? "tv-focus" : ""
                }`}
              >
                <Settings className="w-6 h-6" />
                Settings
              </button>
              <button
                ref={register(0, 2)}
                onClick={() => router.push("/tv")}
                className={`tv-btn flex items-center gap-3 px-9 py-4 rounded-2xl text-xl font-semibold text-white/90 bg-white/10 hover:bg-white/15 ${
                  focused(0, 2) ? "tv-focus" : ""
                }`}
              >
                <MonitorSmartphone className="w-6 h-6" />
                Connect a TV
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- My Photos row ---------- */}
      <section className="mt-9">
        <h3 className="px-16 text-xl font-semibold text-white/75 mb-4">
          My Photos
          <span className="ml-3 text-base font-normal text-white/40">
            {myCount > 0
              ? `${myCount} ${myCount === 1 ? "photo" : "photos"}`
              : "empty — add from your phone"}
          </span>
        </h3>
        <MyPhotosRow
          photos={myPhotos}
          row={1}
          register={register}
          focused={focused}
          onPlayFrom={myPlayFrom}
          onOpenAdd={onOpenAdd}
        />
      </section>

      {/* ---------- Quick start row ---------- */}
      {data && (
        <section className="mt-8">
          <h3 className="px-16 text-xl font-semibold text-white/75 mb-4">
            Quick Start
          </h3>
          <div className="flex gap-6 overflow-x-auto no-scrollbar px-16 py-3">
            {data.curated.map((c, i) => {
              const Icon = QUICK_ICONS[i % QUICK_ICONS.length];
              return (
                <button
                  key={c.id}
                  ref={register(2, i)}
                  onClick={() => playCollection(c)}
                  className={`tv-btn shrink-0 text-left ${
                    focused(2, i) ? "tv-focus" : ""
                  }`}
                >
                  <div className="relative w-[300px] h-[170px] rounded-2xl overflow-hidden bg-[#1a1a20]">
                    <img
                      src={photoUrl(c.photos[0]?.id ?? featured?.id ?? "0", 600, 340)}
                      alt={c.name}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    <div
                      className="absolute inset-0"
                      style={{
                        background:
                          "linear-gradient(0deg, rgba(8,8,11,0.88) 0%, rgba(8,8,11,0.05) 60%)",
                      }}
                    />
                    <div className="absolute left-4 bottom-3 right-4">
                      <div className="flex items-center gap-2 text-white font-semibold text-xl leading-tight">
                        <Icon className="w-5 h-5 shrink-0" />
                        <span className="truncate">{c.name}</span>
                      </div>
                      <div className="text-sm text-white/55 mt-0.5">
                        {c.subtitle} · {c.photos.length} photos
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* ---------- Photographer albums row ---------- */}
      {data && (
        <section className="mt-8">
          <h3 className="px-16 text-xl font-semibold text-white/75 mb-4">
            Photographer Collections
          </h3>
          <div className="flex gap-6 overflow-x-auto no-scrollbar px-16 py-3">
            {data.albums.map((a, i) => (
              <button
                key={a.id}
                ref={register(3, i)}
                onClick={() =>
                  onPlay({
                    photos: a.photos,
                    title: a.name,
                    subtitle: "Photographer collection",
                  })
                }
                className={`tv-btn shrink-0 text-left ${
                  focused(3, i) ? "tv-focus" : ""
                }`}
              >
                <div className="w-[250px]">
                  <div className="relative w-[250px] h-[165px] rounded-2xl overflow-hidden bg-[#1a1a20]">
                    <img
                      src={slideSrc(a.cover, 500, 330)}
                      alt={`Photos by ${a.name}`}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    <div className="absolute right-2 bottom-2 bg-black/70 text-white/90 text-xs px-2.5 py-1 rounded-lg font-medium">
                      {a.photos.length} {a.photos.length === 1 ? "photo" : "photos"}
                    </div>
                  </div>
                  <div className="mt-3 text-white/85 font-medium text-lg truncate">
                    {a.name}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ---------- Footer hints ---------- */}
      <footer className="mt-10 px-16 pb-6 flex items-center gap-8 text-white/35 text-base shrink-0">
        <span className="flex items-center gap-2">
          <Kbd>←→↑↓</Kbd> Navigate
        </span>
        <span className="flex items-center gap-2">
          <Kbd>OK</Kbd> Select
        </span>
        <span className="flex items-center gap-2">
          <Kbd>Back</Kbd> Exit
        </span>
        <span className="ml-auto text-right">
          <span className="block select-all break-all font-mono text-white/55">
            Frame address: {origin || "…"}
          </span>
          <span className="mt-1 block">
            My Photos · scan the QR tile to upload from your phone
          </span>
        </span>
      </footer>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center min-w-[34px] h-[34px] px-2 rounded-lg border border-white/20 bg-white/5 text-sm font-semibold text-white/60">
      {children}
    </span>
  );
}
