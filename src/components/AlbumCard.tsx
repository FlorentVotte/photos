"use client";

import Link from "next/link";
import { useId } from "react";
import { ARROW_UP_RIGHT } from "@/lib/constants";
import type { Edition } from "@/lib/editions";
import { useLocale } from "@/lib/LocaleContext";
import { wideCoverSources } from "@/lib/photo-display";
import { dateLabel, pad } from "@/lib/revue";
import ProtectedImage from "./ProtectedImage";
import s from "./revue/Collection.module.css";

export default function AlbumCard({
  edition,
  colorIndex,
  heading = "h2",
  list = false,
}: {
  edition: Edition;
  colorIndex: number;
  heading?: "h2" | "h3";
  list?: boolean;
}) {
  const { album, number } = edition;
  const { locale, t } = useLocale();
  const id = useId();
  const Heading = heading;
  const longestWord = Math.max(...album.title.split(/\s+/).map((word) => word.length));
  const size = longestWord > 11 ? "small" : album.title.length > 6 ? "medium" : "large";

  return (
    <li className={s.card} data-color={colorIndex % 3}>
      <Link
        href={`/album/${album.slug}`}
        className={list ? s.listEntry : s.coverEntry}
        aria-labelledby={id}
      >
        <div className={s.coverBand}>
          <div className={s.coverMeta}>
            <strong>N° {pad(number)}</strong>
            <span>{dateLabel(album.date, locale, "month") || t("albums", "undated")}</span>
          </div>
          <Heading id={id} className={s.coverTitle} data-size={size}>{album.title}</Heading>
        </div>
        {!list && (
          <div className={s.cardImage}>
            {album.coverImage ? (
              <ProtectedImage
                src={album.coverImage}
                sources={wideCoverSources(album.coverImage)}
                sizes="(min-width: 62rem) 31vw, (min-width: 36rem) 47vw, 94vw"
                alt=""
                loading="lazy"
              />
            ) : <span>{t("albums", "coverUnavailable")}</span>}
          </div>
        )}
        <div className={s.coverCaption}>
          <span>{album.location}</span>
          <strong>{t("albums", "openAlbum")} <span aria-hidden="true">{ARROW_UP_RIGHT}</span></strong>
        </div>
      </Link>
    </li>
  );
}
