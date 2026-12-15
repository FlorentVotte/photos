import Header from "@/components/Header";
import { ImageSkeleton, Skeleton } from "@/components/Skeleton";
import s from "@/components/revue/Collection.module.css";

export default function HomeLoading() {
  return (
    <div className="relative flex min-h-svh w-full flex-col bg-background-dark">
      <Header />
      <main id="main" tabIndex={-1} aria-busy="true" className="flex flex-1 flex-col outline-none">
        <div className={s.featured} aria-hidden="true">
          <div className={s.featuredCopy}>
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="my-12 h-[18vw] w-full md:my-16" />
            <Skeleton className="mt-auto h-7 w-48 max-w-full" />
            <div className={s.previewRail}>
              <ImageSkeleton className="aspect-[3/2] w-[27%]" />
              <ImageSkeleton className="aspect-[3/2] w-[27%]" />
            </div>
          </div>
          <ImageSkeleton className="aspect-[5/4] md:aspect-auto" />
        </div>
      </main>
    </div>
  );
}
