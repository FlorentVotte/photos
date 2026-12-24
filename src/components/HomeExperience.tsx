"use client";

import Link from "next/link";
import HomeContent from "./HomeContent";
import ProtectedImage from "./ProtectedImage";
import { ARROW_UP_RIGHT } from "@/lib/constants";
import { useLocale } from "@/lib/LocaleContext";
import type { Edition } from "@/lib/editions";
import type { Album } from "@/lib/types";
import { photoVariant, wideCoverSources, type PhotoSources } from "@/lib/photo-display";
import { dateLabel, pad } from "@/lib/revue";
import s from "./revue/Collection.module.css";

export interface ChapterPreview {
  number: number;
  title: string;
  titleFr?: string;
  image?: PhotoSources;
}

interface HomeExperienceProps {
  featured?: Edition;
  recent: Edition[];
  previous?: Pick<Album, "slug" | "title">;
  previews: ChapterPreview[];
  chapterCount: number;
}

export default function HomeExperience({ featured, recent, previous, previews, chapterCount }: HomeExperienceProps) {
  const { t, locale } = useLocale();
  if (!featured) {
    return (
      <section className={s.recent}>
        <h1 className={s.emptyTitle}>Regards Perdus</h1>
        <p>{t("albums", "noAlbums")}</p>
      </section>
    );
  }

  const { album, number } = featured;
  const href = `/album/${album.slug}`;
  return (
    <>
      <section className={s.featured} aria-labelledby="featured-title">
        <div className={s.featuredCopy}>
          <div className={s.featuredMeta}>
            <span>{t("revue", "album")} {pad(number)} / {pad(recent.length + 1)}</span>
            <span>{album.location}</span>
            {album.date && <span>{dateLabel(album.date, locale, "month")}</span>}
          </div>

          <h1 id="featured-title" className={s.featuredTitle} data-long={album.title.length > 7 || undefined}>
            {album.title}
          </h1>

          <div className={s.featuredAction}>
            <Link href={href}>{t("home", "visitJourney")} <span aria-hidden="true">{ARROW_UP_RIGHT}</span></Link>
            <p>
              {chapterCount > 0 && <>{chapterCount} {t("revue", chapterCount === 1 ? "chapter" : "chapters")}, </>}
              {album.photoCount} {t("albums", album.photoCount === 1 ? "onePhoto" : "photoCount")}
            </p>
          </div>

          {(previews.length > 0 || previous) && (
            <div className={s.previewRail}>
              {previews.map(({ number, title, titleFr, image }) => {
                const picture = photoVariant(image, "medium");
                return (
                  <Link key={number} href={`${href}#chapter-${number}`} scroll={false} className={s.preview}>
                    {picture && (
                      <ProtectedImage
                        src={picture.src}
                        sources={picture.sources}
                        sizes="(min-width: 48rem) 15vw, 42vw"
                        alt=""
                      />
                    )}
                    <span>{pad(number)} &nbsp; {(locale === "fr" ? titleFr : title) || title || titleFr || t("album", "gallery")}</span>
                  </Link>
                );
              })}
              {previous && (
                <Link href={`/album/${previous.slug}`} className={s.previous}>
                  <span>{t("home", "previousJourney")}</span>
                  <strong>{previous.title} <span aria-hidden="true">→</span></strong>
                </Link>
              )}
            </div>
          )}
        </div>
        <div className={s.featuredImage}>
          {album.coverImage ? (
            <ProtectedImage
              src={album.coverImage}
              sources={wideCoverSources(album.coverImage)}
              sizes="(min-width: 48rem) 42vw, 100vw"
              loading="eager"
              fetchPriority="high"
              alt=""
            />
          ) : <span>{t("albums", "coverUnavailable")}</span>}
        </div>
      </section>
      <HomeContent editions={recent} />
    </>
  );
}
