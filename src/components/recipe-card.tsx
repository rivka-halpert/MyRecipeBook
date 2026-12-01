import Link from "next/link";
import type { ReactNode } from "react";
import { Clock, Globe, Users } from "lucide-react";
import type { Category, RecipeSummary } from "@/lib/domain/types";
import { totalTime } from "@/lib/domain/types";
import { formatMinutes } from "@/lib/format";
import { FavoriteButton } from "./favorite-button";
import { RecipeImage } from "./recipe-image";

export function RecipeCard({
  recipe,
  categories,
  index = 0,
}: {
  recipe: RecipeSummary;
  categories: Pick<Category, "id" | "name">[];
  index?: number;
}) {
  const time = totalTime(recipe);
  const cats = categories.filter((c) => recipe.categoryIds.includes(c.id));

  return (
    <article
      className="card group relative flex animate-fade-up flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-lift"
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <div className="relative aspect-[4/3] overflow-hidden">
        <RecipeImage
          src={recipe.imageUrl}
          alt={recipe.title}
          className="h-full w-full transition-transform duration-500 group-hover:scale-[1.04]"
        />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
        <h3 className="text-lg font-semibold leading-snug">
          <Link href={`/recipes/${recipe.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {recipe.title}
          </Link>
        </h3>
        {recipe.description && <p className="line-clamp-2 text-[0.92rem] text-ink-soft">{recipe.description}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-sm text-ink-soft">
          {time != null && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4" aria-hidden />
              {formatMinutes(time)}
            </span>
          )}
          {recipe.servings != null && (
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4" aria-hidden />
              {recipe.servings} מנות
            </span>
          )}
        </div>
        {cats.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="קטגוריות">
            {cats.slice(0, 3).map((c) => (
              <li key={c.id} className="rounded-full bg-sage-light px-2.5 py-0.5 text-xs text-sage-dark">
                {c.name}
              </li>
            ))}
            {cats.length > 3 && (
              <li className="rounded-full bg-beige px-2.5 py-0.5 text-xs text-ink-soft">+{cats.length - 3}</li>
            )}
          </ul>
        )}
      </div>
      {recipe.visibility === "general" && (
        <span className="absolute start-3 top-3 z-10 inline-flex items-center gap-1 rounded-full bg-paper/90 px-2.5 py-1 text-xs font-semibold text-rose-dark shadow-soft backdrop-blur">
          <Globe className="h-3.5 w-3.5" aria-hidden />
          כללי
        </span>
      )}
      <div className="absolute end-3 top-3 z-10">
        <FavoriteButton recipeId={recipe.id} isFavorite={recipe.isFavorite} />
      </div>
    </article>
  );
}

export function RecipeGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-5 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{children}</div>
  );
}
