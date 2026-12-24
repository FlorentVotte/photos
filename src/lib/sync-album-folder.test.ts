import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockParseGalleryUrl, mockGenerateThumbnails } = vi.hoisted(() => ({
  mockPrisma: {
    adobeToken: { findUnique: vi.fn() },
    gallery: { findMany: vi.fn() },
    album: { findUnique: vi.fn(), upsert: vi.fn(), count: vi.fn() },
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

/** Syncs one public gallery titled `title` and reports where its files went. */
async function syncGallery(title: string, storedAlbum: { slug: string } | null) {
  mockPrisma.gallery.findMany.mockResolvedValue([]);
  const { runSync } = await import("../../sync/index");

  mockPrisma.gallery.findMany.mockResolvedValue([
    { id: "g1", type: "public", url: "https://lightroom.adobe.com/shares/AbC123", featured: false },
  ]);
  mockPrisma.album.findUnique.mockResolvedValue(storedAlbum);
  mockParseGalleryUrl.mockResolvedValue({
    title,
    photos: [{ id: "p1", url: "https://photos.example.test/p1.jpg" }],
  });

  await runSync("g1");

  const [, folder] = mockGenerateThumbnails.mock.calls[0];
  const [{ update, create }] = mockPrisma.album.upsert.mock.calls[0];
  return { folder, updatedSlug: update.slug, createdSlug: create.slug };
}

describe("album folder used by the sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "log").mockImplementation(() => {});
    mockGenerateThumbnails.mockResolvedValue(null);
  });

  it("keeps a renamed album in its own folder instead of another album's", async () => {
    // "kyoto" may already belong to another album, whose deletion removes it.
    const result = await syncGallery("Kyoto", { slug: "paris" });

    expect(result.folder).toBe("paris");
    expect(result.updatedSlug).toBe("paris");
  });

  it("gives an album stored without a slug a usable one", async () => {
    const result = await syncGallery("東京", { slug: "" });

    expect(result.folder).toBe("album-abc123");
    expect(result.updatedSlug).toBe("album-abc123");
  });

  it("names a new album after its title", async () => {
    const result = await syncGallery("Kyoto", null);

    expect(result.folder).toBe("kyoto");
    expect(result.createdSlug).toBe("kyoto");
  });
});
