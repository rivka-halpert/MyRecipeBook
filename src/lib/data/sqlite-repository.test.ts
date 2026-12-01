import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SqliteRecipeRepository } from "./sqlite-repository";
import { recipeInputSchema } from "@/lib/domain/schemas";
import type { RecipeInput, Viewer } from "@/lib/domain/types";
import { exportBackup, importBackup } from "./backup";
import type { ImageStore } from "./image-store";
import { AccountService, toViewer } from "@/lib/services/accounts";
import { RecipeService } from "@/lib/services/recipes";

function input(p: Partial<RecipeInput> = {}): RecipeInput {
  return {
    title: "עוף בתנור",
    description: "",
    imageUrl: null,
    preparationTime: 15,
    cookingTime: 60,
    servings: 4,
    notes: "",
    sourceUrl: null,
    visibility: "private",
    isFavorite: false,
    categoryIds: [],
    ingredients: [
      { name: "עוף", quantity: "1", unit: "יחידה" },
      { name: "פפריקה", quantity: "2", unit: "כפות" },
    ],
    steps: [{ description: "לתבל" }, { description: "לאפות" }],
    ...p,
  };
}

const noImages: ImageStore = {
  save: async () => "/api/images/new.webp",
  remove: async () => {},
  copy: async (url) => `${url}#copy`,
};

let repo: SqliteRecipeRepository;
let accounts: AccountService;
let alice: RecipeService; // regular user
let bob: RecipeService; // another regular user
let admin: RecipeService; // user who entered the admin code

async function signUp(name: string, email: string): Promise<Viewer> {
  const u = await accounts.register({ name, email, password: "secret-pass" });
  return toViewer((await repo.getUser(u.id))!);
}

async function asService(v: Viewer) {
  return new RecipeService(repo, toViewer((await repo.getUser(v.userId))!));
}

async function catId(svc: RecipeService, name: string) {
  const c = (await svc.listCategories()).find((x) => x.name === name);
  if (!c) throw new Error(`missing category ${name}`);
  return c.id;
}

beforeEach(async () => {
  process.env.ADMIN_CODE = "chef-1234";
  delete process.env.SIGNUP_CODE;
  repo = new SqliteRecipeRepository(":memory:");
  accounts = new AccountService(repo);
  alice = await asService(await signUp("אליס", "alice@example.com"));
  bob = await asService(await signUp("בוב", "bob@example.com"));
  const a = await signUp("מנהלת", "admin@example.com");
  await accounts.activateAdmin(a.userId, "chef-1234");
  admin = await asService(a);
});
afterEach(() => repo.close());

describe("default categories", () => {
  it("seeds the 4 שבת and 3 יום חול shared categories once", async () => {
    const cats = await alice.listCategories();
    expect(cats.every((c) => c.ownerId === null)).toBe(true);
    expect(cats.filter((c) => c.groupName === "shabbat").map((c) => c.name)).toEqual([
      "סלטים",
      "מנות עיקריות",
      "תוספות",
      "מנה אחרונה",
    ]);
    expect(cats.filter((c) => c.groupName === "weekday").map((c) => c.name)).toEqual([
      "ארוחת בוקר",
      "ארוחת צהריים",
      "ארוחת ערב",
    ]);
  });
});

describe("many-to-many recipe ↔ categories", () => {
  it("1. a recipe can belong to multiple categories, across שבת and יום חול", async () => {
    const mains = await catId(alice, "מנות עיקריות");
    const lunch = await catId(alice, "ארוחת צהריים");
    const r = await alice.createRecipe(input({ categoryIds: [mains, lunch] }));
    expect(r.categoryIds.sort()).toEqual([mains, lunch].sort());
  });

  it("2. the same recipe appears in every assigned category, with correct counts", async () => {
    const mains = await catId(alice, "מנות עיקריות");
    const lunch = await catId(alice, "ארוחת צהריים");
    const r = await alice.createRecipe(input({ categoryIds: [mains, lunch] }));
    const all = await alice.listRecipes();
    expect(all.filter((x) => x.categoryIds.includes(mains)).map((x) => x.id)).toEqual([r.id]);
    expect(all.filter((x) => x.categoryIds.includes(lunch)).map((x) => x.id)).toEqual([r.id]);
    const cats = await alice.listCategories();
    expect(cats.find((c) => c.id === mains)!.recipeCount).toBe(1);
    expect(cats.find((c) => c.id === lunch)!.recipeCount).toBe(1);
    expect(cats.find((c) => c.name === "סלטים")!.recipeCount).toBe(0);
  });

  it("3. assigning several categories creates exactly one recipe record and no duplicate links", async () => {
    const mains = await catId(alice, "מנות עיקריות");
    const lunch = await catId(alice, "ארוחת צהריים");
    const dinner = await catId(alice, "ארוחת ערב");
    const parsed = recipeInputSchema.parse({ ...input(), categoryIds: [mains, lunch, dinner, mains, lunch] });
    await alice.createRecipe(parsed);
    await alice.createRecipe(input({ title: "שני", categoryIds: [mains, mains] }));
    const all = await alice.listRecipes();
    expect(all).toHaveLength(2);
    expect(all.find((r) => r.title === "עוף בתנור")!.categoryIds).toHaveLength(3);
    expect(all.find((r) => r.title === "שני")!.categoryIds).toEqual([mains]);
  });

  it("4. removing one category from a recipe keeps it in the others", async () => {
    const mains = await catId(alice, "מנות עיקריות");
    const lunch = await catId(alice, "ארוחת צהריים");
    const r = await alice.createRecipe(input({ categoryIds: [mains, lunch] }));
    await alice.updateRecipe(r.id, input({ categoryIds: [lunch] }));
    expect((await alice.getRecipe(r.id))!.categoryIds).toEqual([lunch]);
    expect(await alice.listRecipes()).toHaveLength(1);
  });

  it("4b. deleting a category never deletes its recipes", async () => {
    const own = await alice.createCategory({ name: "מרקים", groupName: "weekday", icon: "soup" }, false);
    const lunch = await catId(alice, "ארוחת צהריים");
    const r = await alice.createRecipe(input({ categoryIds: [own.id, lunch] }));
    await alice.deleteCategory(own.id);
    const after = await alice.getRecipe(r.id);
    expect(after).not.toBeNull();
    expect(after!.categoryIds).toEqual([lunch]);
  });

  it("5. editing other fields preserves the category relationships", async () => {
    const mains = await catId(alice, "מנות עיקריות");
    const lunch = await catId(alice, "ארוחת צהריים");
    const r = await alice.createRecipe(input({ categoryIds: [mains, lunch] }));
    await alice.updateRecipe(r.id, { ...input({ categoryIds: r.categoryIds }), title: "עוף בתנור – גרסה 2" });
    const updated = await alice.getRecipe(r.id);
    expect(updated!.title).toBe("עוף בתנור – גרסה 2");
    expect(updated!.categoryIds.sort()).toEqual([mains, lunch].sort());
  });

  it("allows a recipe with no category and ignores unknown category ids", async () => {
    expect((await alice.createRecipe(input({ categoryIds: [] }))).categoryIds).toEqual([]);
    expect((await alice.createRecipe(input({ categoryIds: ["nope"] }))).categoryIds).toEqual([]);
  });
});

describe("recipe content", () => {
  it("keeps ingredient and step order, and original quantities", async () => {
    const r = await alice.createRecipe(input());
    expect(r.ingredients.map((i) => [i.name, i.quantity, i.unit])).toEqual([
      ["עוף", "1", "יחידה"],
      ["פפריקה", "2", "כפות"],
    ]);
    expect(r.steps.map((s) => s.description)).toEqual(["לתבל", "לאפות"]);
  });

  it("deletes a recipe together with its ingredients, steps and links", async () => {
    const mains = await catId(alice, "מנות עיקריות");
    const r = await alice.createRecipe(input({ categoryIds: [mains], imageUrl: "/api/images/x.webp" }));
    expect((await alice.deleteRecipe(r.id)).imageUrl).toBe("/api/images/x.webp");
    expect(await alice.getRecipe(r.id)).toBeNull();
    expect((await alice.listCategories()).find((c) => c.id === mains)!.recipeCount).toBe(0);
  });

  it("validates: empty title rejected, empty rows dropped, bad source link rejected", () => {
    expect(recipeInputSchema.safeParse({ ...input(), title: "  " }).success).toBe(false);
    const parsed = recipeInputSchema.parse({
      ...input(),
      ingredients: [{ name: "", quantity: "", unit: "" }, { name: "מלח", quantity: "", unit: "" }],
      steps: [{ description: " " }],
      sourceUrl: "",
    });
    expect(parsed.ingredients.map((i) => i.name)).toEqual(["מלח"]);
    expect(parsed.steps).toEqual([]);
    expect(parsed.sourceUrl).toBeNull();
    expect(recipeInputSchema.safeParse({ ...input(), sourceUrl: "javascript:alert(1)" }).success).toBe(false);
  });

  it("stores and clears the source URL", async () => {
    const r = await alice.createRecipe(input({ sourceUrl: "https://example.co.il/r/1" }));
    expect(r.sourceUrl).toBe("https://example.co.il/r/1");
    await alice.updateRecipe(r.id, input({ sourceUrl: null }));
    expect((await alice.getRecipe(r.id))!.sourceUrl).toBeNull();
  });
});

describe("המתכונים שלי – privacy between users", () => {
  it("a private recipe is visible only to its owner", async () => {
    const r = await alice.createRecipe(input({ title: "המתכון של אליס" }));
    expect((await alice.listRecipes()).map((x) => x.id)).toEqual([r.id]);
    expect(await bob.listRecipes()).toEqual([]);
    expect(await bob.getRecipe(r.id)).toBeNull();
    expect((await alice.getRecipe(r.id))!.isMine).toBe(true);
  });

  it("another user cannot edit, delete or favorite someone's private recipe", async () => {
    const r = await alice.createRecipe(input());
    await expect(bob.updateRecipe(r.id, input({ title: "פריצה" }))).rejects.toThrow(/לא נמצא/);
    await expect(bob.deleteRecipe(r.id)).rejects.toThrow(/לא נמצא/);
    await expect(bob.setFavorite(r.id, true)).rejects.toThrow(/לא נמצא/);
    expect((await alice.getRecipe(r.id))!.title).toBe("עוף בתנור");
  });

  it("category counts only include recipes the viewer can see", async () => {
    const mains = await catId(alice, "מנות עיקריות");
    await alice.createRecipe(input({ categoryIds: [mains] }));
    expect((await bob.listCategories()).find((c) => c.id === mains)!.recipeCount).toBe(0);
  });
});

describe("מתכונים כלליים – admin code", () => {
  it("a regular user cannot add a general recipe", async () => {
    await expect(alice.createRecipe(input({ visibility: "general" }))).rejects.toThrow(/קוד מנהל/);
  });

  it("an admin's general recipe is visible to everyone, but only admins can edit it", async () => {
    const g = await admin.createRecipe(input({ title: "חלה של שבת", visibility: "general" }));
    for (const svc of [alice, bob]) {
      const seen = await svc.getRecipe(g.id);
      expect(seen).toMatchObject({ title: "חלה של שבת", visibility: "general", isMine: false });
      expect(svc.canEdit(seen!)).toBe(false);
    }
    await expect(alice.updateRecipe(g.id, input({ visibility: "general" }))).rejects.toThrow(/רק מנהל/);
    await expect(alice.deleteRecipe(g.id)).rejects.toThrow(/רק מנהל/);
  });

  it("a user cannot move their recipe to general without the code, an admin can", async () => {
    const r = await alice.createRecipe(input());
    await expect(alice.updateRecipe(r.id, input({ visibility: "general" }))).rejects.toThrow(/קוד מנהל/);
    const own = await admin.createRecipe(input({ title: "של המנהלת" }));
    await admin.updateRecipe(own.id, input({ title: "של המנהלת", visibility: "general" }));
    expect((await bob.getRecipe(own.id))!.visibility).toBe("general");
  });

  it("a wrong admin code is refused; changing ADMIN_CODE revokes admin rights", async () => {
    await expect(accounts.activateAdmin(alice.viewer.userId, "guess")).rejects.toThrow(/שגוי/);
    expect((await asService(alice.viewer)).viewer.isAdmin).toBe(false);
    process.env.ADMIN_CODE = "new-code";
    expect((await asService(admin.viewer)).viewer.isAdmin).toBe(false);
  });

  it("general recipes can only use shared categories", async () => {
    const own = await admin.createCategory({ name: "פרטית", groupName: "weekday", icon: "soup" }, false);
    const mains = await catId(admin, "מנות עיקריות");
    const g = await admin.createRecipe(input({ visibility: "general", categoryIds: [own.id, mains] }));
    expect(g.categoryIds).toEqual([mains]);
  });

  it("anyone can copy a general recipe into their own recipes, with its own photo file", async () => {
    const g = await admin.createRecipe(input({ title: "קציצות", visibility: "general", imageUrl: "/api/images/g.webp" }));
    const copy = await alice.copyToMine(g.id, noImages.copy);
    expect(copy).toMatchObject({ title: "קציצות", visibility: "private", isMine: true, imageUrl: "/api/images/g.webp#copy" });
    await alice.updateRecipe(copy.id, input({ title: "הקציצות שלי" }));
    expect((await bob.getRecipe(g.id))!.title).toBe("קציצות"); // the general one is untouched
    expect((await bob.listRecipes()).map((r) => r.id)).toEqual([g.id]); // bob doesn't see alice's copy
  });
});

describe("favorites are per user", () => {
  it("marking a general recipe as favorite affects only that user", async () => {
    const g = await admin.createRecipe(input({ visibility: "general" }));
    await alice.setFavorite(g.id, true);
    expect((await alice.listRecipes()).find((r) => r.id === g.id)!.isFavorite).toBe(true);
    expect((await bob.listRecipes()).find((r) => r.id === g.id)!.isFavorite).toBe(false);
    await alice.setFavorite(g.id, false);
    expect((await alice.getRecipe(g.id))!.isFavorite).toBe(false);
  });

  it("the form's favorite toggle is saved for the author", async () => {
    const r = await alice.createRecipe(input({ isFavorite: true }));
    expect((await alice.getRecipe(r.id))!.isFavorite).toBe(true);
  });
});

describe("categories: shared and personal", () => {
  it("a personal category is visible only to its owner; shared ones need an admin", async () => {
    await alice.createCategory({ name: "מרקים", groupName: "weekday", icon: "soup" }, false);
    expect((await alice.listCategories()).some((c) => c.name === "מרקים")).toBe(true);
    expect((await bob.listCategories()).some((c) => c.name === "מרקים")).toBe(false);
    await expect(alice.createCategory({ name: "חגים", groupName: "weekday", icon: "star" }, true)).rejects.toThrow(/מנהל/);
    await admin.createCategory({ name: "חגים", groupName: "weekday", icon: "star" }, true);
    expect((await bob.listCategories()).some((c) => c.name === "חגים")).toBe(true);
  });

  it("only admins can rename or delete shared categories; duplicates are refused", async () => {
    const salads = await catId(alice, "סלטים");
    await expect(alice.updateCategory(salads, { name: "x", groupName: "shabbat", icon: "salad" })).rejects.toThrow(/מנהל/);
    await expect(alice.deleteCategory(salads)).rejects.toThrow(/מנהל/);
    await expect(alice.createCategory({ name: "סלטים", groupName: "shabbat", icon: "salad" }, false)).rejects.toThrow(
      /כבר קיימת/,
    );
    // Two users may each have their own category with the same name.
    await alice.createCategory({ name: "מרקים", groupName: "weekday", icon: "soup" }, false);
    await bob.createCategory({ name: "מרקים", groupName: "weekday", icon: "soup" }, false);
  });

  it("reorders categories within their group", async () => {
    const own = await alice.createCategory({ name: "פשטידות", groupName: "shabbat", icon: "cake" }, false);
    await alice.moveCategory(own.id, "up");
    const shabbat = (await alice.listCategories()).filter((c) => c.groupName === "shabbat").map((c) => c.name);
    expect(shabbat.slice(-2)).toEqual(["פשטידות", "מנה אחרונה"]);
  });
});

describe("accounts", () => {
  it("logs in with the right password only, with one message for both mistakes", async () => {
    expect((await accounts.login("ALICE@example.com ", "secret-pass")).name).toBe("אליס");
    await expect(accounts.login("alice@example.com", "wrong")).rejects.toThrow("האימייל או הסיסמה שגויים");
    await expect(accounts.login("nobody@example.com", "secret-pass")).rejects.toThrow("האימייל או הסיסמה שגויים");
  });

  it("refuses a second account with the same email", async () => {
    await expect(accounts.register({ name: "שוב", email: "Alice@Example.com", password: "secret-pass" })).rejects.toThrow(
      /כבר קיים/,
    );
  });

  it("requires the signup code when SIGNUP_CODE is set", async () => {
    process.env.SIGNUP_CODE = "family";
    await expect(accounts.register({ name: "x", email: "x@example.com", password: "secret-pass" })).rejects.toThrow(
      /קוד ההרשמה/,
    );
    await accounts.register({ name: "x", email: "x@example.com", password: "secret-pass", signupCode: "family" });
  });

  it("sessions resolve to the user, and stop working after logout", async () => {
    const token = await accounts.startSession(alice.viewer.userId);
    expect((await accounts.viewerForToken(token))!.name).toBe("אליס");
    expect(await accounts.viewerForToken("forged-token")).toBeNull();
    await accounts.endSession(token);
    expect(await accounts.viewerForToken(token)).toBeNull();
  });

  it("stores only a scrypt hash of the password", async () => {
    const u = (await repo.findUserByEmail("alice@example.com"))!;
    expect(u.passwordHash).toMatch(/^scrypt\$/);
    expect(u.passwordHash).not.toContain("secret-pass");
  });
});

describe("9. persistence and upgrade", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "recipes-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("data survives closing and reopening the database", async () => {
    const file = path.join(dir, "recipes.db");
    const first = new SqliteRecipeRepository(file);
    const user = await new AccountService(first).register({ name: "א", email: "a@x.com", password: "secret-pass" });
    const svc = new RecipeService(first, toViewer(user));
    const mains = (await svc.listCategories())[1].id;
    const r = await svc.createRecipe(input({ categoryIds: [mains], isFavorite: true }));
    first.close();

    const second = new SqliteRecipeRepository(file);
    const again = await new RecipeService(second, toViewer(user)).getRecipe(r.id);
    expect(again).toMatchObject({ title: "עוף בתנור", categoryIds: [mains], isFavorite: true });
    expect(await second.listCategories(user.id)).toHaveLength(7); // not re-seeded
    second.close();
  });

  it("upgrades a database from before accounts: the first account gets the recipes and favorites", async () => {
    const file = path.join(dir, "old.db");
    const old = new DatabaseSync(file);
    old.exec(`
      CREATE TABLE recipes (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
        image_url TEXT, preparation_time INTEGER, cooking_time INTEGER, servings INTEGER, notes TEXT NOT NULL DEFAULT '',
        source_url TEXT, is_favorite INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE TABLE categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, group_name TEXT NOT NULL, icon TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0, sort_order INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
        UNIQUE (group_name, name));
      CREATE TABLE recipe_categories (recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
        category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE, PRIMARY KEY (recipe_id, category_id));
      INSERT INTO categories VALUES ('c1', 'סלטים', 'shabbat', 'salad', 1, 0, '2026-01-01');
      INSERT INTO recipes (id, title, is_favorite, created_at, updated_at) VALUES ('r1', 'סלט ישן', 1, '2026-01-01', '2026-01-01');
      INSERT INTO recipe_categories VALUES ('r1', 'c1');
    `);
    old.close();

    const upgraded = new SqliteRecipeRepository(file);
    const user = await new AccountService(upgraded).register({ name: "בעלת הספר", email: "me@x.com", password: "secret-pass" });
    const svc = new RecipeService(upgraded, toViewer(user));
    expect(await svc.getRecipe("r1")).toMatchObject({ title: "סלט ישן", isMine: true, isFavorite: true, categoryIds: ["c1"] });
    // The old table-wide UNIQUE is gone: a user may now have a personal "סלטים" in another group.
    await svc.createCategory({ name: "סלטים", groupName: "weekday", icon: "salad" }, false);

    // A second account does not see the first one's recipes.
    const other = await new AccountService(upgraded).register({ name: "אחר", email: "o@x.com", password: "secret-pass" });
    expect(await new RecipeService(upgraded, toViewer(other)).listRecipes()).toEqual([]);
    upgraded.close();
  });
});

describe("backup export / import", () => {
  it("exports only the viewer's own recipes and re-imports without duplicates", async () => {
    const soups = await alice.createCategory({ name: "מרקים", groupName: "weekday", icon: "soup" }, false);
    const mains = await catId(alice, "מנות עיקריות");
    await alice.createRecipe(input({ categoryIds: [mains, soups.id] }));
    await admin.createRecipe(input({ title: "כללי", visibility: "general" }));
    const backup = await exportBackup(alice, noImages);
    expect(backup.recipes.map((r) => r.title)).toEqual(["עוף בתנור"]);

    // Bob imports Alice's backup: he gets his own private copy and her personal category.
    const first = await importBackup(bob, noImages, backup);
    expect(first).toEqual({ recipesAdded: 1, recipesSkipped: 0, categoriesAdded: 1 });
    const imported = (await bob.listRecipes()).find((r) => r.isMine)!;
    expect(imported.visibility).toBe("private");
    const names = (await bob.listCategories()).filter((c) => imported.categoryIds.includes(c.id)).map((c) => c.name);
    expect(names.sort()).toEqual(["מנות עיקריות", "מרקים"]);

    expect(await importBackup(bob, noImages, backup)).toEqual({ recipesAdded: 0, recipesSkipped: 1, categoriesAdded: 0 });
  });

  it("does not duplicate hand-written backups without UUIDs (matched by title)", async () => {
    const backup = {
      app: "my-recipe-book" as const,
      version: 1 as const,
      exportedAt: new Date().toISOString(),
      categories: [],
      recipes: [
        { id: "r-1", title: "שקשוקה", description: "", notes: "", isFavorite: false, categoryIds: [], ingredients: [], steps: [] },
      ],
    };
    expect((await importBackup(alice, noImages, backup)).recipesAdded).toBe(1);
    expect(await importBackup(alice, noImages, backup)).toEqual({ recipesAdded: 0, recipesSkipped: 1, categoriesAdded: 0 });
  });
});
