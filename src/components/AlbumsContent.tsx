"use client";

import { useState } from "react";
import AlbumCard from "./AlbumCard";
import { numberedEditions } from "@/lib/editions";
import { useLocale } from "@/lib/LocaleContext";
import type { Album } from "@/lib/types";
import s from "./revue/Collection.module.css";

export default function AlbumsContent({ albums }: { albums: Album[] }) {
  const { t } = useLocale();
  const [year, setYear] = useState<string | null>(null);
  const [list, setList] = useState(false);
  const editions = numberedEditions(albums);
  const years = [...new Set(editions.map((edition) => edition.year))].sort().reverse();
  const filtered = year === null ? editions : editions.filter((edition) => edition.year === year);

  return (
    <main id="main" tabIndex={-1} className={s.collection}>
      <header className={s.collectionHeader}>
        <div className={s.collectionTitle}>
          <h1>{t("albums", "title")}</h1>
          <span aria-label={`${albums.length} ${t("albums", "albumCount")}`}>
            ({albums.length})
          </span>
        </div>
        {albums.length > 0 && (
          <>
            <div className={s.yearFilter} role="group" aria-label={t("albums", "yearFilter")}>
              <button type="button" aria-pressed={year === null} onClick={() => setYear(null)}>
                {t("albums", "allYears")}
              </button>
              {years.map((option) => (
                <button key={option} type="button" aria-pressed={year === option} onClick={() => setYear(option)}>
                  {option || t("albums", "undated")}
                </button>
              ))}
            </div>
            <div className={s.viewModes} role="group" aria-label={t("albums", "viewMode")}>
              <button type="button" aria-pressed={!list} onClick={() => setList(false)}>{t("albums", "covers")}</button>
              <button type="button" aria-pressed={list} onClick={() => setList(true)}>{t("albums", "list")}</button>
            </div>
          </>
        )}
      </header>

      {albums.length ? (
        <>
          <p role="status" className="sr-only">{filtered.length} {t("albums", "albumCount")}</p>
          <ul className={list ? s.editionList : s.coverGrid}>
            {filtered.map((edition) => (
              <AlbumCard
                key={edition.album.id}
                edition={edition}
                colorIndex={editions.length - edition.number}
                list={list}
              />
            ))}
          </ul>
        </>
      ) : <p>{t("albums", "noAlbums")}</p>}
    </main>
  );
}
