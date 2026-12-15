import Header from "@/components/Header";
import { ImageSkeleton, Skeleton } from "@/components/Skeleton";
import s from "@/components/revue/Collection.module.css";

export default function AlbumsLoading() {
  return (
    <div className="relative flex min-h-svh w-full flex-col bg-background-dark">
      <Header />
      <main id="main" tabIndex={-1} aria-busy="true" className={s.collection}>
        <div className={s.collectionHeader} aria-hidden="true">
          <Skeleton className="h-16 w-72 max-w-full" />
          <Skeleton className="h-4 w-60 max-w-full" />
        </div>
        <div className={s.coverGrid} aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <Skeleton className="aspect-[2.47] w-full opacity-60" />
              <ImageSkeleton className="aspect-[432/301] w-full" />
              <Skeleton className="mt-4 h-4 w-2/3" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
