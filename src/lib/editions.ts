import type { Album } from "./types";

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
