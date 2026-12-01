import Link from "next/link";
import type { CategoryWithCount } from "@/lib/domain/types";
import { recipeCountLabel } from "@/lib/format";
import { CARD_TINTS, CategoryIcon } from "./category-icon";

/** Clickable category tile: icon (or the latest recipe photo), name and recipe count. */
export function CategoryCard({
  category,
  coverUrl,
  index = 0,
}: {
  category: CategoryWithCount;
  coverUrl?: string | null;
  index?: number;
}) {
  const tint = CARD_TINTS[index % CARD_TINTS.length];
  return (
    <Link
      href={`/categories/${category.id}`}
      className="card group relative flex animate-fade-up flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lift"
      style={{ animationDelay: `${index * 50}ms` }}
    >
      <div className={`relative grid aspect-[5/3] place-items-center overflow-hidden ${tint}`}>
        {coverUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-optimized upload */}
            <img
              src={coverUrl}
              alt=""
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-90 transition-transform duration-500 group-hover:scale-105"
            />
            <span className="absolute inset-0 bg-gradient-to-t from-ink/35 to-transparent" aria-hidden />
            <span className={`absolute bottom-3 start-3 grid h-11 w-11 place-items-center rounded-full ${tint} shadow-soft`}>
              <CategoryIcon icon={category.icon} className="h-5 w-5" />
            </span>
          </>
        ) : (
          <CategoryIcon
            icon={category.icon}
            className="h-12 w-12 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-110 sm:h-14 sm:w-14"
          />
        )}
      </div>
      <div className="flex items-baseline justify-between gap-2 px-4 py-3.5">
        <h3 className="text-lg font-semibold">{category.name}</h3>
        <span className="shrink-0 text-sm text-ink-soft">{recipeCountLabel(category.recipeCount)}</span>
      </div>
    </Link>
  );
}
