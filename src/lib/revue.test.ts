import { describe, expect, it } from "vitest";
import type { Chapter, Photo } from "./types";
import { buildReadingOrder, exposure, photoRows, stopPins, dateLabel, coverPreviews } from "./revue";
import { DEFAULT_THEME, THEME_PRESETS } from "./themes";

const photo = (id: string, width = 300, height = 200): Photo => ({
  id,
  albumId: "trip",
  title: id,
  src: { thumb: id, medium: id, full: id },
  metadata: { date: "", width, height },
});
const [a, b, c, d] = ["a", "b", "c", "d"].map((id) => photo(id));
const chapter = (id: string, photos: Photo[]): Chapter => ({ id, title: id, photos });

describe("Revue", () => {
  it("uses the approved palette and keeps alternative themes available", () => {
    expect(DEFAULT_THEME).toBe("revue");
    expect(THEME_PRESETS[DEFAULT_THEME].colors).toMatchObject({
      background: "#151559",
      primary: "#ffb4d7",
    });
    expect(THEME_PRESETS["forest-green"].colors.primary).toBe("#7ba88e");
  });

  it("retains each synced photo once in chapter order and appends the remainder", () => {
    const order = buildReadingOrder(
      [chapter("1", [b, a]), chapter("2", [a, c, photo("stale")])],
      [a, b, c, d],
    );
    expect(order.map((x) => x.photos.map((p) => p.id))).toEqual([["b", "a"], ["c"], ["d"]]);
    expect(order[2].title).toBe("");
    expect(buildReadingOrder([], [a])[0].photos).toEqual([a]);
    expect(buildReadingOrder([], [])).toEqual([]);
  });

  it("preserves authored text, skips empty placeholders and chooses two different preview chapters", () => {
    const story = { ...chapter("words", []), narrativeFr: "Le début" };
    expect(buildReadingOrder([story, chapter("gone", [photo("deleted")])], [])).toEqual([story]);
    expect(coverPreviews(6)).toEqual([1, 4]);
    expect(coverPreviews(1)).toEqual([0]);
    expect(coverPreviews(0)).toEqual([]);
    expect(coverPreviews(2)).toEqual([0, 1]);
  });

  it("uses rows without cropping or dropping unpaired or featured images", () => {
    const p = photo("portrait", 100, 150);
    const items = [p, photo("p2", 150, 200), a, b, c, d];
    const rows = photoRows(items, [b.id]);
    expect(rows.flat()).toEqual(items);
    expect(rows).toContainEqual([b]);
    expect(rows.every((row) => row.length >= 1 && row.length <= 3)).toBe(true);
    expect(photoRows([photo("bad-size", 0, 0)]).flat()).toHaveLength(1);
  });

  it("does not print missing EXIF and localizes the values without doubling units", () => {
    expect(exposure(a.metadata, "fr")).toEqual([]);
    expect(
      exposure(
        { focalLength: "19mm", aperture: "f/4.5", shutterSpeed: "1/2400s", iso: "ISO 320" },
        "fr",
      ).map((v) => v.value),
    ).toEqual(["19 mm", "f/4,5", "1/2400 s", "320"]);
    expect(exposure({ shutter: "1/8", aperture: "5.6" }, "en").map((v) => v.value)).toEqual([
      "f/5.6",
      "1/8 s",
    ]);
    expect(dateLabel("Jul 13, 2026", "fr")).toBe("13 juillet 2026");
    expect(dateLabel("2026-07-13", "en")).toBe("July 13, 2026");
    expect(dateLabel("", "fr")).toBe("");
    expect(dateLabel("July 2026", "fr", "month")).toBe("juillet 2026");
  });

  it("uses valid GPS only, keeping zero coordinates and chapter numbers for the atlas", () => {
    const origin = { ...a, metadata: { date: "", latitude: 0, longitude: 0 } };
    const missing = { ...b, metadata: { date: "", latitude: 95, longitude: NaN } };
    expect(stopPins([chapter("?", [missing]), chapter("ok", [origin])])).toEqual([
      { chapter: 1, lat: 0, lng: 0 },
    ]);
    expect(stopPins([chapter("dry", [c])])).toEqual([]);
  });

  it("keeps all geotagged stops visible for an album without chapters", () => {
    const points = [a, b].map((p, i) => ({ ...p, metadata: { date: "", latitude: i, longitude: i } }));
    expect(stopPins(buildReadingOrder([], points))).toHaveLength(2);
  });
});
