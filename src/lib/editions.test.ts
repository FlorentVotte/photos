import { createElement } from "react";
import { createRequire } from "node:module";
import { jsx } from "react/jsx-runtime";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import AlbumsContent from "@/components/AlbumsContent";
import HomeExperience from "@/components/HomeExperience";
import { LocaleProvider } from "./LocaleContext";
import { numberedEditions } from "./editions";
import type { Album, Photo } from "./types";

const { renderToStaticMarkup }: { renderToStaticMarkup(node: ReactNode): string } =
  createRequire(import.meta.url)("react-dom/server");

function album(id: string, date = "", title = id): Album {
  return { id, slug: id, date, title, location: "", coverImage: "", photoCount: 0 };
}

describe("Revue editions", () => {
  it("numbers albums in editorial order and preserves those numbers when filtered", () => {
    const editions = numberedEditions([
      album("first", "July 2026"),
      album("second", "November 2025"),
      album("third", "2025-03-10"),
      album("undated"),
    ]);

    expect(editions.map(({ number }) => number)).toEqual([4, 3, 2, 1]);
    expect(editions.filter((edition) => edition.year === "2025").map(({ number }) => number))
      .toEqual([3, 2]);
    expect(editions.at(-1)).toMatchObject({ album: { id: "undated" }, year: "" });
    expect(numberedEditions([])).toEqual([]);
  });

  it("renders a long title in full and gives a missing cover an accessible fallback", () => {
    const title = "Quelque part entre les montagnes et la mer";
    const markup = renderToStaticMarkup(jsx(LocaleProvider, {
      initialLocale: "fr",
      children: createElement(AlbumsContent, { albums: [album("long", "", title)] }),
    }));

    expect(markup).toContain(title);
    expect(markup).toContain('href="/album/long"');
    expect(markup).toContain("Couverture indisponible");
    expect(markup).not.toContain("<img");
  });

  it("shows a cover story's photo total without an empty chapter count", () => {
    const markup = renderToStaticMarkup(jsx(LocaleProvider, {
      initialLocale: "fr",
      children: createElement(HomeExperience, {
        featured: { album: { ...album("first"), photoCount: 1 }, number: 1, year: "" },
        recent: [],
        previews: [],
        chapterCount: 0,
      }),
    }));

    expect(markup).toContain("1 photo");
    expect(markup).not.toContain("0 chapitres");
  });

  it("uses the first usable chapter photo when the selected cover is missing its display files", async () => {
    const { chapterPreviewImage } = await import("./editions");
    const picture = (id: string, medium: string, full: string): Photo => ({
      id, title: id, src: { thumb: "", medium, full }, metadata: { date: "" }, albumId: "first",
    });
    const chapter = {
      id: "stop",
      title: "Stop",
      coverPhoto: picture("cover", "", "  "),
      photos: [picture("broken", "", ""), picture("available", "", "/full.jpg")],
    };

    expect(chapterPreviewImage(chapter)).toEqual({ medium: undefined, full: "/full.jpg" });
    expect(chapterPreviewImage({ ...chapter, coverPhoto: picture("valid", "/medium.jpg", "") }))
      .toEqual({ medium: "/medium.jpg", full: undefined });
    expect(chapterPreviewImage({ ...chapter, photos: [] })).toBeUndefined();
    const thumbOnly = { ...picture("thumb", "", ""), src: { thumb: "/thumb.jpg", medium: "", full: "" } };
    expect(chapterPreviewImage({ ...chapter, photos: [thumbOnly] })).toEqual({ thumb: "/thumb.jpg" });
  });

  it("uses full-only and thumb-only teasers and omits a teaser without a source", () => {
    const markup = renderToStaticMarkup(jsx(LocaleProvider, {
      initialLocale: "fr",
      children: createElement(HomeExperience, {
        featured: { album: album("first"), number: 1, year: "" },
        recent: [],
        previews: [
          { number: 1, title: "Stop", image: { medium: "", full: "/full.jpg" } },
          { number: 2, title: "Other stop", image: { medium: "", full: "" } },
          { number: 3, title: "Last stop", image: { thumb: "/thumb.jpg" } },
        ],
        chapterCount: 3,
      }),
    }));

    expect(markup.match(/<img[^>]*>/g)).toHaveLength(2);
    expect(markup).toContain('src="/full.jpg"');
    expect(markup).toContain('src="/thumb.jpg"');
    expect(markup).toContain('href="/album/first#chapter-2"');
  });

  it("names the filter and view controls and exposes their initial state", () => {
    const markup = renderToStaticMarkup(jsx(LocaleProvider, {
      initialLocale: "fr",
      children: createElement(AlbumsContent, { albums: [album("first", "July 2026")] }),
    }));

    expect(markup).toMatch(/<button[^>]* aria-pressed="true"[^>]*>Toutes les années<\/button>/);
    expect(markup).toMatch(/<button[^>]* aria-pressed="false"[^>]*>2026<\/button>/);
    expect(markup).toMatch(/<button[^>]* aria-pressed="true"[^>]*>Couvertures<\/button>/);
    expect(markup).toMatch(/<button[^>]* aria-pressed="false"[^>]*>Liste<\/button>/);
  });
});
