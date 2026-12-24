import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Runs the sync against a real database built from the migrations: the bug was
// a foreign key error, which a mocked client cannot raise.
const { db, mockParseGalleryUrl, mockGenerateThumbnails } = vi.hoisted(() => {
  // Importing the sync starts its CLI entry point; --help makes it do nothing.
  process.argv = [...process.argv.slice(0, 2), "--help"];
  return {
    db: { file: "" },
    mockParseGalleryUrl: vi.fn(),
    mockGenerateThumbnails: vi.fn(),
  };
});

vi.mock("@prisma/adapter-better-sqlite3", async (importOriginal) => {
  const original = await importOriginal<typeof import("@prisma/adapter-better-sqlite3")>();
  return {
    PrismaBetterSqlite3: class extends original.PrismaBetterSqlite3 {
      constructor() {
        super({ url: db.file });
      }
    },
  };
});
vi.mock("../../sync/lightroom-parser", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  parseGalleryUrl: mockParseGalleryUrl,
}));
vi.mock("../../sync/thumbnail", () => ({
  thumbnailsExist: async () => false,
  generateThumbnails: mockGenerateThumbnails,
}));

const migrationsDir = join(process.cwd(), "prisma", "migrations");
const share = (id: string) => `https://lightroom.adobe.com/shares/${id}`;

let sqlite: Database.Database;

function createDatabase() {
  db.file = join(mkdtempSync(join(tmpdir(), "photobook-sync-")), "test.db");
  sqlite = new Database(db.file);
  for (const entry of readdirSync(migrationsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    sqlite.exec(readFileSync(join(migrationsDir, entry.name, "migration.sql"), "utf8"));
  }
}
createDatabase();

const addGallery = (id: string) =>
  sqlite
    .prepare("INSERT INTO Gallery (id, url, type, updatedAt) VALUES (?, ?, 'public', CURRENT_TIMESTAMP)")
    .run(id, share(id));
const albums = () =>
  sqlite.prepare("SELECT id, slug, title, photoCount, coverImage, galleryId FROM Album ORDER BY id").all();
const photos = () => sqlite.prepare("SELECT id, albumId, thumbPath FROM Photo ORDER BY id").all();

describe("syncing public galleries", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    sqlite.exec("DELETE FROM Photo; DELETE FROM Album; DELETE FROM Gallery;");
    mockGenerateThumbnails.mockImplementation(async (_url: string, slug: string, id: string) => ({
      thumb: `/photos/${slug}/thumb/${id}.jpg`,
      medium: `/photos/${slug}/medium/${id}.jpg`,
      full: `/photos/${slug}/full/${id}.jpg`,
    }));
    mockParseGalleryUrl.mockImplementation(async (url: string) => {
      const id = url.split("/").pop();
      return { title: "Kyoto", photos: [{ id: `${id}-1`, url: "https://photos.example.test/1.jpg" }] };
    });
  });

  afterAll(() => {
    sqlite.close();
    rmSync(dirname(db.file), { recursive: true, force: true });
  });

  it("stores a newly added gallery and its photos, and can sync it again", async () => {
    const { runSync } = await import("../../sync/index");
    addGallery("aaa");

    for (let run = 0; run < 2; run += 1) {
      await runSync("aaa");

      expect(albums()).toEqual([
        {
          id: "aaa",
          slug: "kyoto",
          title: "Kyoto",
          photoCount: 1,
          coverImage: "/photos/kyoto/medium/aaa-1.jpg",
          galleryId: "aaa",
        },
      ]);
      expect(photos()).toEqual([
        { id: "aaa-1", albumId: "aaa", thumbPath: "/photos/kyoto/thumb/aaa-1.jpg" },
      ]);
    }
  });

  it("gives a new gallery its own folder when another album has the same title", async () => {
    const { runSync } = await import("../../sync/index");
    addGallery("aaa");
    addGallery("bbb");

    await runSync();

    expect(albums()).toMatchObject([
      { id: "aaa", slug: "kyoto", photoCount: 1 },
      { id: "bbb", slug: "kyoto-bbb", photoCount: 1 },
    ]);
    expect(photos()).toMatchObject([
      { id: "aaa-1", thumbPath: "/photos/kyoto/thumb/aaa-1.jpg" },
      { id: "bbb-1", thumbPath: "/photos/kyoto-bbb/thumb/bbb-1.jpg" },
    ]);
  });
});
