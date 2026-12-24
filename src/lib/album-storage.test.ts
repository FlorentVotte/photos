import path from "path";
import { describe, expect, it } from "vitest";
import { albumPhotosDir, albumSlugFor } from "./album-storage";

describe("albumSlugFor", () => {
  it("keeps the title-based slug, so existing album URLs do not change", () => {
    expect(albumSlugFor("Kyoto, Autumn 2023", "abc123")).toBe("kyoto-autumn-2023");
  });

  it.each(["東京", "Москва", "!!!", ""])(
    "falls back to the album id when the title %j has no Latin letter or digit",
    (title) => {
      expect(albumSlugFor(title, "AbC123")).toBe("album-abc123");
    }
  );

  it("refuses to produce an album without any usable identifier", () => {
    expect(() => albumSlugFor("東京", "")).toThrow(/slug/);
  });
});

describe("albumPhotosDir", () => {
  const root = path.resolve("/srv/photos");

  it("returns the album's own folder", () => {
    expect(albumPhotosDir(root, "kyoto")).toBe(path.join(root, "kyoto"));
  });

  it.each(["", ".", "..", "../other", "kyoto/..", "kyoto/thumb", "/etc"])(
    "returns null for %j, which is not a direct child of the photos root",
    (slug) => {
      expect(albumPhotosDir(root, slug)).toBeNull();
    }
  );
});
