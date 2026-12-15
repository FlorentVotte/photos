import { ImageSkeleton, Skeleton } from "@/components/Skeleton";

export default function AlbumLoading() {
  return (
    <main id="main" tabIndex={-1} aria-busy="true" className="min-h-svh bg-background-dark">
      <div className="flex h-16 items-center justify-between border-b border-surface-border px-[3.3vw]">
        <Skeleton className="h-6 w-40" /><Skeleton className="h-4 w-28" />
      </div>
      <div className="grid min-h-[calc(100svh-4rem)] grid-rows-[44%_1fr] md:grid-cols-[55%_1fr] md:grid-rows-1">
        <div className="flex flex-col justify-around p-[3.3vw]">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-[15svh] w-5/6" />
          <Skeleton className="h-6 w-44" />
        </div>
        <ImageSkeleton className="h-full w-full" />
      </div>
    </main>
  );
}
