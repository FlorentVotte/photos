import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockParseGalleryUrl, mockGenerateThumbnails } = vi.hoisted(() => ({
  mockPrisma: {
    adobeToken: { findUnique: vi.fn() },
    gallery: { findMany: vi.fn(), findUnique: vi.fn() },
    album: { findUnique: vi.fn(), upsert: vi.fn(), update: vi.fn(), count: vi.fn() },
    photo: { count: vi.fn() },
    $disconnect: vi.fn(),
  },
  mockParseGalleryUrl: vi.fn(),
  mockGenerateThumbnails: vi.fn(),
}));

vi.mock("@prisma/client", () => ({
  PrismaClient: class {
    constructor() {
      return mockPrisma;
    }
  },
}));
vi.mock("@prisma/adapter-better-sqlite3", () => ({ PrismaBetterSqlite3: class {} }));
vi.mock("../../sync/lightroom-parser", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  parseGalleryUrl: mockParseGalleryUrl,
}));
vi.mock("../../sync/thumbnail", () => ({
  thumbnailsExist: async () => false,
  generateThumbnails: mockGenerateThumbnails,
}));
vi.mock("../../sync/lightroom-authenticated", () => ({
  fetchAuthenticatedCatalog: async () => ({ id: "catalog-1" }),
  fetchAuthenticatedAlbums: async () => ({ resources: [] }),
  fetchAuthenticatedAlbumAssets: async () => [{ id: "p1" }],
}));

const galleries = {
  public: { id: "g1", type: "public", url: "https://lightroom.adobe.com/shares/AbC123" },
  private: { id: "g1", type: "private", albumId: "AbC123" },
};

/** Syncs one gallery titled `title` and reports where its files went. */
async function syncGallery(
  type: keyof typeof galleries,
  title: string,
  storedAlbum: { slug: string } | null
) {
  // Importing the sync also starts its CLI entry point: give it nothing to do.
  mockPrisma.gallery.findMany.mockResolvedValue([]);
  const { runSync } = await import("../../sync/index");

  mockPrisma.gallery.findMany.mockResolvedValue([
    { ...galleries[type], albumName: title, featured: false },
  ]);
  mockPrisma.album.findUnique.mockResolvedValue(storedAlbum);
  mockPrisma.adobeToken.findUnique.mockResolvedValue({
    accessToken: "plain-token",
    expiresAt: new Date(Date.now() + 60_000),
  });
  mockParseGalleryUrl.mockResolvedValue({
    title,
    photos: [{ id: "p1", url: "https://photos.example.test/p1.jpg" }],
  });

  await runSync("g1");

  const [, folder] = mockGenerateThumbnails.mock.calls[0];
  const [{ update, create }] = mockPrisma.album.upsert.mock.lastCall!;
  return { folder, updatedSlug: update.slug, createdSlug: create.slug };
}

describe.each(["public", "private"] as const)("photo folder of a %s album", (type) => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("jpeg", { headers: { "content-type": "image/jpeg" } }))
    );
    mockGenerateThumbnails.mockResolvedValue(null);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("keeps a renamed album in its own folder instead of another album's", async () => {
    // "kyoto" may already belong to another album, whose deletion removes it.
    const result = await syncGallery(type, "Kyoto", { slug: "paris" });

    expect(result.folder).toBe("paris");
    expect(result.updatedSlug).toBe("paris");
  });

  it("gives an album stored without a slug a usable one", async () => {
    const result = await syncGallery(type, "東京", { slug: "" });

    expect(result.folder).toBe("album-abc123");
    expect(result.updatedSlug).toBe("album-abc123");
  });

  it("does not repair a missing slug with a title another album may own", async () => {
    // Slugs are unique: claiming "kyoto" here would abort every later sync.
    const result = await syncGallery(type, "Kyoto", { slug: "" });

    expect(result.folder).toBe("album-abc123");
    expect(result.updatedSlug).toBe("album-abc123");
  });

  it("names a new album after its title", async () => {
    const result = await syncGallery(type, "Kyoto", null);

    expect(result.folder).toBe("kyoto");
    expect(result.createdSlug).toBe("kyoto");
  });
});
