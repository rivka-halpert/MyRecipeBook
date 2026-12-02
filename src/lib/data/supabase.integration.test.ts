/**
 * Integration test against a real Supabase project. Skipped unless RUN_SUPABASE_TESTS=1.
 * Reads SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY from .env.local, creates temporary users with
 * unique emails, and deletes everything it created at the end (users cascade to their data).
 *
 *   RUN_SUPABASE_TESTS=1 npx vitest run src/lib/data/supabase.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import type { RecipeInput } from "@/lib/domain/types";
import { AccountService, toViewer } from "@/lib/services/accounts";
import { RecipeService } from "@/lib/services/recipes";
import { SupabaseRecipeRepository } from "./supabase-repository";
import { SupabaseImageStore } from "./image-store";

const RUN = process.env.RUN_SUPABASE_TESTS === "1";
if (RUN) process.loadEnvFile(".env.local");

const tag = randomUUID().slice(0, 8);
const input = (p: Partial<RecipeInput> = {}): RecipeInput => ({
  title: `בדיקה ${tag}`,
  description: "",
  imageUrl: null,
  preparationTime: 10,
  cookingTime: 20,
  servings: 4,
  notes: "",
  sourceUrl: null,
  visibility: "private",
  isFavorite: false,
  categoryIds: [],
  ingredients: [{ name: "קמח", quantity: "2", unit: "כוסות" }],
  steps: [{ description: "מערבבים" }],
  ...p,
});

describe.skipIf(!RUN)("Supabase backend (live)", () => {
  let repo: SupabaseRecipeRepository;
  let images: SupabaseImageStore;
  let accounts: AccountService;
  let alice: RecipeService;
  let bob: RecipeService;
  let admin: RecipeService;
  const userIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const uploaded: string[] = [];

  beforeAll(async () => {
    process.env.ADMIN_CODE = process.env.ADMIN_CODE || `test-${tag}`;
    repo = new SupabaseRecipeRepository(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
    images = new SupabaseImageStore(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
    accounts = new AccountService(repo);
    const mk = async (name: string) => {
      const u = await accounts.register({ name, email: `itest-${name}-${tag}@example.com`, password: "itest-pass-1" });
      userIds.push(u.id);
      return u;
    };
    const a = await mk("alice");
    const b = await mk("bob");
    const m = await mk("admin");
    await accounts.activateAdmin(m.id, process.env.ADMIN_CODE!);
    alice = new RecipeService(repo, toViewer(a));
    bob = new RecipeService(repo, toViewer(b));
    admin = new RecipeService(repo, toViewer((await repo.getUser(m.id))!));
  }, 60_000);

  afterAll(async () => {
    const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
    // Recipes of these users (private and general), then the users (cascades sessions/favorites/own categories).
    if (userIds.length) {
      await sb.from("recipes").delete().in("owner_id", userIds);
      await sb.from("users").delete().in("id", userIds);
    }
    if (createdCategoryIds.length) await sb.from("categories").delete().in("id", createdCategoryIds);
    for (const url of uploaded) await images.remove(url);
  }, 60_000);

  it("sees the 7 shared default categories", async () => {
    const cats = await alice.listCategories();
    expect(cats.filter((c) => c.ownerId === null && c.isDefault)).toHaveLength(7);
  });

  it("saves a private recipe with categories, ingredients and steps (save_recipe function)", async () => {
    const mains = (await alice.listCategories()).find((c) => c.name === "מנות עיקריות")!.id;
    const lunch = (await alice.listCategories()).find((c) => c.name === "ארוחת צהריים")!.id;
    const r = await alice.createRecipe(input({ categoryIds: [mains, lunch, mains], isFavorite: true }));
    expect(r).toMatchObject({ visibility: "private", isMine: true, isFavorite: true });
    expect(r.categoryIds.sort()).toEqual([mains, lunch].sort());
    expect(r.ingredients.map((i) => i.name)).toEqual(["קמח"]);
    await alice.updateRecipe(r.id, input({ title: `עודכן ${tag}`, categoryIds: [lunch] }));
    expect(await alice.getRecipe(r.id)).toMatchObject({ title: `עודכן ${tag}`, categoryIds: [lunch] });
  });

  it("keeps private recipes private", async () => {
    const r = await alice.createRecipe(input({ title: `סוד ${tag}` }));
    expect(await bob.getRecipe(r.id)).toBeNull();
    expect((await bob.listRecipes()).some((x) => x.id === r.id)).toBe(false);
    await expect(bob.deleteRecipe(r.id)).rejects.toThrow();
  });

  it("general recipes: admin only, visible to all, copyable", async () => {
    await expect(alice.createRecipe(input({ visibility: "general" }))).rejects.toThrow(/קוד מנהל/);
    const g = await admin.createRecipe(input({ title: `כללי ${tag}`, visibility: "general" }));
    expect((await bob.getRecipe(g.id))!.visibility).toBe("general");
    await expect(bob.updateRecipe(g.id, input({ visibility: "general" }))).rejects.toThrow(/רק מנהל/);
    const copy = await bob.copyToMine(g.id, async (u) => u);
    expect(copy).toMatchObject({ visibility: "private", isMine: true });
  });

  it("favorites are per user", async () => {
    const g = await admin.createRecipe(input({ title: `מועדף ${tag}`, visibility: "general" }));
    await alice.setFavorite(g.id, true);
    expect((await alice.getRecipe(g.id))!.isFavorite).toBe(true);
    expect((await bob.getRecipe(g.id))!.isFavorite).toBe(false);
    await alice.setFavorite(g.id, false);
    expect((await alice.getRecipe(g.id))!.isFavorite).toBe(false);
  });

  it("personal and shared categories", async () => {
    const own = await alice.createCategory({ name: `אישית ${tag}`, groupName: "weekday", icon: "soup" }, false);
    createdCategoryIds.push(own.id);
    expect((await bob.listCategories()).some((c) => c.id === own.id)).toBe(false);
    await expect(alice.createCategory({ name: `משותפת ${tag}`, groupName: "weekday", icon: "star" }, true)).rejects.toThrow();
    const shared = await admin.createCategory({ name: `משותפת ${tag}`, groupName: "weekday", icon: "star" }, true);
    createdCategoryIds.push(shared.id);
    expect((await bob.listCategories()).some((c) => c.id === shared.id)).toBe(true);
  });

  it("sessions work end to end", async () => {
    const token = await accounts.startSession(userIds[0]);
    expect((await accounts.viewerForToken(token))!.userId).toBe(userIds[0]);
    await accounts.endSession(token);
    expect(await accounts.viewerForToken(token)).toBeNull();
  });

  it("uploads, copies and removes images in the recipe-images bucket", async () => {
    const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#d9b9b2" } }).webp().toBuffer();
    const url = await images.save(png, "image/webp");
    uploaded.push(url);
    expect(url).toContain("/recipe-images/");
    const res = await fetch(url);
    expect(res.status).toBe(200);
    const copy = await images.copy(url);
    expect(copy).not.toBe(url);
    uploaded.push(copy!);
    expect((await fetch(copy!)).status).toBe(200);
  });
});
