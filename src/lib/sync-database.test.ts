import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Runs the sync against a real database built from the migrations: a mocked
// client cannot raise constraint errors or show what a second sync overwrites.
const { db, filesOnDisk, mockParseGalleryUrl, mockGenerateThumbnails } = vi.hoisted(() => {
  // Importing the sync starts its CLI entry point; --help makes it do nothing.
  process.argv = [...process.argv.slice(0, 2), "--help"];
  return {
    db: { file: "" },
    filesOnDisk: new Set<string>(),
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
  thumbnailsExist: async (slug: string, id: string) => filesOnDisk.has(`${slug}/${id}`),
  generateThumbnails: mockGenerateThumbnails,
}));
vi.mock("../../sync/lightroom-authenticated", () => ({
  fetchAuthenticatedCatalog: async () => ({ id: "catalog-1" }),
  fetchAuthenticatedAlbums: async () => ({ resources: [] }),
  fetchAuthenticatedAlbumAssets: async () => [{ id: "p1" }, { id: "p2" }],
  fetchAuthenticatedAsset: async () => null,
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

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  sqlite.exec("DELETE FROM Photo; DELETE FROM Album; DELETE FROM Gallery; DELETE FROM AdobeToken;");
  filesOnDisk.clear();
  mockGenerateThumbnails.mockImplementation(async (_url: string, slug: string, id: string) => {
    filesOnDisk.add(`${slug}/${id}`);
    return {
      thumb: `/photos/${slug}/thumb/${id}.jpg`,
      medium: `/photos/${slug}/medium/${id}.jpg`,
      full: `/photos/${slug}/full/${id}.jpg`,
    };
  });
});

afterAll(() => {
  sqlite.close();
  rmSync(dirname(db.file), { recursive: true, force: true });
});

describe("syncing public galleries", () => {
  beforeEach(() => {
    mockParseGalleryUrl.mockImplementation(async (url: string) => {
      const id = url.split("/").pop();
      return { title: "Kyoto", photos: [{ id: `${id}-1`, url: "https://photos.example.test/1.jpg" }] };
    });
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

describe.each(["public", "private"] as const)("cover of a %s album", (type) => {
  const cover = () => sqlite.prepare("SELECT coverImage, lastSynced FROM Album").get();
  // Clearing lastSynced proves the next sync got as far as saving the album:
  // private syncs only log their errors.
  const storeCover = (path: string | null) =>
    sqlite.prepare("UPDATE Album SET coverImage = ?, lastSynced = NULL").run(path);

  beforeEach(async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("jpeg", { headers: { "content-type": "image/jpeg" } }))
    );
    mockParseGalleryUrl.mockResolvedValue({
      title: "Kyoto",
      photos: ["p1", "p2"].map((id) => ({ id, url: `https://photos.example.test/${id}.jpg` })),
    });
    if (type === "public") {
      addGallery("aaa");
    } else {
      sqlite.exec(`
        INSERT INTO Gallery (id, albumId, albumName, type, updatedAt)
          VALUES ('aaa', 'album-1', 'Kyoto', 'private', CURRENT_TIMESTAMP);
        INSERT INTO AdobeToken (accessToken, expiresAt, updatedAt)
          VALUES ('plain-token', '2999-01-01T00:00:00.000Z', CURRENT_TIMESTAMP);
      `);
    }
    const { runSync } = await import("../../sync/index");
    await runSync("aaa");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stays the one chosen in the admin", async () => {
    const { runSync } = await import("../../sync/index");
    storeCover("/photos/kyoto/medium/p2.jpg");

    await runSync("aaa");

    expect(cover()).toEqual({
      coverImage: "/photos/kyoto/medium/p2.jpg",
      lastSynced: expect.anything(),
    });
  });

  it("survives a sync in which every download fails", async () => {
    const { runSync } = await import("../../sync/index");
    storeCover("/photos/kyoto/medium/p1.jpg");
    filesOnDisk.clear();
    mockGenerateThumbnails.mockResolvedValue(null);

    await runSync("aaa");

    expect(cover()).toEqual({
      coverImage: "/photos/kyoto/medium/p1.jpg",
      lastSynced: expect.anything(),
    });
  });

  // A photo in two albums is stored under the last one synced, and deleting that
  // album deletes its folder.
  it.each([
    ["the same photo in its own folder", "p2", "p2"],
    ["its own copy even if that photo did not sync this time", "unsynced", "unsynced"],
    ["the first photo if the chosen one is gone", "gone", "p1"],
  ])("moves out of another album's folder, to %s", async (_case, chosen, expected) => {
    const { runSync } = await import("../../sync/index");
    filesOnDisk.add("kyoto/unsynced");
    storeCover(`/photos/paris/medium/${chosen}.jpg`);

    await runSync("aaa");

    expect(cover()).toEqual({
      coverImage: `/photos/kyoto/medium/${expected}.jpg`,
      lastSynced: expect.anything(),
    });
  });

  it("stays a picture from outside the photo folders", async () => {
    const { runSync } = await import("../../sync/index");
    storeCover("https://images.example.test/cover.jpg");

    await runSync("aaa");

    expect(cover()).toEqual({
      coverImage: "https://images.example.test/cover.jpg",
      lastSynced: expect.anything(),
    });
  });

  it("is the first photo when none is stored", async () => {
    const { runSync } = await import("../../sync/index");
    storeCover(null);

    await runSync("aaa");

    expect(cover()).toEqual({
      coverImage: "/photos/kyoto/medium/p1.jpg",
      lastSynced: expect.anything(),
    });
  });
});
