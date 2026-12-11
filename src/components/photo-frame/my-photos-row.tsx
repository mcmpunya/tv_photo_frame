"use client";

import { ImagePlus, Play, UserRound } from "lucide-react";
import type { MyPhotoMeta } from "@/lib/my-photos";
import { myPhotoSrc } from "@/lib/my-photos";

/** How many focusable tiles the My Photos row renders for n stored photos */
export function myPhotosTileCount(n: number): number {
  if (n === 0) return 1; // just the "Add photos" tile
  return 2 + Math.min(n, 12); // Play + Add + up to 12 latest photos
}

const MAX_TILES = 12;

interface MyPhotosRowProps {
  photos: MyPhotoMeta[];
  /** Row index inside the home screen's spatial focus model */
  row: number;
  register: (
    row: number,
    col: number
  ) => (el: HTMLElement | null) => void;
  focused: (row: number, col: number) => boolean;
  onPlayFrom: (index: number) => void;
  onOpenAdd: () => void;
}

/**
 * PatchWall-style row for the user's own uploaded photos.
 * Tiles: [Play all] [Add] [photo] [photo] … — or a single
 * dashed "Add photos" tile when the gallery is empty.
 */
export function MyPhotosRow({
  photos,
  row,
  register,
  focused,
  onPlayFrom,
  onOpenAdd,
}: MyPhotosRowProps) {
  const has = photos.length > 0;
  const cover = photos[0];

  return (
    <div className="flex gap-6 overflow-x-auto no-scrollbar px-16 py-3 items-stretch">
      {/* -------- Play all tile -------- */}
      {has && (
        <button
          ref={register(row, 0)}
          onClick={() => onPlayFrom(0)}
          className={`tv-btn shrink-0 text-left ${focused(row, 0) ? "tv-focus" : ""}`}
        >
          <div className="relative w-[300px] h-[170px] rounded-2xl overflow-hidden bg-[#1a1a20]">
            {cover && (
              <img
                src={myPhotoSrc(cover.id, "thumb")}
                alt={cover.name}
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(0deg, rgba(8,8,11,0.9) 0%, rgba(8,8,11,0.08) 62%)",
              }}
            />
            <div className="absolute left-4 bottom-3 right-4">
              <div className="flex items-center gap-2 text-white font-semibold text-xl leading-tight">
                <Play className="w-5 h-5 shrink-0 fill-current" />
                My Photos
              </div>
              <div className="text-sm text-white/60 mt-0.5">
                {photos.length} {photos.length === 1 ? "photo" : "photos"} · added
                by you
              </div>
            </div>
          </div>
        </button>
      )}

      {/* -------- Add / manage tile -------- */}
      <button
        ref={register(row, has ? 1 : 0)}
        onClick={onOpenAdd}
        className={`tv-btn shrink-0 text-left ${focused(row, has ? 1 : 0) ? "tv-focus" : ""}`}
      >
        <div
          className={`relative ${
            has ? "w-[250px] h-[165px]" : "w-[300px] h-[170px]"
          } rounded-2xl overflow-hidden border-2 border-dashed border-white/25 bg-white/[0.04] flex flex-col items-center justify-center gap-3 transition-colors`}
        >
          <div
            className="flex items-center justify-center w-12 h-12 rounded-full"
            style={{ background: "linear-gradient(135deg,#ff8a3d 0%,#ff6900 100%)" }}
          >
            <ImagePlus className="w-6 h-6 text-white" />
          </div>
          <div className="text-white/90 font-semibold text-lg">
            {has ? "Add photos" : "Add your photos"}
          </div>
          <div className="text-white/45 text-sm px-6 text-center leading-snug">
            Scan the QR code with your phone
          </div>
        </div>
      </button>

      {/* -------- Latest photo tiles -------- */}
      {photos.slice(0, MAX_TILES).map((m, i) => (
        <button
          key={m.id}
          ref={register(row, i + 2)}
          onClick={() => onPlayFrom(i)}
          className={`tv-btn shrink-0 text-left ${focused(row, i + 2) ? "tv-focus" : ""}`}
        >
          <div className="w-[250px]">
            <div className="relative w-[250px] h-[165px] rounded-2xl overflow-hidden bg-[#1a1a20]">
              <img
                src={myPhotoSrc(m.id, "thumb")}
                alt={m.name}
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover"
              />
              {i === 0 && (
                <div className="absolute left-2 top-2 flex items-center gap-1.5 bg-black/70 text-white/90 text-xs px-2.5 py-1 rounded-lg font-medium">
                  <UserRound className="w-3 h-3" />
                  Yours
                </div>
              )}
            </div>
            <div className="mt-3 text-white/70 font-medium text-base truncate">
              {m.name.replace(/\.[a-z0-9]{1,5}$/i, "")}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}
