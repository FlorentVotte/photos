"use client";

import Link from "next/link";
import { ARROW_UP_RIGHT } from "@/lib/constants";
import { useLocale } from "@/lib/LocaleContext";
import type { Edition } from "@/lib/editions";
import AlbumCard from "./AlbumCard";
import s from "./revue/Collection.module.css";

export default function HomeContent({ editions }: { editions: Edition[] }) {
  const { t } = useLocale();
  if (!editions.length) return null;

  return (
    <section className={s.recent} aria-labelledby="more-albums">
      <header className={s.recentHeader}>
        <h2 id="more-albums">{t("home", "moreJourneys")}</h2>
        <Link href="/albums">{t("revue", "allAlbums")} <span aria-hidden="true">{ARROW_UP_RIGHT}</span></Link>
      </header>
      <ul className={s.coverGrid}>
        {editions.map((edition) => (
          <AlbumCard
            key={edition.album.id}
            edition={edition}
            colorIndex={editions.length + 1 - edition.number}
            heading="h3"
          />
        ))}
      </ul>
    </section>
  );
}
