export interface Photo {
  id: string;
  author: string;
  w: number;
  h: number;
  /**
   * Direct image URL (e.g. user-uploaded "My Photos").
   * When absent, the photo is rendered via photoUrl(id, w, h).
   */
  src?: string;
}

/** Full-resolution URL for any photo (direct src wins over picsum crop) */
export function slideSrc(photo: Photo, w: number, h: number): string {
  return photo.src ?? photoUrl(photo.id, w, h);
}

export interface Collection {
  id: string;
  name: string;
  subtitle: string;
  photos: Photo[];
  bw?: boolean;
}

export interface Album {
  id: string;
  name: string;
  cover: Photo;
  photos: Photo[];
}

export interface PhotosResponse {
  total: number;
  featured: Photo;
  curated: Collection[];
  albums: Album[];
  fetchedAt: string;
}

/** Full-bleed slideshow resolution (16:9 crop, ideal for TVs) */
export const SLIDE_W = 1920;
export const SLIDE_H = 1080;

/** Build a picsum.photos image URL cropped to w x h */
export function photoUrl(id: string, w: number, h: number): string {
  return `https://picsum.photos/id/${id}/${w}/${h}`;
}

/** Fisher-Yates shuffle (returns a new array) */
export function shuffle<T>(input: T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
