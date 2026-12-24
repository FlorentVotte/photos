"use client";

import { useEffect, useCallback, useState, useRef } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion, useMotionValue, animate, type PanInfo } from "motion/react";
import { useLocale } from "@/lib/LocaleContext";
import { ARROW_UP_RIGHT, PLAY_ICON } from "@/lib/constants";
import type { Photo } from "@/lib/types";
import { dateLabel, exposure, pad } from "@/lib/revue";
import s from "./revue/Viewer.module.css";
import { useBodyScrollLock, useLightboxKeyboard, useModalFocus, usePinchZoom, useSlideshow } from "@/hooks";
import { resolveProjectedSwipe } from "@/lib/gesture-utils";
import { formatPhotoAccessibleLabel, photoVariant } from "@/lib/photo-display";

/**
 * Apple's "move" spring: critically damped, response 0.4. No overshoot,
 * because nothing here was thrown — it's the default for UI that just needs
 * to get somewhere gracefully.
 */
const SETTLE = { type: "spring", bounce: 0, duration: 0.4 } as const;

/**
 * Apple's "drawer" spring. A little overshoot, earned only because the
 * gesture that triggered it carried momentum.
 */
const THROW = { type: "spring", bounce: 0.2, duration: 0.4 } as const;

/**
 * Exits beat entrances. A spring's settle tail runs well past its perceptual
 * duration, which is right for something arriving and too slow for something
 * being dismissed — so dismissal uses a short tween instead.
 */
const DISMISS = { duration: 0.2, ease: "easeIn" } as const;

/** Fraction of the frame a projected flick must cross to change photo. */
const COMMIT_FRACTION = 0.25;

interface LightboxProps {
  photos: Photo[];
  currentIndex: number;
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (index: number) => void;
  chapterName?: string;
  autoPlay?: boolean;
  scrollLockManaged?: boolean;
  slideshowInterval?: number;
}

function LightboxScrollLock({ isOpen }: { isOpen: boolean }) {
  useBodyScrollLock(isOpen);
  return null;
}

export default function Lightbox({
  photos,
  currentIndex,
  isOpen,
  onClose,
  onNavigate,
  chapterName,
  autoPlay = false,
  scrollLockManaged = false,
  slideshowInterval = 4000,
}: LightboxProps) {
  const { t, locale } = useLocale();
  const [loaded, setLoaded] = useState("");
  const [info, setInfo] = useState(false);
  const dragRef = useRef<HTMLDivElement>(null);
  const lightboxRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // The live horizontal offset. Motion writes to this 1:1 during a drag, and
  // we animate it home afterwards — so drag and animation share one value and
  // there is no seam between them.
  const x = useMotionValue(0);

  const currentPhoto = photos[currentIndex];
  const src = photoVariant(currentPhoto?.src, "full")?.src;
  const isLoading = !!src && loaded !== src;

  const goNext = useCallback(() => {
    if (currentIndex < photos.length - 1) {
      onNavigate(currentIndex + 1);
    } else {
      onNavigate(0);
    }
  }, [currentIndex, photos.length, onNavigate]);

  const goPrev = useCallback(() => {
    if (currentIndex > 0) {
      onNavigate(currentIndex - 1);
    } else {
      onNavigate(photos.length - 1);
    }
  }, [currentIndex, photos.length, onNavigate]);

  useModalFocus({
    isOpen,
    containerRef: lightboxRef,
    initialFocusRef: closeButtonRef,
    onClose,
  });

  const { isPlaying, togglePlay, setIsPlaying } = useSlideshow({
    isActive: isOpen,
    interval: slideshowInterval,
    onNext: goNext,
  });

  useEffect(() => {
    if (isOpen && autoPlay) setIsPlaying(true);
  }, [autoPlay, isOpen, setIsPlaying]);
  const {
    scale,
    position,
    isZoomed,
    isGesturing,
    shouldAnimate,
    transformOrigin,
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
    handleTouchCancel,
  } = usePinchZoom({ resetKey: currentIndex, sizeRef: imageRef });

  const albumView = chapterName !== undefined;
  const handleViewDetails = useCallback(() => {
    if (albumView) setInfo((open) => !open);
    else if (currentPhoto) {
      // Preserve direct navigation from the non-album keyboard shortcut.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = `/photo/${currentPhoto.id}`;
    }
  }, [albumView, currentPhoto]);

  useLightboxKeyboard({
    isActive: isOpen,
    onNext: goNext,
    onPrev: goPrev,
    onClose,
    onToggleSlideshow: togglePlay,
    onViewDetails: handleViewDetails,
  });

  const handleDragEnd = useCallback(
    (_event: PointerEvent | MouseEvent | TouchEvent, info: PanInfo) => {
      const width = dragRef.current?.offsetWidth ?? window.innerWidth;
      const resolution = resolveProjectedSwipe({
        offset: info.offset.x,
        velocity: info.velocity.x,
        commitDistance: width * COMMIT_FRACTION,
      });

      if (resolution === "none") {
        // Hand the finger's exact release velocity to the spring, so the
        // photo keeps moving at the speed it was let go at.
        animate(x, 0, { ...THROW, velocity: info.velocity.x });
        return;
      }

      // Committing: the photo underneath is swapped and drops to opacity 0
      // (see the load crossfade below), so resetting the offset is invisible.
      x.set(0);
      if (resolution === "next") goNext();
      else goPrev();
    },
    [x, goNext, goPrev],
  );

  const photoPosition = t("lightbox", "position")
    .replace("{current}", String(currentIndex + 1))
    .replace("{total}", String(photos.length));
  const imageAlt = currentPhoto
    ? formatPhotoAccessibleLabel(currentPhoto, chapterName, currentIndex, locale)
    : "";
  const canDrag = !isZoomed && !isGesturing;
  const m = currentPhoto?.metadata;
  const details = m ? exposure(m, locale) : [];
  const date = m?.date && dateLabel(m.date, locale);

  return (
    <MotionConfig reducedMotion="user">
      {!scrollLockManaged && <LightboxScrollLock isOpen={isOpen} />}
      <AnimatePresence>
        {isOpen && currentPhoto && (
          <motion.div
            key="lightbox"
            ref={lightboxRef}
            className={s.viewer}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: DISMISS }}
            transition={SETTLE}
            role="dialog"
            aria-modal="true"
            aria-label={t("lightbox", "dialogLabel")}
            tabIndex={-1}
          >
            <div className={s.bar}>
              <span className="truncate">{chapterName || imageAlt}</span>
              {albumView ? (
                <button aria-pressed={info} onClick={handleViewDetails}>
                  <span aria-hidden="true">ⓘ</span> {t("revue", "info")}
                </button>
              ) : (
                <Link href={`/photo/${currentPhoto.id}`}>
                  <span aria-hidden="true">ⓘ</span>
                  <span className="sr-only sm:not-sr-only">{t("lightbox", "viewDetails")}</span>
                </Link>
              )}
              <button ref={closeButtonRef} onClick={onClose}>
                <span className="max-sm:sr-only">{t("lightbox", "close")}</span>
                <span aria-hidden="true" className="text-xl">
                  ×
                </span>
              </button>
            </div>

            <div
              role="status"
              aria-live={isPlaying ? "off" : "polite"}
              aria-atomic="true"
              className="sr-only"
            >
              {photoPosition}
            </div>

            <div className={s.stage}>
              <div
                className={s.picture}
                onClick={(e) => {
                  if (e.target === e.currentTarget) onClose();
                }}
              >
                <motion.div
                  ref={dragRef}
                  className="relative max-w-full h-full max-h-[85dvh] [@media(max-height:500px)]:max-h-[72dvh] flex items-center justify-center touch-none"
                  style={{ x }}
                  drag={canDrag ? "x" : false}
                  dragDirectionLock
                  dragMomentum={false}
                  onDragEnd={handleDragEnd}
                  initial={{ scale: 0.97 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0.97, transition: DISMISS }}
                  transition={SETTLE}
                  onClick={(e) => e.stopPropagation()}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  onTouchCancel={handleTouchCancel}
                >
                  {isLoading && (
                    <p className="absolute inset-0 flex items-center justify-center font-sans text-eyebrow uppercase text-white/70 animate-pulse">
                      {t("lightbox", "loading")}
                    </p>
                  )}
                  {src ? (
                    <motion.img
                      ref={imageRef}
                      key={src}
                      src={src}
                      alt={imageAlt}
                      className="max-w-full h-full max-h-[85dvh] [@media(max-height:500px)]:max-h-[72dvh] object-contain select-none"
                      style={{ transformOrigin }}
                      animate={{
                        scale,
                        x: position.x,
                        y: position.y,
                        opacity: isLoading ? 0 : 1,
                      }}
                      transition={{
                        // No transition while fingers drive the transform — a
                        // spring there would lag behind the pinch.
                        default: shouldAnimate ? SETTLE : { duration: 0 },
                        opacity: { duration: 0.3, ease: "easeOut" },
                      }}
                      onLoad={() => setLoaded(src)}
                      onError={() => setLoaded(src)}
                      onContextMenu={(e) => e.preventDefault()}
                      draggable={false}
                    />
                  ) : (
                    <p role="status">{t("photo", "unavailable")}</p>
                  )}
                </motion.div>
              </div>

              {albumView && info && (
                <aside className={s.info} aria-label={t("photo", "capture")}>
                  <div className={s.eyebrow}>
                    <span>{t("photo", "capture")}</span>
                    <span>{currentPhoto.title}</span>
                  </div>
                  {m.camera && <h2>{m.camera}</h2>}
                  {m.lens && <p>{m.lens}</p>}
                  {details.length > 0 && (
                    <dl className={s.data}>
                      {details.map(({ key, value }) => (
                        <div key={key}>
                          <dt>{t("photo", key)}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <div className={s.eyebrow}>
                    {!!m.width && !!m.height && (
                      <span>
                        {m.width} × {m.height} px
                      </span>
                    )}
                    <span>{date}</span>
                  </div>
                  <Link href={`/photo/${currentPhoto.id}`}>{t("lightbox", "viewDetails")} {ARROW_UP_RIGHT}</Link>
                </aside>
              )}
            </div>

            <div className={s.bar}>
              <div className={s.counter}>
                <span aria-hidden="true">{pad(currentIndex + 1)} / {pad(photos.length)}</span>
                {date && <span className={s.counterDate}>{date}</span>}
              </div>
              {photos.length > 1 && (
                <>
                  <button className={s.play} onClick={togglePlay}>
                    <span aria-hidden="true">{isPlaying ? "Ⅱ" : PLAY_ICON}</span>
                    {isPlaying ? t("lightbox", "pause") : t("revue", "play")}
                  </button>
                  <button onClick={goPrev} aria-label={t("lightbox", "previous")}>
                    ⟵
                  </button>
                  <button onClick={goNext} aria-label={t("lightbox", "next")}>
                    ⟶
                  </button>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
