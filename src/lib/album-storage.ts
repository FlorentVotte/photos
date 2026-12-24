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

/**
 * Cover to store after a sync: the stored one, which may have been chosen in
 * the admin, or the album's first photo.
 *
 * A photo in two albums is stored under the last one synced. A cover chosen
 * from it can then sit in the other album's folder, which is deleted with that
 * album, so it is moved to this album's own copy.
 */
export function albumCover(
  stored: string | null | undefined,
  slug: string,
  syncedPaths: string[]
): string {
  const folder = `/photos/${slug}/`;
  if (stored && (stored.startsWith(folder) || !stored.startsWith("/photos/"))) return stored;

  const ownCopy = stored && `${folder}medium/${stored.split("/").pop()}`;
  return syncedPaths.find((path) => path === ownCopy) ?? syncedPaths[0] ?? stored ?? "";
}
