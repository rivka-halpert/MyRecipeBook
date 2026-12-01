import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import type { Category, CategoryInput, RecipeInput, Visibility } from "@/lib/domain/types";
import {
  UserFacingError,
  type RecipeRepository,
  type StoredRecipe,
  type StoredRecipeSummary,
  type UserRecord,
} from "./repository";

type Row = Record<string, unknown>;
type PgError = { code?: string; message: string } | null;

const str = (v: unknown) => (v == null ? "" : String(v));
const strOrNull = (v: unknown) => (v == null ? null : String(v));
const numOrNull = (v: unknown) => (v == null ? null : Number(v));
const visibilityOf = (v: unknown): Visibility => (v === "general" ? "general" : "private");
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function check(error: PgError, context: string) {
  if (!error) return;
  if (error.code === "23505") throw new UserFacingError("כבר קיימת קטגוריה בשם הזה בקבוצה הזו");
  if (error.message?.includes("recipe_not_found")) throw new UserFacingError("המתכון לא נמצא");
  throw new Error(`Supabase ${context} failed: ${error.message}`);
}

/** Ids from the session/cookie layer are uuids; anything else must never reach a query filter string. */
function uuid(id: string): string {
  if (!UUID.test(id)) throw new UserFacingError("מזהה לא תקין");
  return id;
}

function toUser(r: Row): UserRecord {
  return {
    id: str(r.id),
    email: str(r.email),
    name: str(r.name),
    passwordHash: str(r.password_hash),
    adminCodeHash: strOrNull(r.admin_code_hash),
    createdAt: str(r.created_at),
  };
}

function toCategory(r: Row): Category {
  return {
    id: str(r.id),
    ownerId: strOrNull(r.owner_id),
    name: str(r.name),
    groupName: str(r.group_name),
    icon: str(r.icon),
    isDefault: Boolean(r.is_default),
    sortOrder: Number(r.sort_order),
    createdAt: str(r.created_at),
  };
}

function toSummaryBase(r: Row) {
  return {
    id: str(r.id),
    ownerId: strOrNull(r.owner_id),
    visibility: visibilityOf(r.visibility),
    title: str(r.title),
    description: str(r.description),
    imageUrl: strOrNull(r.image_url),
    preparationTime: numOrNull(r.preparation_time),
    cookingTime: numOrNull(r.cooking_time),
    servings: numOrNull(r.servings),
    createdAt: str(r.created_at),
    updatedAt: str(r.updated_at),
  };
}

/** Server-only Supabase implementation. Uses the service-role key, which never reaches the browser. */
export class SupabaseRecipeRepository implements RecipeRepository {
  private sb: SupabaseClient;

  constructor(url: string, serviceRoleKey: string) {
    this.sb = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  // ---------- users & sessions ----------

  async countUsers(): Promise<number> {
    const { count, error } = await this.sb.from("users").select("id", { count: "exact", head: true });
    check(error, "countUsers");
    return count ?? 0;
  }

  async createUser(u: { email: string; name: string; passwordHash: string }): Promise<UserRecord> {
    const { data, error } = await this.sb
      .from("users")
      .insert({ email: u.email, name: u.name, password_hash: u.passwordHash })
      .select("*")
      .single();
    if (error?.code === "23505") throw new UserFacingError("כבר קיים חשבון עם האימייל הזה");
    check(error, "createUser");
    return toUser(data!);
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const { data, error } = await this.sb.from("users").select("*").eq("email", email).maybeSingle();
    check(error, "findUserByEmail");
    return data ? toUser(data) : null;
  }

  async getUser(id: string): Promise<UserRecord | null> {
    if (!UUID.test(id)) return null;
    const { data, error } = await this.sb.from("users").select("*").eq("id", id).maybeSingle();
    check(error, "getUser");
    return data ? toUser(data) : null;
  }

  async setUserAdminCodeHash(userId: string, hash: string | null): Promise<void> {
    const { error } = await this.sb.from("users").update({ admin_code_hash: hash }).eq("id", uuid(userId));
    check(error, "setUserAdminCodeHash");
  }

  async createSession(tokenHash: string, userId: string, expiresAt: string): Promise<void> {
    await this.sb.from("sessions").delete().lt("expires_at", new Date().toISOString()); // housekeeping
    const { error } = await this.sb
      .from("sessions")
      .insert({ token_hash: tokenHash, user_id: uuid(userId), expires_at: expiresAt });
    check(error, "createSession");
  }

  async getSessionUser(tokenHash: string): Promise<UserRecord | null> {
    const { data, error } = await this.sb
      .from("sessions")
      .select("users(*)")
      .eq("token_hash", tokenHash)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    check(error, "getSessionUser");
    const user = (data as Row | null)?.users as Row | undefined;
    return user ? toUser(user) : null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    const { error } = await this.sb.from("sessions").delete().eq("token_hash", tokenHash);
    check(error, "deleteSession");
  }

  async claimUnownedRecipes(userId: string): Promise<number> {
    const { data, error } = await this.sb.rpc("claim_unowned_recipes", { p_user: uuid(userId) });
    check(error, "claimUnownedRecipes");
    return Number(data ?? 0);
  }

  // ---------- categories ----------

  async listCategories(userId: string): Promise<Category[]> {
    const { data, error } = await this.sb
      .from("categories")
      .select("*")
      .or(`owner_id.is.null,owner_id.eq.${uuid(userId)}`)
      .order("sort_order")
      .order("created_at");
    check(error, "listCategories");
    return (data ?? []).map(toCategory);
  }

  async getCategory(id: string): Promise<Category | null> {
    if (!UUID.test(id)) return null;
    const { data, error } = await this.sb.from("categories").select("*").eq("id", id).maybeSingle();
    check(error, "getCategory");
    return data ? toCategory(data) : null;
  }

  async createCategory(input: CategoryInput, ownerId: string | null): Promise<Category> {
    const { data: max } = await this.sb
      .from("categories")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { data, error } = await this.sb
      .from("categories")
      .insert({
        owner_id: ownerId === null ? null : uuid(ownerId),
        name: input.name,
        group_name: input.groupName,
        icon: input.icon,
        sort_order: (max?.sort_order ?? -1) + 1,
      })
      .select("*")
      .single();
    check(error, "createCategory");
    return toCategory(data!);
  }

  async updateCategory(id: string, input: CategoryInput): Promise<Category> {
    const { data, error } = await this.sb
      .from("categories")
      .update({ name: input.name, group_name: input.groupName, icon: input.icon })
      .eq("id", uuid(id))
      .select("*")
      .maybeSingle();
    check(error, "updateCategory");
    if (!data) throw new UserFacingError("הקטגוריה לא נמצאה");
    return toCategory(data);
  }

  async deleteCategory(id: string): Promise<void> {
    // ON DELETE CASCADE removes only the links in recipe_categories; recipes stay.
    const { error } = await this.sb.from("categories").delete().eq("id", uuid(id));
    check(error, "deleteCategory");
  }

  async reorderCategories(orderedIds: string[]): Promise<void> {
    for (const [i, id] of orderedIds.entries()) {
      const { error } = await this.sb.from("categories").update({ sort_order: i }).eq("id", uuid(id));
      check(error, "reorderCategories");
    }
  }

  // ---------- recipes ----------

  async listRecipes(userId: string): Promise<StoredRecipeSummary[]> {
    const { data, error } = await this.sb
      .from("recipes")
      .select(
        "id,owner_id,visibility,title,description,image_url,preparation_time,cooking_time,servings,created_at,updated_at,recipe_categories(category_id),ingredients(name,sort_order)",
      )
      .or(`owner_id.eq.${uuid(userId)},visibility.eq.general`)
      .order("created_at", { ascending: false });
    check(error, "listRecipes");
    return (data ?? []).map((r: Row) => ({
      ...toSummaryBase(r),
      categoryIds: ((r.recipe_categories as Row[]) ?? []).map((l) => str(l.category_id)),
      ingredientNames: ((r.ingredients as Row[]) ?? [])
        .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
        .map((i) => str(i.name)),
    }));
  }

  async getRecipe(id: string): Promise<StoredRecipe | null> {
    if (!UUID.test(id)) return null;
    const { data, error } = await this.sb
      .from("recipes")
      .select("*, recipe_categories(category_id), ingredients(*), preparation_steps(*)")
      .eq("id", id)
      .maybeSingle();
    check(error, "getRecipe");
    if (!data) return null;
    const r = data as Row;
    return {
      ...toSummaryBase(r),
      notes: str(r.notes),
      sourceUrl: strOrNull(r.source_url),
      categoryIds: ((r.recipe_categories as Row[]) ?? []).map((l) => str(l.category_id)),
      ingredients: ((r.ingredients as Row[]) ?? [])
        .map((i) => ({
          id: str(i.id),
          name: str(i.name),
          quantity: str(i.quantity),
          unit: str(i.unit),
          sortOrder: Number(i.sort_order),
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder),
      steps: ((r.preparation_steps as Row[]) ?? [])
        .map((s) => ({ id: str(s.id), description: str(s.description), sortOrder: Number(s.sort_order) }))
        .sort((a, b) => a.sortOrder - b.sortOrder),
    };
  }

  /** Create/update a recipe with its categories, ingredients and steps in one transaction (SQL function). */
  private async save(
    id: string,
    input: RecipeInput,
    extra: { isNew: boolean; ownerId?: string; visibility: Visibility; createdAt?: string },
  ) {
    const { error } = await this.sb.rpc("save_recipe", {
      p_id: id,
      p_data: { ...input, visibility: extra.visibility, ownerId: extra.ownerId ?? null },
      p_is_new: extra.isNew,
      p_created_at: extra.createdAt ?? null,
    });
    check(error, "save_recipe");
    return (await this.getRecipe(id))!;
  }

  createRecipe(input: RecipeInput, opts: { ownerId: string; visibility: Visibility; id?: string; createdAt?: string }) {
    return this.save(opts.id ?? randomUUID(), input, {
      isNew: true,
      ownerId: uuid(opts.ownerId),
      visibility: opts.visibility,
      createdAt: opts.createdAt,
    });
  }

  updateRecipe(id: string, input: RecipeInput, visibility: Visibility) {
    return this.save(uuid(id), input, { isNew: false, visibility });
  }

  async deleteRecipe(id: string): Promise<{ imageUrl: string | null }> {
    const { data, error } = await this.sb.from("recipes").delete().eq("id", uuid(id)).select("image_url").maybeSingle();
    check(error, "deleteRecipe");
    return { imageUrl: strOrNull(data?.image_url) };
  }

  // ---------- favorites ----------

  async listFavoriteIds(userId: string): Promise<string[]> {
    const { data, error } = await this.sb.from("favorites").select("recipe_id").eq("user_id", uuid(userId));
    check(error, "listFavoriteIds");
    return (data ?? []).map((r: Row) => str(r.recipe_id));
  }

  async setFavorite(userId: string, recipeId: string, isFavorite: boolean): Promise<void> {
    const { error } = isFavorite
      ? await this.sb
          .from("favorites")
          .upsert({ user_id: uuid(userId), recipe_id: uuid(recipeId) }, { ignoreDuplicates: true })
      : await this.sb.from("favorites").delete().eq("user_id", uuid(userId)).eq("recipe_id", uuid(recipeId));
    check(error, "setFavorite");
  }
}
