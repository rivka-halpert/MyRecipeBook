import type { Category, CategoryInput, Recipe, RecipeInput, RecipeSummary, Visibility } from "@/lib/domain/types";

/** Thrown for "expected" failures that should be shown to the user as-is (in Hebrew). */
export class UserFacingError extends Error {}

export interface ImportResult {
  recipesAdded: number;
  recipesSkipped: number;
  categoriesAdded: number;
}

export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  /** SHA-256 of the ADMIN_CODE this user entered; admin only while it matches the current code. */
  adminCodeHash: string | null;
  createdAt: string;
}

/** Recipe as stored; `isMine` / `isFavorite` are filled in by the service layer for each viewer. */
export type StoredRecipe = Omit<Recipe, "isMine" | "isFavorite">;
export type StoredRecipeSummary = Omit<RecipeSummary, "isMine" | "isFavorite">;

/**
 * Persistence contract, implemented by SQLite (local) and Supabase (hosted). It stores and fetches –
 * who may see or change what is decided once, in src/lib/services/recipes.ts.
 *
 * Recipes and categories are linked many-to-many through recipe_categories, so a recipe is stored
 * once and appears in every category it is linked to.
 */
export interface RecipeRepository {
  // ---------- users & sessions ----------
  countUsers(): Promise<number>;
  createUser(user: { email: string; name: string; passwordHash: string }): Promise<UserRecord>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  getUser(id: string): Promise<UserRecord | null>;
  setUserAdminCodeHash(userId: string, hash: string | null): Promise<void>;
  createSession(tokenHash: string, userId: string, expiresAt: string): Promise<void>;
  /** The user behind a non-expired session, or null. */
  getSessionUser(tokenHash: string): Promise<UserRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
  /** Gives recipes created before accounts existed (no owner) to this user, with their favorite marks. */
  claimUnownedRecipes(userId: string): Promise<number>;

  // ---------- categories ----------
  /** Shared categories (owner null) plus the user's own. */
  listCategories(userId: string): Promise<Category[]>;
  getCategory(id: string): Promise<Category | null>;
  /** ownerId null = shared category. */
  createCategory(input: CategoryInput, ownerId: string | null): Promise<Category>;
  updateCategory(id: string, input: CategoryInput): Promise<Category>;
  /** Removes the category and its links only. Recipes are never deleted. */
  deleteCategory(id: string): Promise<void>;
  /** Persists the order of the given category ids (0..n-1). */
  reorderCategories(orderedIds: string[]): Promise<void>;

  // ---------- recipes ----------
  /** The user's own recipes plus all general recipes. */
  listRecipes(userId: string): Promise<StoredRecipeSummary[]>;
  getRecipe(id: string): Promise<StoredRecipe | null>;
  createRecipe(
    input: RecipeInput,
    opts: { ownerId: string; visibility: Visibility; id?: string; createdAt?: string },
  ): Promise<StoredRecipe>;
  updateRecipe(id: string, input: RecipeInput, visibility: Visibility): Promise<StoredRecipe>;
  deleteRecipe(id: string): Promise<{ imageUrl: string | null }>;

  // ---------- favorites (per user) ----------
  listFavoriteIds(userId: string): Promise<string[]>;
  setFavorite(userId: string, recipeId: string, isFavorite: boolean): Promise<void>;
}
