/** Skeleton shown while a page loads its recipes. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">טוען…</span>
      <div className="mb-8 h-10 w-56 animate-pulse rounded-full bg-beige" />
      <div className="grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="card overflow-hidden">
            <div className="aspect-[4/3] animate-pulse bg-beige" />
            <div className="space-y-2 p-5">
              <div className="h-5 w-3/4 animate-pulse rounded-full bg-beige" />
              <div className="h-4 w-1/2 animate-pulse rounded-full bg-beige/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
