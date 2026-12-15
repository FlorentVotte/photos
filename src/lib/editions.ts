import type { Album, Chapter } from "./types";

export interface Edition {
  album: Album;
  number: number;
  year: string;
}

export function numberedEditions(albums: Album[]): Edition[] {
  return albums.map((album, index) => ({
    album,
    number: albums.length - index,
    year: album.date.match(/\b\d{4}\b/)?.[0] ?? "",
  }));
}

export function chapterPreviewImage(chapter: Chapter): { medium?: string; full?: string } | undefined {
  for (const photo of [chapter.coverPhoto, ...chapter.photos]) {
    const medium = photo?.src.medium.trim() || undefined;
    const full = photo?.src.full.trim() || undefined;
    if (medium || full) return { medium, full };
  }
}
