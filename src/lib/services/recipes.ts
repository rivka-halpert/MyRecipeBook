import type {
  Category,
  CategoryInput,
  CategoryWithCount,
  Recipe,
  RecipeInput,
  RecipeSummary,
  Viewer,
  Visibility,
} from "@/lib/domain/types";
import { UserFacingError, type RecipeRepository, type StoredRecipe } from "@/lib/data/repository";

/**
 * Every rule about who sees and changes what lives here, on top of either storage backend:
 *  - "המתכונים שלי" (private): only the owner sees, edits and deletes them.
 *  - "מתכונים כלליים" (general): everyone sees them; only an admin (who entered the admin code) adds,
 *    edits or deletes them.
 *  - Categories: shared ones (defaults / added by an admin) for everyone, plus each user's own.
 *    General recipes may only use shared categories, so every viewer can see where they belong.
 *  - Favorites are per user, for both private and general recipes.
 */
export class RecipeService {
  constructor(
    private repo: RecipeRepository,
    readonly viewer: Viewer,
  ) {}

  private get uid() {
    return this.viewer.userId;
  }

  canSee(r: { ownerId: string | null; visibility: Visibility }): boolean {
    return r.visibility === "general" || r.ownerId === this.uid;
  }

  canEdit(r: { ownerId: string | null; visibility: Visibility }): boolean {
    return r.visibility === "general" ? this.viewer.isAdmin : r.ownerId === this.uid;
  }

  canEditCategory(c: Category): boolean {
    return c.ownerId === null ? this.viewer.isAdmin : c.ownerId === this.uid;
  }

  private requireAdminFor(visibility: Visibility) {
    if (visibility === "general" && !this.viewer.isAdmin) {
      throw new UserFacingError("כדי לשמור במתכונים הכלליים צריך להזין קוד מנהל");
    }
  }

  // ---------- recipes ----------

  async listRecipes(): Promise<RecipeSummary[]> {
    const [recipes, favorites] = await Promise.all([this.repo.listRecipes(this.uid), this.repo.listFavoriteIds(this.uid)]);
    const fav = new Set(favorites);
    return recipes
      .filter((r) => this.canSee(r))
      .map((r) => ({ ...r, isMine: r.ownerId === this.uid, isFavorite: fav.has(r.id) }));
  }

  private async withViewerFields(r: StoredRecipe): Promise<Recipe> {
    const fav = await this.repo.listFavoriteIds(this.uid);
    return { ...r, isMine: r.ownerId === this.uid, isFavorite: fav.includes(r.id) };
  }

  async getRecipe(id: string): Promise<Recipe | null> {
    const r = await this.repo.getRecipe(id);
    if (!r || !this.canSee(r)) return null; // someone else's private recipe looks like "not found"
    return this.withViewerFields(r);
  }

  /** Keeps only categories this recipe may use: shared ones, plus the owner's own for private recipes. */
  private async allowedCategoryIds(ids: string[], visibility: Visibility): Promise<string[]> {
    const cats = await this.repo.listCategories(this.uid);
    const allowed = new Set(
      cats.filter((c) => c.ownerId === null || (visibility === "private" && c.ownerId === this.uid)).map((c) => c.id),
    );
    return [...new Set(ids)].filter((id) => allowed.has(id));
  }

  async createRecipe(input: RecipeInput, opts: { id?: string; createdAt?: string } = {}): Promise<Recipe> {
    this.requireAdminFor(input.visibility);
    const categoryIds = await this.allowedCategoryIds(input.categoryIds, input.visibility);
    const created = await this.repo.createRecipe(
      { ...input, categoryIds },
      { ownerId: this.uid, visibility: input.visibility, ...opts },
    );
    if (input.isFavorite) await this.repo.setFavorite(this.uid, created.id, true);
    return this.withViewerFields(created);
  }

  async updateRecipe(id: string, input: RecipeInput): Promise<{ recipe: Recipe; previousImageUrl: string | null }> {
    const before = await this.repo.getRecipe(id);
    if (!before || !this.canSee(before)) throw new UserFacingError("המתכון לא נמצא. ייתכן שנמחק");
    if (!this.canEdit(before)) throw new UserFacingError("רק מנהל יכול לערוך מתכון כללי");
    // Moving to "general" needs admin; an admin may move their own general recipe back to private.
    this.requireAdminFor(input.visibility);
    if (input.visibility === "private" && before.ownerId !== this.uid) {
      throw new UserFacingError("אפשר להעביר למתכונים שלי רק מתכון שאתם יצרתם. אפשר במקום זה להעתיק אותו");
    }
    const categoryIds = await this.allowedCategoryIds(input.categoryIds, input.visibility);
    const updated = await this.repo.updateRecipe(id, { ...input, categoryIds }, input.visibility);
    await this.repo.setFavorite(this.uid, id, input.isFavorite);
    return { recipe: await this.withViewerFields(updated), previousImageUrl: before.imageUrl };
  }

  async deleteRecipe(id: string): Promise<{ imageUrl: string | null }> {
    const r = await this.repo.getRecipe(id);
    if (!r || !this.canSee(r)) throw new UserFacingError("המתכון לא נמצא");
    if (!this.canEdit(r)) throw new UserFacingError("רק מנהל יכול למחוק מתכון כללי");
    return this.repo.deleteRecipe(id);
  }

  /** Whether any recipe (anyone's) already uses this id – for restoring backups with their ids. */
  async idExists(id: string): Promise<boolean> {
    return (await this.repo.getRecipe(id)) !== null;
  }

  async setFavorite(id: string, isFavorite: boolean): Promise<void> {
    const r = await this.repo.getRecipe(id);
    if (!r || !this.canSee(r)) throw new UserFacingError("המתכון לא נמצא");
    await this.repo.setFavorite(this.uid, id, isFavorite);
  }

  /**
   * Copies a recipe into "המתכונים שלי". Used both to duplicate one's own recipe and to take a personal,
   * editable copy of a general recipe. copyImage duplicates the photo file so each recipe owns its own.
   */
  async copyToMine(id: string, copyImage: (url: string) => Promise<string | null>): Promise<Recipe> {
    const r = await this.getRecipe(id);
    if (!r) throw new UserFacingError("המתכון לא נמצא");
    return this.createRecipe({
      title: r.isMine ? `${r.title} (עותק)` : r.title,
      description: r.description,
      imageUrl: r.imageUrl ? await copyImage(r.imageUrl).catch(() => null) : null,
      preparationTime: r.preparationTime,
      cookingTime: r.cookingTime,
      servings: r.servings,
      notes: r.notes,
      sourceUrl: r.sourceUrl,
      visibility: "private",
      isFavorite: false,
      categoryIds: r.categoryIds,
      ingredients: r.ingredients.map(({ name, quantity, unit }) => ({ name, quantity, unit })),
      steps: r.steps.map(({ description }) => ({ description })),
    });
  }

  // ---------- categories ----------

  async listCategories(): Promise<CategoryWithCount[]> {
    const [cats, recipes] = await Promise.all([this.repo.listCategories(this.uid), this.listRecipes()]);
    // Counts reflect what this viewer can see (their own recipes + general ones).
    const counts = new Map<string, number>();
    for (const r of recipes) for (const c of r.categoryIds) counts.set(c, (counts.get(c) ?? 0) + 1);
    return cats.map((c) => ({ ...c, recipeCount: counts.get(c.id) ?? 0 }));
  }

  async getCategory(id: string): Promise<Category | null> {
    const c = await this.repo.getCategory(id);
    return c && (c.ownerId === null || c.ownerId === this.uid) ? c : null;
  }

  private async assertUniqueName(input: CategoryInput, exceptId?: string) {
    const dup = (await this.repo.listCategories(this.uid)).find(
      (c) => c.groupName === input.groupName && c.name === input.name && c.id !== exceptId,
    );
    if (dup) throw new UserFacingError(`כבר קיימת קטגוריה בשם "${input.name}" בקבוצה הזו`);
  }

  async createCategory(input: CategoryInput, shared: boolean): Promise<Category> {
    if (shared && !this.viewer.isAdmin) throw new UserFacingError("רק מנהל יכול ליצור קטגוריה משותפת");
    await this.assertUniqueName(input);
    return this.repo.createCategory(input, shared ? null : this.uid);
  }

  private async editableCategory(id: string): Promise<Category> {
    const c = await this.getCategory(id);
    if (!c) throw new UserFacingError("הקטגוריה לא נמצאה");
    if (!this.canEditCategory(c)) throw new UserFacingError("רק מנהל יכול לשנות קטגוריה משותפת");
    return c;
  }

  async updateCategory(id: string, input: CategoryInput): Promise<Category> {
    await this.editableCategory(id);
    await this.assertUniqueName(input, id);
    return this.repo.updateCategory(id, input);
  }

  async deleteCategory(id: string): Promise<void> {
    await this.editableCategory(id);
    await this.repo.deleteCategory(id);
  }

  /** Swaps a category with its neighbour in the same group, among the categories this viewer sees. */
  async moveCategory(id: string, direction: "up" | "down"): Promise<void> {
    const cat = await this.editableCategory(id);
    const visible = await this.repo.listCategories(this.uid);
    const siblings = visible.filter((c) => c.groupName === cat.groupName);
    const idx = siblings.findIndex((c) => c.id === id);
    const other = siblings[direction === "up" ? idx - 1 : idx + 1];
    if (!other) return;
    const order = visible.map((c) => c.id);
    const a = order.indexOf(id);
    const b = order.indexOf(other.id);
    [order[a], order[b]] = [order[b], order[a]];
    await this.repo.reorderCategories(order);
  }
}
