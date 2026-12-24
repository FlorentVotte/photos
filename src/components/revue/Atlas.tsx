"use client";

import { useEffect, useState } from "react";
import type { Map as LibreMap } from "maplibre-gl";
import { useLocale } from "@/lib/LocaleContext";
import { ARROW_UP_RIGHT } from "@/lib/constants";
import type { StopPin } from "@/lib/revue";
import BasemapAttribution from "../BasemapAttribution";
import ProtectedImage from "../ProtectedImage";
import s from "./Atlas.module.css";

type Projection = { chapter: number; left: string; top: string };
type Atlas = { src: string; marks: Projection[] };
const width = 1120,
  height = 672;

// Render once per journey. Every locator, including the expanded view, uses the
// very same projection and image. No WebGL contexts stay open while reading.
export function useAtlas(points: StopPin[]) {
  const [atlas, setAtlas] = useState<Atlas | null | undefined>(undefined);
  useEffect(() => {
    if (!points.length) return;
    let cancelled = false;
    let map: LibreMap | undefined;
    let url: string | undefined;
    const container = document.createElement("div");
    container.style.cssText = `position:fixed;left:-200vw;top:0;width:${width}px;height:${height}px;visibility:hidden`;
    container.setAttribute("aria-hidden", "true");
    const release = () => {
      const current = map;
      map = undefined;
      try {
        current?.remove();
      } finally {
        container.remove();
      }
    };
    const fail = () => {
      if (!cancelled) setAtlas(null);
      cancelled = true;
      window.clearTimeout(timeout);
      release();
    };
    const timeout = window.setTimeout(fail, 20000);

    async function render() {
      const lib = await import("maplibre-gl");
      if (cancelled) return;
      lib.setWorkerUrl(`/maplibre-gl-worker.mjs?v=${lib.getVersion()}`);
      const bounds = new lib.LngLatBounds();
      for (const { lng, lat } of points) bounds.extend([lng, lat]);
      document.body.appendChild(container);
      map = new lib.Map({
        container,
        style: "https://tiles.openfreemap.org/styles/positron",
        bounds,
        fitBoundsOptions: { padding: { top: 145, bottom: 120, left: 260, right: 180 }, maxZoom: 12 },
        interactive: false,
        attributionControl: false,
        trackResize: false,
        pixelRatio: 1,
        canvasContextAttributes: { preserveDrawingBuffer: true },
      });
      map.on("error", () => {
        if (map && !map.isStyleLoaded()) fail();
      });
      map.once("idle", () => {
        const current = map;
        if (!current || cancelled) return;
        try {
          const marks = points.map(({ chapter, lng, lat }) => {
            const { x, y } = current.project([lng, lat]);
            return { chapter, left: (x / width) * 100 + "%", top: (y / height) * 100 + "%" };
          });
          current.getCanvas().toBlob((blob) => {
            if (cancelled) return;
            if (!blob) return fail();
            try {
              url = URL.createObjectURL(blob);
            } catch {
              fail();
              return;
            }
            window.clearTimeout(timeout);
            setAtlas({ src: url, marks });
            release();
          });
        } catch {
          fail();
        }
      });
    }
    void render().catch(fail);
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      try {
        release();
      } finally {
        if (url) URL.revokeObjectURL(url);
      }
    };
  }, [points]);
  return atlas;
}

export function AtlasFilter() {
  // Positron water is a mid-tone blue grey. Make that band transparent so
  // open water inherits the paper colour, with roads and land in lavender.
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <defs>
        <filter id="revue-sea" colorInterpolationFilters="sRGB" x="0%" y="0%" width="100%" height="100%">
          <feColorMatrix type="matrix" values="0 0 0 0 .655   0 0 0 0 .671   0 0 0 0 .995   1 0 0 0 0" />
          <feComponentTransfer>
            <feFuncA
              type="table"
              tableValues=".44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .44 .25 0 0 .2 .35 .52 .61 .69 .74 .79"
            />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  );
}

interface Props {
  atlas: Atlas | null | undefined;
  active: number;
  labels: string[];
  select?: (index: number) => void;
}

export function JourneyMap({ atlas, active, labels, select }: Props) {
  const { t } = useLocale();
  if (!atlas)
    return (
      <span className={s.pending}>
        {select
          ? atlas === null
            ? t("revue", "mapUnavailable")
            : t("map", "loadingMap")
          : `${t("revue", "stops")} ${ARROW_UP_RIGHT}`}
      </span>
    );
  const single = labels.length === 1;
  return (
    <span className={s.map}>
      <ProtectedImage src={atlas.src} alt="" className={s.land} loading="eager" />
      {atlas.marks.map(({ chapter, left, top }, index) => {
        const current = chapter === active;
        const style = { left, top };
        if (!select || single)
          return (
            <span
              aria-hidden="true"
              key={index}
              style={style}
              className={`${s.dot} ${!single && current ? s.active : ""}`}
            >
              {!single && current ? chapter + 1 : null}
            </span>
          );
        return (
          <button
            type="button"
            className={s.target}
            key={chapter}
            style={style}
            aria-current={current ? "step" : undefined}
            aria-label={labels[chapter]}
            onClick={() => select(chapter)}
          >
            <span>{chapter + 1}</span>
          </button>
        );
      })}
      {!select && (
        <>
          <span className={s.expand} aria-hidden="true">
            {ARROW_UP_RIGHT}
          </span>
          <span className={s.rights}>© OpenStreetMap</span>
        </>
      )}
    </span>
  );
}

export function AtlasCredits() {
  return (
    <div className={s.credits}>
      <BasemapAttribution />
      <a target="_blank" rel="noopener noreferrer" href="https://openmaptiles.org/">
        © OpenMapTiles
      </a>
    </div>
  );
}
