import type { Chapter, Photo } from "./types";
import type { Locale } from "./translations";

export const pad = (value: number) => String(value).padStart(2, "0");

export function buildReadingOrder(chapters: Chapter[], photos: Photo[]): Chapter[] {
  const remaining = new Map(photos.map((photo) => [photo.id, photo]));
  const order: Chapter[] = [];
  for (const chapter of chapters) {
    const items: Photo[] = [];
    for (const { id } of chapter.photos) {
      const current = remaining.get(id);
      if (current) {
        items.push(current);
        remaining.delete(id);
      }
    }
    if (items.length || chapter.narrative || chapter.narrativeFr) {
      order.push({ ...chapter, photos: items });
    }
  }
  if (remaining.size) order.push({ id: "gallery", title: "", photos: [...remaining.values()] });
  return order;
}

export function coverPreviews(count: number) {
  if (count < 2) return count ? [0] : [];
  return count < 4 ? [0, count - 1] : [1, count - 2];
}

export function aspect({ metadata: { width, height } }: Photo) {
  return width && height && width > 0 && height > 0 ? width / height : 1.5;
}

// Pair portraits, allow a third on narrow rows, and give selected shots a full spread.
export function photoRows(photos: Photo[], featured: string[] = []) {
  const large = new Set(featured);
  const rows: Photo[][] = [];
  let row: Photo[] = [];
  let sum = 0;
  for (const photo of photos) {
    if (large.has(photo.id) || aspect(photo) >= 1.9) {
      if (row.length) rows.push(row);
      rows.push([photo]);
      row = [];
      sum = 0;
      continue;
    }
    row.push(photo);
    sum += aspect(photo);
    if (row.length === 3 || (sum >= 1.3 && row.length === 2)) {
      rows.push(row);
      row = [];
      sum = 0;
    }
  }
  if (row.length) rows.push(row);
  return rows;
}

type Settings = Partial<Photo["metadata"]>;

export function exposure(m: Settings, locale: Locale) {
  const number = (value: string) => (locale === "fr" ? value.replace(".", ",") : value.replace(",", "."));
  const focal = m.focalLength?.replace(/\s*mm$/i, "").trim();
  const aperture = m.aperture?.replace(/^f\s*\/?/i, "").trim();
  const shutter = (m.shutterSpeed || m.shutter)?.replace(/\s*s$/i, "").trim();
  const iso = m.iso?.replace(/^iso\s*/i, "").trim();
  return [
    { key: "focal", value: focal ? number(focal) + " mm" : "" },
    { key: "aperture", value: aperture ? "f/" + number(aperture) : "" },
    { key: "shutter", value: shutter ? number(shutter) + " s" : "" },
    { key: "iso", value: iso || "" },
  ].filter((item) => item.value);
}

export function dateLabel(raw: string, locale: Locale, format: "day" | "month" | "full" = "full") {
  const input = raw.trim();
  if (!input || /^\d{4}$/.test(input)) return input;
  // Synced display dates include both Lightroom's ISO dates and English month names.
  const iso = input.match(/^(\d{4}-\d{2}-\d{2})/);
  const day = new Date((iso?.[1] ?? input) + (iso ? "T00:00:00Z" : " UTC"));
  if (Number.isNaN(day.getTime())) return raw;
  return day.toLocaleDateString(locale, {
    timeZone: "UTC",
    month: "long",
    day: format === "month" ? undefined : "numeric",
    year: format === "day" ? undefined : "numeric",
  });
}

export interface StopPin {
  chapter: number;
  lat: number;
  lng: number;
}

export function stopPins(order: Chapter[]): StopPin[] {
  return order.flatMap((item, chapter) => {
    const points: StopPin[] = [];
    for (const { metadata: m } of item.photos) {
      const lat = m.latitude ?? m.gps?.lat;
      const lng = m.longitude ?? m.gps?.lng;
      if (lat != null && lng != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        points.push({ chapter, lat, lng });
      }
    }
    // A single chapter has no other stops to give it geographic context.
    if (order.length === 1 || points.length < 2) return points;
    // Keep the marker on an actual photograph near the middle of the chapter.
    const mean = points.reduce(
      (v, p) => ({
        lat: v.lat + p.lat / points.length,
        lng: v.lng + p.lng / points.length,
      }),
      { lat: 0, lng: 0 },
    );
    const distance = (p: StopPin) => (p.lat - mean.lat) ** 2 + (p.lng - mean.lng) ** 2;
    return [points.reduce((best, p) => (distance(p) < distance(best) ? p : best))];
  });
}
