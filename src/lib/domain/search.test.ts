import { describe, expect, it } from "vitest";
import { normalizeText, searchRecipes } from "./search";
import type { RecipeSummary } from "./types";

const categories = [
  { id: "c-salads", name: "סלטים", groupName: "shabbat" },
  { id: "c-mains", name: "מנות עיקריות", groupName: "shabbat" },
  { id: "c-lunch", name: "ארוחת צהריים", groupName: "weekday" },
];

function recipe(p: Partial<RecipeSummary> & { id: string; title: string }): RecipeSummary {
  return {
    ownerId: "me",
    visibility: "private",
    isMine: true,
    description: "",
    imageUrl: null,
    preparationTime: null,
    cookingTime: null,
    servings: null,
    isFavorite: false,
    createdAt: "2026-11-01T10:00:00.000Z",
    updatedAt: "2026-11-01T10:00:00.000Z",
    categoryIds: [],
    ingredientNames: [],
    ...p,
  };
}

const recipes = [
  recipe({
    id: "chicken",
    title: "עוף בתנור עם תפוחי אדמה",
    description: "עוף עסיסי לשבת",
    categoryIds: ["c-mains", "c-lunch"],
    ingredientNames: ["עוף", "תפוחי אדמה", "פפריקה"],
    preparationTime: 15,
    cookingTime: 90,
    isFavorite: true,
    createdAt: "2026-11-28T10:00:00.000Z",
  }),
  recipe({
    id: "salad",
    title: "סלט חצילים",
    description: "סלט מעושן",
    categoryIds: ["c-salads"],
    ingredientNames: ["חצילים", "טחינה", "לימון"],
    preparationTime: 20,
    createdAt: "2026-10-01T10:00:00.000Z",
  }),
  recipe({
    id: "shakshuka",
    title: "שקשוקה",
    categoryIds: ["c-lunch"],
    ingredientNames: ["ביצים", "עגבניות", "פפריקה"],
    preparationTime: 10,
    cookingTime: 15,
    createdAt: "2026-11-20T10:00:00.000Z",
  }),
];

const now = new Date("2026-12-01T00:00:00.000Z");

describe("searchRecipes", () => {
  it("finds by recipe name", () => {
    expect(searchRecipes(recipes, categories, { query: "שקשוקה" }).map((r) => r.id)).toEqual(["shakshuka"]);
  });

  it("finds by ingredient", () => {
    const ids = searchRecipes(recipes, categories, { query: "פפריקה" }).map((r) => r.id);
    expect(ids.sort()).toEqual(["chicken", "shakshuka"]);
  });

  it("finds by description", () => {
    expect(searchRecipes(recipes, categories, { query: "מעושן" }).map((r) => r.id)).toEqual(["salad"]);
  });

  it("finds by category name", () => {
    expect(searchRecipes(recipes, categories, { query: "סלטים" }).map((r) => r.id)).toEqual(["salad"]);
  });

  it("requires every word to match", () => {
    expect(searchRecipes(recipes, categories, { query: "פפריקה ביצים" }).map((r) => r.id)).toEqual(["shakshuka"]);
  });

  it("ignores niqqud and punctuation", () => {
    expect(normalizeText("שַׁקְשׁוּקָה")).toBe("שקשוקה");
    expect(searchRecipes(recipes, categories, { query: "שַׁקְשׁוּקָה" })).toHaveLength(1);
  });

  it("filters by group (שבת / יום חול)", () => {
    expect(searchRecipes(recipes, categories, { group: "shabbat" }).map((r) => r.id).sort()).toEqual([
      "chicken",
      "salad",
    ]);
    expect(searchRecipes(recipes, categories, { group: "weekday" }).map((r) => r.id).sort()).toEqual([
      "chicken",
      "shakshuka",
    ]);
  });

  it("filters by a specific category", () => {
    expect(searchRecipes(recipes, categories, { categoryId: "c-lunch" }).map((r) => r.id).sort()).toEqual([
      "chicken",
      "shakshuka",
    ]);
  });

  it("filters favorites", () => {
    expect(searchRecipes(recipes, categories, { favoritesOnly: true }).map((r) => r.id)).toEqual(["chicken"]);
  });

  it("filters recently added", () => {
    const ids = searchRecipes(recipes, categories, { recentDays: 14 }, now).map((r) => r.id);
    expect(ids).toEqual(["chicken", "shakshuka"]);
  });

  it("sorts alphabetically, by newest, and by total time", () => {
    expect(searchRecipes(recipes, categories, { sort: "alpha" }).map((r) => r.id)).toEqual([
      "salad",
      "chicken",
      "shakshuka",
    ]);
    expect(searchRecipes(recipes, categories, { sort: "recent" }).map((r) => r.id)).toEqual([
      "chicken",
      "shakshuka",
      "salad",
    ]);
    expect(searchRecipes(recipes, categories, { sort: "time" }).map((r) => r.id)).toEqual([
      "salad",
      "shakshuka",
      "chicken",
    ]);
  });

  it("filters by scope: my recipes vs general recipes", () => {
    const general = recipe({ id: "g", title: "חלה", ownerId: "admin", visibility: "general", isMine: false });
    const all = [...recipes, general];
    expect(searchRecipes(all, categories, { scope: "general" }).map((r) => r.id)).toEqual(["g"]);
    expect(searchRecipes(all, categories, { scope: "mine" })).toHaveLength(3);
    expect(searchRecipes(all, categories, { scope: "all" })).toHaveLength(4);
  });

  it("does not mutate its input", () => {
    const copy = [...recipes];
    searchRecipes(recipes, categories, { sort: "alpha" });
    expect(recipes).toEqual(copy);
  });
});
