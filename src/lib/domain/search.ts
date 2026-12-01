import type { Category, RecipeSummary } from "./types";
import { totalTime } from "./types";

export type SortKey = "recent" | "alpha" | "time";
/** all = everything the viewer sees; mine = המתכונים שלי; general = מתכונים כלליים */
export type Scope = "all" | "mine" | "general";

export interface RecipeFilters {
  query?: string;
  scope?: Scope;
  /** Restrict to recipes with at least one category in this group ("shabbat", "weekday", or custom). */
  group?: string | null;
  categoryId?: string | null;
  favoritesOnly?: boolean;
  /** Only recipes created in the last N days. */
  recentDays?: number | null;
  sort?: SortKey;
}

/** Hebrew-friendly normalization: drops niqqud and punctuation like geresh/gershayim, lowercases Latin. */
export function normalizeText(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[֑-ׇ]/g, "")
    .replace(/["'״׳`\-–—_.,()]/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Filters and sorts recipe summaries. Every word of the query must match somewhere in the
 * recipe name, description, ingredient names or category names.
 */
export function searchRecipes(
  recipes: RecipeSummary[],
  categories: Pick<Category, "id" | "name" | "groupName">[],
  filters: RecipeFilters,
  now: Date = new Date(),
): RecipeSummary[] {
  const catById = new Map(categories.map((c) => [c.id, c]));
  const terms = normalizeText(filters.query ?? "")
    .split(" ")
    .filter(Boolean);
  const minDate =
    filters.recentDays != null ? now.getTime() - filters.recentDays * 24 * 60 * 60 * 1000 : null;

  const result = recipes.filter((r) => {
    if (filters.scope === "mine" && !r.isMine) return false;
    if (filters.scope === "general" && r.visibility !== "general") return false;
    if (filters.favoritesOnly && !r.isFavorite) return false;
    if (filters.categoryId && !r.categoryIds.includes(filters.categoryId)) return false;
    if (filters.group && !r.categoryIds.some((id) => catById.get(id)?.groupName === filters.group))
      return false;
    if (minDate != null && new Date(r.createdAt).getTime() < minDate) return false;
    if (terms.length === 0) return true;

    const haystack = normalizeText(
      [
        r.title,
        r.description,
        ...r.ingredientNames,
        ...r.categoryIds.map((id) => catById.get(id)?.name ?? ""),
      ].join(" "),
    );
    return terms.every((t) => haystack.includes(t));
  });

  const sort = filters.sort ?? "recent";
  return result.sort((a, b) => {
    if (sort === "alpha") return a.title.localeCompare(b.title, "he");
    if (sort === "time") {
      const ta = totalTime(a) ?? Number.POSITIVE_INFINITY;
      const tb = totalTime(b) ?? Number.POSITIVE_INFINITY;
      return ta - tb || a.title.localeCompare(b.title, "he");
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}
