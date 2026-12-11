import { NextResponse } from "next/server";
import type { Album, Collection, Photo, PhotosResponse } from "@/lib/photo";

/**
 * Server-side proxy for the Lorem Picsum public API.
 * Fetches several list pages, groups photos into curated collections
 * and photographer albums, then caches the result in memory for 30 min
 * so the TV gets a fast, resilient response.
 */

const PAGE_COUNT = 3;
const PAGE_LIMIT = 100;
const CACHE_TTL_MS = 30 * 60 * 1000;

interface RawPhoto {
  id: number | string;
  author: string;
  width: number;
  height: number;
}

let cache: { data: PhotosResponse; at: number } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return NextResponse.json(cache.data);
  }

  try {
    const raw: RawPhoto[] = [];
    for (let page = 1; page <= PAGE_COUNT; page++) {
      const res = await fetch(
        `https://picsum.photos/v2/list?page=${page}&limit=${PAGE_LIMIT}`,
        { next: { revalidate: 3600 } }
      );
      if (!res.ok) throw new Error(`picsum list page ${page} -> HTTP ${res.status}`);
      const json = (await res.json()) as RawPhoto[];
      raw.push(...json);
    }
    if (raw.length === 0) throw new Error("picsum returned an empty list");

    const photos: Photo[] = raw.map((r) => ({
      id: String(r.id),
      author: r.author,
      w: r.width,
      h: r.height,
    }));

    const landscape = photos.filter((p) => p.w >= p.h);
    const portrait = photos.filter((p) => p.w < p.h);
    const byIdDesc = [...photos].sort((a, b) => Number(b.id) - Number(a.id));

    const curated: Collection[] = [
      {
        id: "all",
        name: "All Photos",
        subtitle: "Featured mix",
        photos: photos,
      },
      {
        id: "cinematic",
        name: "Cinematic 16:9",
        subtitle: "Widescreen landscapes",
        photos: landscape,
      },
      {
        id: "portrait",
        name: "Portrait Wall",
        subtitle: "Vertical compositions",
        photos: portrait,
      },
      {
        id: "mono",
        name: "Monochrome",
        subtitle: "Black & white mood",
        photos: photos.slice(0, 80),
        bw: true,
      },
      {
        id: "latest",
        name: "Latest Uploads",
        subtitle: "Newest arrivals",
        photos: byIdDesc.slice(0, 60),
      },
    ].filter((c) => c.photos.length > 0);

    // Group into photographer albums
    const byAuthor = new Map<string, Photo[]>();
    for (const p of photos) {
      const list = byAuthor.get(p.author) ?? [];
      list.push(p);
      byAuthor.set(p.author, list);
    }
    const albums: Album[] = [...byAuthor.entries()]
      .map(([name, list]) => ({
        id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        name,
        cover: [...list].sort((a, b) => Number(a.id) - Number(b.id))[0],
        photos: [...list].sort((a, b) => Number(a.id) - Number(b.id)),
      }))
      .sort(
        (a, b) =>
          b.photos.length - a.photos.length || a.name.localeCompare(b.name)
      )
      .slice(0, 24);

    const data: PhotosResponse = {
      total: photos.length,
      featured: landscape[0] ?? photos[0],
      curated,
      albums,
      fetchedAt: new Date().toISOString(),
    };

    cache = { data, at: Date.now() };
    return NextResponse.json(data);
  } catch (err) {
    // Serve stale cache if upstream hiccups
    if (cache) return NextResponse.json(cache.data);
    return NextResponse.json(
      { error: "upstream_unreachable", message: String(err) },
      { status: 502 }
    );
  }
}
