import Header from "@/components/Header";
import HomeExperience, { type ChapterPreview } from "@/components/HomeExperience";
import Footer from "@/components/Footer";
import { WebsiteStructuredData } from "@/components/StructuredData";
import { getAlbums, getChaptersByAlbum, getPhotosByAlbum } from "@/lib/synced-data";
import { numberedEditions } from "@/lib/editions";
import { buildReadingOrder, coverPreviews } from "@/lib/revue";
import type { Album } from "@/lib/types";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://photos.votte.eu";

export const dynamic = "force-dynamic";

export default async function Home() {
  let albums: Album[] = [];
  let previews: ChapterPreview[] = [];
  let chapterCount = 0;

  try {
    albums = await getAlbums();
  } catch {
    // The database may be unavailable during a build.
  }

  const editions = numberedEditions(albums);
  const selected = editions
    .filter(({ album }) => album.featured)
    .sort((a, b) => (b.album.lastSynced ?? "").localeCompare(a.album.lastSynced ?? ""))[0];
  const index = selected ? editions.indexOf(selected) : 0;
  const featured = editions[index];
  const previous = editions[index + 1]?.album;
  const recent = editions.filter((edition) => edition !== featured);

  if (featured) {
    try {
      const photos = await getPhotosByAlbum(featured.album.id);
      const chapters = await getChaptersByAlbum(featured.album.slug, photos);
      // Match the corresponding anchor indices after empty and duplicate chapters are removed.
      const order = buildReadingOrder(chapters, photos).filter((chapter) => chapter.id !== "gallery");
      chapterCount = order.length;
      previews = coverPreviews(chapterCount).map((index) => {
        const chapter = order[index];
        const src = (chapter.coverPhoto ?? chapter.photos[0])?.src;
        return {
          number: index + 1,
          title: chapter.title,
          titleFr: chapter.titleFr,
          image: src && { medium: src.medium, full: src.full },
        };
      });
    } catch {
      // The cover and other album links still work if chapter previews are unavailable.
    }
  }

  return (
    <div className="relative flex min-h-svh w-full flex-col">
      <WebsiteStructuredData
        name="Regards Perdus - Photo Portfolio"
        description="Capturing the fleeting moments between departures and arrivals. A visual journey through the world."
        url={SITE_URL}
      />
      <Header />
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
        <HomeExperience
          featured={featured}
          recent={recent}
          previous={previous && { slug: previous.slug, title: previous.title }}
          previews={previews}
          chapterCount={chapterCount}
        />
      </main>
      <Footer />
    </div>
  );
}
