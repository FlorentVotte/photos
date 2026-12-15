import { describe, expect, it } from "vitest";
import {
  coverSources,
  formatPhotoAccessibleLabel,
  formatPhotoLocation,
  formatPhotoMetadataDescription,
  formatPhotoShareText,
  photoVariant,
  wideCoverSources,
} from "./photo-display";

describe("formatPhotoAccessibleLabel", () => {
  const album = { title: "A Quiet Coast" };

  it("prefers a caption over a descriptive title", () => {
    expect(
      formatPhotoAccessibleLabel(
        { title: "Morning light", caption: "A fisherman at dawn" },
        album,
        6,
        "en"
      )
    ).toBe("A fisherman at dawn");
  });

  it("uses a descriptive title before a filename-like title", () => {
    expect(
      formatPhotoAccessibleLabel({ title: "Morning light" }, album, 6, "en")
    ).toBe("Morning light");
  });

  it("uses an album-aware localized fallback for camera filenames", () => {
    expect(
      formatPhotoAccessibleLabel({ title: "DSCF0678.RAF" }, album, 6, "en")
    ).toBe("A Quiet Coast — Photo 7");
    expect(
      formatPhotoAccessibleLabel({ title: "IMG_0678.jpg" }, album, 6, "fr")
    ).toBe("A Quiet Coast — Photo 7");
  });
});

describe("photo sharing and metadata copy", () => {
  it("uses the cleaned location when one is available", () => {
    const photo = {
      caption: undefined,
      metadata: { city: " Paris ", locationDetail: "Unknown", location: "France" },
    };

    expect(formatPhotoLocation(photo)).toBe("Paris, France");
    expect(formatPhotoShareText(photo, "Morning light")).toBe(
      "Morning light - Paris, France"
    );
    expect(formatPhotoMetadataDescription(photo, "Morning light")).toBe(
      "Photo from Paris, France"
    );
  });

  it("omits a location suffix instead of rendering undefined", () => {
    const photo = { caption: undefined, metadata: {} };

    expect(formatPhotoLocation(photo)).toBe("");
    expect(formatPhotoShareText(photo, "Morning light")).toBe("Morning light");
    expect(formatPhotoMetadataDescription(photo, "Morning light")).toBe(
      "Morning light"
    );
  });
});

describe("coverSources", () => {
  it("derives thumb and full from a synced medium path", () => {
    expect(coverSources("/photos/kyoto/medium/abc.jpg")).toEqual({
      thumb: "/photos/kyoto/thumb/abc.jpg",
      medium: "/photos/kyoto/medium/abc.jpg",
      full: "/photos/kyoto/full/abc.jpg",
    });
  });

  it("returns only medium for external or unexpected URLs", () => {
    expect(coverSources("https://example.com/medium/x.jpg")).toEqual({
      medium: "https://example.com/medium/x.jpg",
    });
    expect(coverSources("/other/cover.jpg")).toEqual({ medium: "/other/cover.jpg" });
  });
});

describe("wideCoverSources", () => {
  it("drops the square thumb", () => {
    expect(wideCoverSources("/photos/kyoto/medium/abc.jpg")).toEqual({
      medium: "/photos/kyoto/medium/abc.jpg",
      full: "/photos/kyoto/full/abc.jpg",
    });
    expect(wideCoverSources("/x.jpg")).toEqual({ medium: "/x.jpg" });
  });
});

describe("photoVariant", () => {
  it("uses the requested variant first and keeps valid responsive paths", () => {
    const paths = { thumb: "/thumb.jpg", medium: " /medium.jpg ", full: "/full.jpg" };
    expect(photoVariant(paths, "thumb")?.src).toBe("/thumb.jpg");
    expect(photoVariant(paths, "medium")).toEqual({
      src: "/medium.jpg",
      sources: { ...paths, medium: "/medium.jpg" },
    });
    expect(photoVariant(paths, "full")?.src).toBe("/full.jpg");
  });

  it("uses a full-only photo in the grid and a thumb-only photo in the viewer", () => {
    expect(photoVariant({ thumb: "", medium: " ", full: "/full.jpg" }, "thumb")?.src).toBe("/full.jpg");
    expect(photoVariant({ thumb: "/thumb.jpg", medium: "", full: " " }, "full")?.src).toBe("/thumb.jpg");
    expect(photoVariant({ thumb: "/thumb.jpg", full: "/full.jpg" }, "medium")?.src).toBe("/full.jpg");
  });

  it("keeps blanks and missing paths out of src and responsive variants", () => {
    expect(photoVariant({ thumb: "", medium: " ", full: "" }, "medium")).toBeUndefined();
    expect(photoVariant(undefined, "full")).toBeUndefined();
    expect(photoVariant({ thumb: "", full: "/full.jpg" }, "thumb")?.sources).toEqual({ full: "/full.jpg" });
  });
});
