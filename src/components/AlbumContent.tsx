"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useBodyScrollLock, useModalFocus } from "@/hooks";
import { useLocale } from "@/lib/LocaleContext";
import { PLAY_ICON } from "@/lib/constants";
import { chapterPreviewImage } from "@/lib/editions";
import { formatPhotoAccessibleLabel, photoVariant, wideCoverSources } from "@/lib/photo-display";
import {
  aspect,
  buildReadingOrder,
  coverPreviews,
  dateLabel,
  exposure,
  pad,
  photoRows,
  stopPins,
} from "@/lib/revue";
import type { Photo, Album, Chapter } from "@/lib/types";
import ProtectedImage from "./ProtectedImage";
import { AtlasCredits, AtlasFilter, JourneyMap, useAtlas } from "./revue/Atlas";
import s from "./revue/Reader.module.css";

const Lightbox = dynamic(() => import("./Lightbox"), { ssr: false });

interface AlbumContentProps {
  album: Album;
  chapters: Chapter[];
  photos: Photo[];
  nextAlbum?: Album;
  edition: number;
  total: number;
}

export default function AlbumContent({
  album,
  chapters,
  photos,
  nextAlbum,
  edition,
  total,
}: AlbumContentProps) {
  const { t, locale } = useLocale();
  const order = useMemo(() => buildReadingOrder(chapters, photos), [chapters, photos]);
  const sequence = useMemo(() => order.flatMap((item) => item.photos), [order]);
  const photoIndex = useMemo(() => new Map(sequence.map((p, index) => [p.id, index])), [sequence]);
  const offsets = useMemo(() => {
    const starts: number[] = [];
    let count = 0;
    for (const chapter of order) {
      starts.push(count);
      count += chapter.photos.length;
    }
    return starts;
  }, [order]);
  const pins = useMemo(() => stopPins(order), [order]);
  const atlas = useAtlas(pins);
  const labels = order.map(
    (item) =>
      (locale === "fr" && item.titleFr) ||
      item.title ||
      (order.length === 1 ? t("album", "gallery") : t("revue", "untitled")),
  );
  const [active, setActive] = useState(0);
  const [exif, setExif] = useState(false);
  const [panel, setPanel] = useState<"grid" | "map" | null>(null);
  const [viewer, setViewer] = useState<{ index: number; play: boolean } | null>(null);
  const albumRef = useRef<HTMLElement>(null);
  const intro = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const panelFocus = useRef<HTMLButtonElement>(null);
  const panelOpener = useRef<HTMLButtonElement>(null);
  const gridReturn = useRef<{ scrollTop: number } | null>(null);
  const toolbar = useRef<HTMLElement>(null);
  const sides = useRef<(HTMLDivElement | null)[]>([]);
  const sections = useRef<(HTMLElement | null)[]>([]);
  const closePanel = useCallback(() => {
    gridReturn.current = null;
    setPanel(null);
  }, []);
  const closeViewer = useCallback(() => setViewer(null), []);
  const hasImages = sequence.length > 0;
  const cover = album.coverImage?.trim();
  const coverIndex = cover
    ? sequence.findIndex(({ src }) => [src.thumb.trim(), src.medium.trim(), src.full.trim()].includes(cover))
    : -1;
  const heroIndex = coverIndex >= 0 ? coverIndex : sequence.findIndex((p) => photoVariant(p.src, "medium"));
  const heroImage = photoVariant(sequence[heroIndex]?.src, "medium");
  const hero = cover || heroImage?.src;
  const heroSources = cover && coverIndex < 0
    ? wideCoverSources(cover)
    : { medium: heroImage?.sources.medium, full: heroImage?.sources.full };
  const hasSettings = sequence.some((p) => exposure(p.metadata, locale).length);
  const previews = coverPreviews(order.length).filter((i) => order[i].photos.length > 0);
  const photoCount = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;
  const coverCount = `${order.length > 1 ? `${order.length} ${t("revue", "chapters")}, ` : ""}${photoCount(sequence.length)}`;
  const chapterFor = (index: number) =>
    order.findIndex((c, i) => index >= offsets[i] && index < offsets[i] + c.photos.length);
  const openPanel = (kind: "grid" | "map", opener: HTMLButtonElement) => {
    panelOpener.current = opener;
    setPanel(kind);
  };
  const openViewer = (index: number, play = false) => setViewer({ index, play });

  useBodyScrollLock(!!panel || !!viewer);
  useModalFocus({
    isOpen: !!panel && !viewer,
    containerRef: dialog,
    initialFocusRef: panelFocus,
    restoreFocusRef: panelOpener,
    onClose: closePanel,
  });

  useEffect(() => {
    const saved = gridReturn.current;
    if (panel !== "grid" || viewer || !saved) return;
    // The trap focuses the original thumbnail first. Restore the exact
    // offset if native focus scrolling moved a partially visible thumbnail.
    const frame = requestAnimationFrame(() => {
      if (overlay.current) overlay.current.scrollTop = saved.scrollTop;
      gridReturn.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [panel, viewer]);

  useEffect(() => {
    const bar = toolbar.current;
    if (!bar) return;
    const measure = () => {
      const viewport = document.documentElement.clientHeight;
      for (const [index, side] of sides.current.entries()) {
        const section = sections.current[index];
        if (!side || !section) continue;
        const top = bar.offsetHeight + parseFloat(getComputedStyle(section).paddingTop);
        side.dataset.overflow = String(side.offsetHeight + top > viewport);
      }
    };
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    for (const side of sides.current) {
      if (side) observer.observe(side);
    }
    window.addEventListener("resize", measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [order]);

  useEffect(() => {
    const root = albumRef.current;
    const cover = intro.current;
    if (!root || !cover) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let previous = -1;
    const draw = () => {
      frame = 0;
      const span = cover.offsetHeight - (cover.firstElementChild?.clientHeight ?? 0);
      const progress =
        !reduced.matches && span > 0
          ? Math.min(1, Math.max(0, (cover.offsetTop - cover.getBoundingClientRect().top) / span))
          : 0;
      const limit = document.documentElement.scrollHeight - window.innerHeight;
      let current = 0;
      for (let i = 0; i < sections.current.length; i++) {
        const node = sections.current[i];
        if (!node || node.getBoundingClientRect().top > window.innerHeight * 0.42) break;
        current = i;
      }
      if (current !== previous) {
        setActive(current);
        previous = current;
      }
      cover.style.setProperty("--progress", String(progress * progress * (3 - 2 * progress)));
      if (meter.current)
        meter.current.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / (limit || 1)))})`;
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(queue);
    observer.observe(root);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    reduced.addEventListener("change", queue);
    queue();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      reduced.removeEventListener("change", queue);
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const key = `scroll-album-${album.slug}`;
    const save = () => {
      try {
        sessionStorage.setItem(key, String(scrollY));
      } catch {}
    };
    const track = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[href^="/photo/"]')) save();
    };
    const frame = requestAnimationFrame(() => {
      const chapter = location.hash.match(/^#chapter-(\d+)$/);
      if (chapter) {
        const target = sections.current[Number(chapter[1]) - 1];
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "start", behavior: "instant" });
      }
      try {
        const saved = sessionStorage.getItem(key);
        if (saved && !location.hash) window.scrollTo({ top: Number(saved), behavior: "instant" });
        sessionStorage.removeItem(key);
      } catch {
        /* Storage is optional. */
      }
    });
    window.addEventListener("beforeunload", save);
    document.addEventListener("click", track);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("beforeunload", save);
      document.removeEventListener("click", track);
    };
  }, [album.slug]);

  const jump = (index: number) => {
    closePanel();
    requestAnimationFrame(() => {
      const target = index < 0 ? albumRef.current : sections.current[index];
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "start" });
    });
  };

  return (
    <div className={s.reader}>
      <a className={s.skip} href="#main">
        {t("nav", "skipToContent")}
      </a>
      <header className={s.bar} ref={toolbar}>
        <Link href="/" className={s.brand} aria-label={t("nav", "homeLink")}>
          Regards Perdus
        </Link>
        {hasSettings && (
          <button aria-pressed={exif} onClick={() => setExif((value) => !value)}>
            EXIF
          </button>
        )}
        {hasImages && (
          <button aria-haspopup="dialog" onClick={(event) => openPanel("grid", event.currentTarget)}>
            <svg
              aria-hidden="true"
              className={s.icon}
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.25"
            >
              <path d="M2 2h6v6H2zM12 2h6v6h-6zM2 12h6v6H2zM12 12h6v6h-6z" />
            </svg>
            {t("revue", "grid")}
          </button>
        )}
        {(pins.length > 0 || order.length > 1) && (
          <button aria-haspopup="dialog" onClick={(event) => openPanel("map", event.currentTarget)}>
            <svg
              aria-hidden="true"
              className={s.icon}
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeLinejoin="round"
              strokeWidth="1.25"
            >
              <path d={pins.length ? "m2 4 5-2 6 2 5-2v14l-5 2-6-2-5 2zM7 2v14m6-12v14" : "M7 4h11M7 10h11M7 16h11M2 4h2M2 10h2M2 16h2"} />
            </svg>
            {t("revue", pins.length ? "map" : "stopsLabel")}
          </button>
        )}
        {sequence.length > 1 && (
          <button
            className={s.play}
            onClick={() => openViewer(Math.min(offsets[active] ?? 0, sequence.length - 1), true)}
          >
            <span aria-hidden="true">{PLAY_ICON}</span>
            <span className="max-sm:sr-only">{t("revue", "play")}</span>
          </button>
        )}
        <div className={s.progress} ref={meter} />
      </header>
      <AtlasFilter />
      <main id="main" tabIndex={-1} ref={albumRef}>
        <div className={s.intro} ref={intro} data-photo={!!hero}>
          <div className={s.spread}>
            <div className={s.front}>
              <div className={s.meta}>
                <span>
                  {t("revue", "album")} {pad(edition)} / {pad(total)}
                </span>
                <span>
                  {[album.location, dateLabel(album.date, locale, "month")].filter(Boolean).join("　·　")}
                </span>
              </div>
              <h1
                style={
                  { "--letters": Math.min(18, Math.max(album.title.trim().length, 6)) } as CSSProperties
                }
              >
                {album.title}
              </h1>
              <div className={s.read}>
                {order.length > 0 ? (
                  <button onClick={() => jump(0)}>{t("revue", "read")}　↓</button>
                ) : (
                  <p>{t("revue", "empty")}</p>
                )}
                <span className={order.length > 1 ? s.coverCount : undefined}>{coverCount}</span>
                {order.length > 1 && (
                  <button
                    className={s.coverStops}
                    aria-haspopup="dialog"
                    onClick={(event) => openPanel("map", event.currentTarget)}
                  >
                    {coverCount}
                  </button>
                )}
              </div>
              {chapters.length > 0 && previews.length > 0 && (
                <div className={s.previews}>
                  {previews.map((i) => {
                    const picture = photoVariant(chapterPreviewImage(order[i]), "medium");
                    return (
                      <button key={i} onClick={() => jump(i)}>
                        {picture && (
                          <ProtectedImage
                            src={picture.src}
                            sources={picture.sources}
                            alt=""
                            sizes="23vw"
                            className={s.previewPhoto}
                          />
                        )}
                        <span>{pad(i + 1)}　</span>
                        {labels[i]}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            {hero && (
              <button
                type="button"
                className={s.hero}
                disabled={heroIndex < 0}
                onClick={() => openViewer(heroIndex)}
                aria-label={
                  heroIndex >= 0
                    ? formatPhotoAccessibleLabel(sequence[heroIndex], album, heroIndex, locale)
                    : album.title
                }
              >
                <ProtectedImage
                  src={hero}
                  sources={heroSources}
                  alt=""
                  sizes="100vw"
                  loading="eager"
                  fetchPriority="high"
                  className={s.heroPhoto}
                />
              </button>
            )}
          </div>
        </div>
        {(album.subtitle || album.description) && (
          <div className={s.preface}>
            {album.subtitle && <p>{album.subtitle}</p>}
            {album.description && <p>{album.description}</p>}
          </div>
        )}
        {order.map((chapter, index) => {
          const rows = photoRows(chapter.photos, chapter.featuredPhotoIds);
          const description = (locale === "fr" && chapter.narrativeFr) || chapter.narrative;
          const date = chapter.photos.find((p) => p.metadata.date)?.metadata.date;
          const located = pins.some((pin) => pin.chapter === index);
          const last = index === order.length - 1;
          return (
            <section
              className={s.chapter}
              key={index}
              id={`chapter-${index + 1}`}
              ref={(node) => {
                sections.current[index] = node;
              }}
              tabIndex={-1}
              aria-labelledby={`stop-${index}`}
            >
              <div
                className={s.side}
                ref={(node) => {
                  sides.current[index] = node;
                }}
              >
                {order.length > 1 && (
                  <div className={s.folio}>
                    {t("album", "chapter")} {pad(index + 1)} / {pad(order.length)}
                  </div>
                )}
                <h2 id={`stop-${index}`}>{labels[index]}</h2>
                {description && <p className={s.story}>{description}</p>}
                <div className={s.date}>
                  {date && dateLabel(date, locale, "day") + "　/　"}
                  {photoCount(chapter.photos.length)}
                </div>
                {located && (
                  <button
                    className={s.mini}
                    aria-haspopup="dialog"
                    aria-label={`${t("revue", "openMap")} · ${labels[index]}`}
                    onClick={(event) => {
                      setActive(index);
                      openPanel("map", event.currentTarget);
                    }}
                  >
                    <JourneyMap atlas={atlas} active={index} labels={labels} />
                  </button>
                )}
                <button className={s.next} onClick={() => jump(last ? -1 : index + 1)}>
                  {t("revue", last ? "start" : "next")} <span>{last ? "↑" : "↓"}</span>
                </button>
              </div>
              <div className={s.images}>
                {rows.map((row) => {
                  const offset = photoIndex.get(row[0].id)!;
                  return (
                    <div key={offset} className={s.row}>
                      {row.map((pic, i) => {
                        const n = offset + i;
                        const ratio = aspect(pic);
                        const picture = photoVariant(pic.src, "medium");
                        const label = formatPhotoAccessibleLabel(pic, album, n, locale);
                        const values = exif ? exposure(pic.metadata, locale) : [];
                        return (
                          <button
                            key={pic.id}
                            className={s.print}
                            style={{ flex: `${ratio} 1 0%` }}
                            onClick={() => openViewer(n)}
                            aria-haspopup="dialog"
                            aria-label={picture ? undefined : label}
                          >
                            {picture ? (
                              <ProtectedImage
                                src={picture.src}
                                alt={label}
                                sources={{ medium: picture.sources.medium, full: picture.sources.full }}
                                sizes={
                                  row.length === 1
                                    ? "(max-width: 700px) 94vw, 65vw"
                                    : "(max-width: 700px) 60vw, 42vw"
                                }
                                style={{ aspectRatio: String(ratio) }}
                                className={s.image}
                              />
                            ) : (
                              <span className={s.missingPhoto} style={{ aspectRatio: String(ratio) }} />
                            )}
                            <span className={s.legend}>
                              <span>
                                {pad(n + 1)}
                                {!values.length && " / " + pad(sequence.length)}
                              </span>
                              {values.length > 0 && (
                                <span>
                                  {values.map((v) => (v.key === "iso" ? "ISO " : "") + v.value).join("　")}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
        <nav className={s.end}>
          <Link href="/albums">← {t("revue", "allAlbums")}</Link>
          {nextAlbum && nextAlbum.id !== album.id && (
            <Link href={`/album/${nextAlbum.slug}`}>
              {t("album", "nextJourney")}
              <strong>{nextAlbum.title} →</strong>
            </Link>
          )}
        </nav>
      </main>
      {panel && (
        <div
          ref={dialog}
          className={s.overlay}
          role="dialog"
          aria-modal={viewer ? undefined : true}
          aria-labelledby="overlay-title"
          tabIndex={-1}
        >
          <div className={s.panelBar}>
            <h2 id="overlay-title">
              {panel === "grid" ? album.title + " · " + photoCount(sequence.length) : t("revue", "stops")}
            </h2>
            <button ref={panelFocus} onClick={closePanel}>
              {t("lightbox", "close")}　×
            </button>
          </div>
          <div className={s.panelBody} ref={overlay}>
            {panel === "map" ? (
              <div className={pins.length > 0 ? s.atlas : undefined}>
                {pins.length > 0 && (
                  <div>
                    <JourneyMap atlas={atlas} active={active} labels={labels} select={jump} />
                    <AtlasCredits />
                  </div>
                )}
                <div className={s.stops}>
                  {order.map((item, i) => (
                    <button key={i} onClick={() => jump(i)} aria-current={active === i ? "step" : undefined}>
                      <span>{pad(i + 1)}</span>
                      {labels[i]}
                      <span>{photoCount(item.photos.length)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className={s.tiles}>
                {sequence.map((pic, i) => {
                  const picture = photoVariant(pic.src, "thumb");
                  const label = formatPhotoAccessibleLabel(pic, album, i, locale);
                  return (
                    <button
                      key={pic.id}
                      onClick={(event) => {
                        panelFocus.current = event.currentTarget;
                        gridReturn.current = { scrollTop: overlay.current?.scrollTop ?? 0 };
                        openViewer(i);
                      }}
                      aria-haspopup="dialog"
                      aria-label={picture ? undefined : label}
                    >
                      {picture ? <ProtectedImage src={picture.src} alt={label} /> : <span className={s.missingPhoto} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
      {viewer && (
        <Lightbox
          photos={sequence}
          currentIndex={viewer.index}
          autoPlay={viewer.play}
          chapterName={labels[chapterFor(viewer.index)]}
          isOpen
          scrollLockManaged
          onClose={closeViewer}
          onNavigate={(index) => setViewer((v) => v && { ...v, index })}
        />
      )}
    </div>
  );
}
