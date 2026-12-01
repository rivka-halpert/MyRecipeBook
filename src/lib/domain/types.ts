/** Core domain types shared by the UI, the server actions and the data layer. */

export const BUILT_IN_GROUPS = {
  shabbat: "שבת",
  weekday: "יום חול",
} as const;

export type BuiltInGroup = keyof typeof BUILT_IN_GROUPS;

/** A category group is either a built-in key ("shabbat" / "weekday") or a custom Hebrew name. */
export type CategoryGroup = string;

/** private = only its owner sees it (המתכונים שלי); general = everyone (מתכונים כלליים). */
export type Visibility = "private" | "general";

export interface Category {
  id: string;
  /** null = shared category everyone sees (defaults + ones added by an admin). */
  ownerId: string | null;
  name: string;
  groupName: CategoryGroup;
  icon: string;
  isDefault: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface CategoryWithCount extends Category {
  recipeCount: number;
}

export interface Ingredient {
  id?: string;
  name: string;
  quantity: string;
  unit: string;
  sortOrder: number;
}

export interface PreparationStep {
  id?: string;
  description: string;
  sortOrder: number;
}

export interface Recipe {
  id: string;
  ownerId: string | null;
  visibility: Visibility;
  /** Computed for the viewer: the viewer owns this recipe. */
  isMine: boolean;
  title: string;
  description: string;
  imageUrl: string | null;
  preparationTime: number | null;
  cookingTime: number | null;
  servings: number | null;
  notes: string;
  /** Link to the page the recipe was imported from, if any. */
  sourceUrl: string | null;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
  categoryIds: string[];
  ingredients: Ingredient[];
  steps: PreparationStep[];
}

/** Lightweight recipe shape used for cards, lists and client-side search. */
export interface RecipeSummary {
  id: string;
  ownerId: string | null;
  visibility: Visibility;
  isMine: boolean;
  title: string;
  description: string;
  imageUrl: string | null;
  preparationTime: number | null;
  cookingTime: number | null;
  servings: number | null;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
  categoryIds: string[];
  ingredientNames: string[];
}

/** The data needed to create or fully update a recipe. */
export interface RecipeInput {
  title: string;
  description: string;
  imageUrl: string | null;
  preparationTime: number | null;
  cookingTime: number | null;
  servings: number | null;
  notes: string;
  /** Link to the page the recipe was imported from, if any. */
  sourceUrl: string | null;
  visibility: Visibility;
  /** Applied as the viewer's own favorite mark. */
  isFavorite: boolean;
  categoryIds: string[];
  ingredients: Omit<Ingredient, "id" | "sortOrder">[];
  steps: Omit<PreparationStep, "id" | "sortOrder">[];
}

export interface CategoryInput {
  name: string;
  groupName: CategoryGroup;
  icon: string;
}

/** A signed-in person, as the service layer sees them. */
export interface Viewer {
  userId: string;
  name: string;
  email: string;
  isAdmin: boolean;
}

export function groupLabel(group: CategoryGroup): string {
  return group in BUILT_IN_GROUPS ? BUILT_IN_GROUPS[group as BuiltInGroup] : group;
}

/** Built-in groups first (שבת, then יום חול), then custom groups alphabetically. */
export function sortGroups(groups: CategoryGroup[]): CategoryGroup[] {
  const order = (g: string) => (g === "shabbat" ? 0 : g === "weekday" ? 1 : 2);
  return [...new Set(groups)].sort((a, b) => order(a) - order(b) || a.localeCompare(b, "he"));
}

export function totalTime(r: Pick<RecipeSummary, "preparationTime" | "cookingTime">): number | null {
  if (r.preparationTime == null && r.cookingTime == null) return null;
  return (r.preparationTime ?? 0) + (r.cookingTime ?? 0);
}
