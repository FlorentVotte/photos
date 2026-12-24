import path from "path";

/** Lowercase ASCII slug. Empty when the text has no Latin letter or digit. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Slug for a new album: its public URL and the name of its photo folder.
 *
 * Titles such as "東京" slugify to an empty string, which would store the album
 * in the photos root itself, so those fall back to the album id.
 */
export function albumSlugFor(title: string, albumId: string): string {
  const titleSlug = slugify(title);
  if (titleSlug) return titleSlug;

  const idSlug = slugify(albumId);
  if (!idSlug) {
    throw new Error(`Cannot build an album slug from title "${title}" and id "${albumId}"`);
  }
  return `album-${idSlug}`;
}

/**
 * Folder holding one album's photos, or null when the slug does not name a
 * direct child of the photos root. Callers delete this folder recursively, so
 * an empty slug must never resolve to the root, which holds every album.
 */
export function albumPhotosDir(photosRoot: string, slug: string): string | null {
  const root = path.resolve(photosRoot);
  const dir = path.resolve(root, slug);
  return path.dirname(dir) === root && path.basename(dir) === slug ? dir : null;
}
