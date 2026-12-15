// Runtime data loader for synced albums
// Reads from SQLite database at runtime

import prisma from "./db";
import type { Album, Photo, Chapter } from "./types";
import { PAGINATION } from "./constants";
import type { GeoPhoto } from "./geo-utils";
import {
  transformAlbum,
  transformAlbums,
  transformPhoto,
  transformPhotos,
  transformPhotosWithAlbum,
} from "./transformers";

// Get all albums
export async function getAlbums(): Promise<Album[]> {
  const albums = await prisma.album.findMany({
    orderBy: [{ sortOrder: "asc" }, { lastSynced: "desc" }],
  });

  const transformed = transformAlbums(albums);

  // For albums without cover images, use each album's first photo (one query,
  // `distinct` keeps the first row per album in the requested order).
  const uncovered = transformed.filter((album) => !album.coverImage);
  if (uncovered.length > 0) {
    const firstPhotos = await prisma.photo.findMany({
      where: { albumId: { in: uncovered.map((album) => album.id) } },
      orderBy: [{ albumId: "asc" }, { sortOrder: "asc" }],
      distinct: ["albumId"],
      select: { albumId: true, mediumPath: true },
    });
    const covers = new Map(firstPhotos.map((p) => [p.albumId, p.mediumPath]));
    for (const album of uncovered) {
      album.coverImage = covers.get(album.id) || "";
    }
  }

  return transformed;
}

// Get album by slug
export async function getAlbumBySlug(slug: string): Promise<Album | undefined> {
  const album = await prisma.album.findUnique({
    where: { slug },
  });

  if (!album) return undefined;

  return transformAlbum(album);
}

// Get photos for an album
export async function getPhotosByAlbum(albumId: string): Promise<Photo[]> {
  const photos = await prisma.photo.findMany({
    where: { albumId },
    orderBy: { sortOrder: "asc" },
  });

  return transformPhotos(photos);
}

// Get photo by ID
export async function getPhotoById(id: string): Promise<Photo | undefined> {
  const photo = await prisma.photo.findUnique({
    where: { id },
  });

  if (!photo) return undefined;

  return transformPhoto(photo);
}

// Get chapters for an album
export async function getChaptersByAlbum(albumSlug: string, albumPhotos?: Photo[]): Promise<Chapter[]> {
  const album = await prisma.album.findUnique({
    where: { slug: albumSlug },
    include: {
      chapters: {
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  if (!album || !album.chapters.length) return [];

  // Get all photos for this album
  const photos = albumPhotos ?? await getPhotosByAlbum(album.id);
  const photoMap = new Map(photos.map((p) => [p.id, p]));

  return album.chapters.map((c) => {
    const photoIds = JSON.parse(c.photoIds) as string[];
    const chapterPhotos = photoIds
      .map((pid) => photoMap.get(pid))
      .filter((p): p is Photo => p !== undefined);

    // Determine cover photo: use selected cover or first photo
    const coverPhoto = c.coverPhotoId
      ? photoMap.get(c.coverPhotoId)
      : chapterPhotos[0];

    return {
      id: c.id,
      title: c.title,
      titleFr: c.titleFr || undefined,
      narrative: c.content || "",
      narrativeFr: c.contentFr || undefined,
      photos: chapterPhotos,
      coverPhotoId: c.coverPhotoId || undefined,
      coverPhoto,
      featuredPhotoIds: c.featuredPhotoIds
        ? (JSON.parse(c.featuredPhotoIds) as string[])
        : undefined,
    };
  });
}

// Get featured album
export async function getFeaturedAlbum(): Promise<Album | undefined> {
  const album = await prisma.album.findFirst({
    where: { featured: true },
    orderBy: { lastSynced: "desc" },
  });

  if (album) {
    const transformed = transformAlbum(album);

    // If no cover image, get first photo's medium thumbnail as fallback
    if (!transformed.coverImage) {
      const firstPhoto = await prisma.photo.findFirst({
        where: { albumId: album.id },
        orderBy: { sortOrder: "asc" },
        select: { mediumPath: true },
      });
      transformed.coverImage = firstPhoto?.mediumPath || "";
    }

    return transformed;
  }

  // Fallback to first album
  const albums = await getAlbums();
  return albums[0];
}

// Get all photos (for search, map, etc.)
export async function getAllPhotos(): Promise<Photo[]> {
  const photos = await prisma.photo.findMany({
    include: {
      album: {
        select: { title: true, slug: true },
      },
    },
    orderBy: [{ albumId: "asc" }, { sortOrder: "asc" }],
  });

  return transformPhotosWithAlbum(photos);
}

// Minimal geotagged points (album + coordinates) for the home globe markers
export async function getPhotoGeoPoints(): Promise<GeoPhoto[]> {
  const rows = await prisma.photo.findMany({
    where: { latitude: { not: null }, longitude: { not: null } },
    select: { albumId: true, latitude: true, longitude: true },
  });

  return rows.map((r) => ({
    albumId: r.albumId,
    metadata: { latitude: r.latitude, longitude: r.longitude },
  }));
}

// Search photos
export async function searchPhotos(query: string): Promise<Photo[]> {
  const photos = await prisma.photo.findMany({
    where: {
      OR: [
        { title: { contains: query } },
        { caption: { contains: query } },
        { location: { contains: query } },
        { camera: { contains: query } },
        { lens: { contains: query } },
      ],
    },
    orderBy: { sortOrder: "asc" },
    take: PAGINATION.SEARCH_LIMIT,
  });

  return transformPhotos(photos);
}

// Get journey statistics (countries, cities, photos, date range)
export async function getJourneyStats(): Promise<{
  totalPhotos: number;
  totalAlbums: number;
  countries: string[];
  cities: string[];
  dateRange: { first: string; last: string } | null;
}> {
  const [photoCount, albumCount, photos] = await Promise.all([
    prisma.photo.count(),
    prisma.album.count(),
    prisma.photo.findMany({
      select: {
        location: true,
        city: true,
        date: true,
      },
    }),
  ]);

  // Extract unique countries from location (format: "City, Country" or just "Country")
  const countrySet = new Set<string>();
  const citySet = new Set<string>();
  const dates: Date[] = [];

  for (const p of photos) {
    // Extract country from location
    if (p.location) {
      const parts = p.location.split(",").map((s) => s.trim());
      if (parts.length >= 2) {
        countrySet.add(parts[parts.length - 1]); // Last part is usually country
      } else if (parts.length === 1 && parts[0] !== "Unknown") {
        countrySet.add(parts[0]);
      }
    }

    // Add city
    if (p.city) {
      citySet.add(p.city);
    }

    // Parse date
    if (p.date) {
      const parsed = new Date(p.date);
      if (!isNaN(parsed.getTime())) {
        dates.push(parsed);
      }
    }
  }

  // Sort dates to get range
  dates.sort((a, b) => a.getTime() - b.getTime());
  const dateRange = dates.length > 0
    ? {
        first: dates[0].toLocaleDateString("en-US", { year: "numeric", month: "short" }),
        last: dates[dates.length - 1].toLocaleDateString("en-US", { year: "numeric", month: "short" }),
      }
    : null;

  return {
    totalPhotos: photoCount,
    totalAlbums: albumCount,
    countries: Array.from(countrySet).sort(),
    cities: Array.from(citySet).sort(),
    dateRange,
  };
}

// Get unique gear (cameras and lenses) with photo counts
export async function getGearStats(): Promise<{
  cameras: { name: string; count: number }[];
  lenses: { name: string; count: number }[];
}> {
  const photos = await prisma.photo.findMany({
    select: {
      camera: true,
      lens: true,
    },
  });

  // Count cameras
  const cameraMap = new Map<string, number>();
  for (const p of photos) {
    if (p.camera) {
      cameraMap.set(p.camera, (cameraMap.get(p.camera) || 0) + 1);
    }
  }

  // Count lenses
  const lensMap = new Map<string, number>();
  for (const p of photos) {
    if (p.lens) {
      lensMap.set(p.lens, (lensMap.get(p.lens) || 0) + 1);
    }
  }

  // Sort by count (most used first)
  const cameras = Array.from(cameraMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const lenses = Array.from(lensMap.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  return { cameras, lenses };
}
