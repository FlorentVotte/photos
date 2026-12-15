import type { Album, Chapter } from "./types";
import { photoVariant, type PhotoSources } from "./photo-display";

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

export function chapterPreviewImage(chapter: Chapter): PhotoSources | undefined {
  for (const photo of [chapter.coverPhoto, ...chapter.photos]) {
    const image = photoVariant(photo?.src, "medium");
    if (image) {
      const { thumb, medium, full } = image.sources;
      return medium || full ? { medium, full } : { thumb };
    }
  }
}
