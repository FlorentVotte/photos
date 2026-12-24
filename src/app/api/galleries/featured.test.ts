import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = { id: string; featured: boolean; [field: string]: unknown };
type Where = Record<string, unknown>;

// An in-memory stand-in for the two tables, so the tests check which albums end
// up featured rather than which queries ran.
const { tables, fakePrisma } = vi.hoisted(() => {
  const tables = { gallery: [] as Row[], album: [] as Row[] };
  const matches = (row: Row, where: Where) =>
    Object.entries(where).every(([field, want]) =>
      want !== null && typeof want === "object" && "not" in want
        ? row[field] !== want.not
        : row[field] === want
    );
  const model = (name: keyof typeof tables) => {
    const find = async ({ where }: { where: Where }) =>
      tables[name].find((row) => matches(row, where)) ?? null;
    return {
      findUnique: find,
      findFirst: find,
      update: async ({ where, data }: { where: Where; data: Partial<Row> }) => {
        const row = await find({ where });
        if (!row) throw new Error(`No ${name} to update`);
        return Object.assign(row, data);
      },
      updateMany: async ({ where, data }: { where: Where; data: Partial<Row> }) => {
        const rows = tables[name].filter((row) => matches(row, where));
        rows.forEach((row) => Object.assign(row, data));
        return { count: rows.length };
      },
    };
  };
  return { tables, fakePrisma: { gallery: model("gallery"), album: model("album") } };
});

vi.mock("@/lib/auth", () => ({ requireAuth: async () => null }));
vi.mock("@/lib/db", () => ({ default: fakePrisma }));

import { NextRequest } from "next/server";
import { PATCH } from "./route";

const omanUrl = "https://lightroom.adobe.com/shares/oman";

describe("PATCH /api/galleries featured flag", () => {
  beforeEach(() => {
    tables.gallery = [
      { id: "g-madeira", albumId: "madeira", url: null, featured: true },
      { id: "g-oman", albumId: null, url: omanUrl, featured: false },
      { id: "g-rome", albumId: "rome", url: null, featured: false },
      { id: "g-unsynced", albumId: "unsynced", url: null, featured: false },
    ];
    tables.album = [
      { id: "madeira", galleryUrl: "private:madeira", featured: true },
      { id: "oman", galleryUrl: omanUrl, featured: false },
      { id: "rome", galleryUrl: "private:rome", featured: false },
    ];
  });

  const setFeatured = async (body: { albumId?: string; url?: string; featured: boolean }) => {
    const response = await PATCH(
      new NextRequest("http://localhost:3000/api/galleries", {
        method: "PATCH",
        body: JSON.stringify(body),
      })
    );
    expect(response.status).toBe(200);
    return tables.album.filter((album) => album.featured).map((album) => album.id);
  };

  it("moves the flag to the newly featured private album", async () => {
    expect(await setFeatured({ albumId: "rome", featured: true })).toEqual(["rome"]);
  });

  it("moves the flag to the newly featured public album", async () => {
    expect(await setFeatured({ url: omanUrl, featured: true })).toEqual(["oman"]);
  });

  it("clears the flag when the featured album is un-featured", async () => {
    expect(await setFeatured({ albumId: "madeira", featured: false })).toEqual([]);
  });

  it("keeps the current featured album when another one is un-featured", async () => {
    expect(await setFeatured({ albumId: "rome", featured: false })).toEqual(["madeira"]);
  });

  it("keeps the current featured album until the new gallery has been synced", async () => {
    expect(await setFeatured({ albumId: "unsynced", featured: true })).toEqual(["madeira"]);
  });
});
