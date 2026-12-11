import type { Photo } from "./photo";

/** Metadata for one user-uploaded photo (server: my-photo-store) */
export interface MyPhotoMeta {
  id: string;
  name: string;
  w: number;
  h: number;
  bytes: number;
  mime: string;
  addedAt: string;
}

export interface MyPhotosResponse {
  count: number;
  photos: MyPhotoMeta[];
}

/** URL of a stored variant: full-size display image or grid thumbnail */
export function myPhotoSrc(id: string, kind: "raw" | "thumb" = "raw"): string {
  return `/api/my-photos/${id}/${kind}`;
}

/** "IMG_2041.jpg" -> "IMG_2041" */
function prettyName(name: string): string {
  return name.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[_-]+/g, " ").trim() || "My photo";
}

/** Map stored metadata to the shared Photo shape used by the slideshow */
export function myPhotoToPhoto(m: MyPhotoMeta): Photo {
  return {
    id: `mine-${m.id}`,
    author: prettyName(m.name),
    w: m.w || 16,
    h: m.h || 9,
    src: myPhotoSrc(m.id, "raw"),
  };
}

export function myPhotosToPhotos(list: MyPhotoMeta[]): Photo[] {
  return list.map(myPhotoToPhoto);
}

/** Latest N stored photos, newest first */
export async function fetchMyPhotos(): Promise<MyPhotosResponse> {
  const res = await fetch("/api/my-photos", { cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as MyPhotosResponse;
}
