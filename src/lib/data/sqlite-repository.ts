import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { DEFAULT_CATEGORIES } from "@/lib/domain/defaults";
import type { Category, CategoryInput, RecipeInput, Visibility } from "@/lib/domain/types";
import {
  UserFacingError,
  type RecipeRepository,
  type StoredRecipe,
  type StoredRecipeSummary,
  type UserRecord,
} from "./repository";

const SCHEMA = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  admin_code_hash TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'general')),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  preparation_time INTEGER CHECK (preparation_time IS NULL OR preparation_time >= 0),
  cooking_time INTEGER CHECK (cooking_time IS NULL OR cooking_time >= 0),
  servings INTEGER CHECK (servings IS NULL OR servings > 0),
  notes TEXT NOT NULL DEFAULT '',
  source_url TEXT,
  is_favorite INTEGER NOT NULL DEFAULT 0, -- legacy (before accounts); favorites now live in the favorites table
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS recipes_created_at_idx ON recipes (created_at DESC);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  group_name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'utensils',
  is_default INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recipe_categories (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (recipe_id, category_id)
);
CREATE INDEX IF NOT EXISTS recipe_categories_category_idx ON recipe_categories (category_id);

CREATE TABLE IF NOT EXISTS ingredients (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  quantity TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ingredients_recipe_idx ON ingredients (recipe_id, sort_order);

CREATE TABLE IF NOT EXISTS preparation_steps (
  id TEXT PRIMARY KEY,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS steps_recipe_idx ON preparation_steps (recipe_id, sort_order);

CREATE TABLE IF NOT EXISTS favorites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, recipe_id)
);
`;

/** Indexes on columns that older databases only get in migrate(). */
const POST_MIGRATION = `
CREATE INDEX IF NOT EXISTS recipes_owner_idx ON recipes (owner_id);
CREATE INDEX IF NOT EXISTS recipes_visibility_idx ON recipes (visibility);
CREATE UNIQUE INDEX IF NOT EXISTS categories_owner_group_name_idx ON categories (ifnull(owner_id, ''), group_name, name);
`;

type Row = Record<string, unknown>;

const str = (v: unknown) => (v == null ? "" : String(v));
const strOrNull = (v: unknown) => (v == null ? null : String(v));
const numOrNull = (v: unknown) => (v == null ? null : Number(v));
const visibilityOf = (v: unknown): Visibility => (v === "general" ? "general" : "private");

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
    isDefault: Number(r.is_default) === 1,
    sortOrder: Number(r.sort_order),
    createdAt: str(r.created_at),
  };
}

function toSummary(r: Row): Omit<StoredRecipeSummary, "categoryIds" | "ingredientNames"> {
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

export class SqliteRecipeRepository implements RecipeRepository {
  private db: DatabaseSync;

  /** @param file path to the database file, or ":memory:" for tests. */
  constructor(file: string) {
    if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(SCHEMA);
    this.migrate();
    this.db.exec(POST_MIGRATION);
    this.seedDefaults();
  }

  close() {
    this.db.close();
  }

  private columns(table: string): string[] {
    return (this.db.prepare(`PRAGMA table_info(${table})`).all() as Row[]).map((c) => str(c.name));
  }

  /** Upgrades databases created by earlier versions (CREATE TABLE IF NOT EXISTS never changes a table). */
  private migrate() {
    const recipeCols = this.columns("recipes");
    if (!recipeCols.includes("source_url")) this.db.exec("ALTER TABLE recipes ADD COLUMN source_url TEXT");
    if (!recipeCols.includes("owner_id"))
      this.db.exec("ALTER TABLE recipes ADD COLUMN owner_id TEXT REFERENCES users(id) ON DELETE CASCADE");
    if (!recipeCols.includes("visibility"))
      this.db.exec(
        "ALTER TABLE recipes ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'general'))",
      );

    // Before accounts, category names were unique per group for everyone (a table-level UNIQUE that
    // cannot be dropped in SQLite). Now each user may have their own, so rebuild the table.
    if (!this.columns("categories").includes("owner_id")) {
      this.db.exec("PRAGMA foreign_keys = OFF");
      this.tx(() => {
        this.db.exec(`
          CREATE TABLE categories_new (
            id TEXT PRIMARY KEY,
            owner_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            name TEXT NOT NULL CHECK (length(trim(name)) > 0),
            group_name TEXT NOT NULL,
            icon TEXT NOT NULL DEFAULT 'utensils',
            is_default INTEGER NOT NULL DEFAULT 0,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
          );
          INSERT INTO categories_new (id, owner_id, name, group_name, icon, is_default, sort_order, created_at)
            SELECT id, NULL, name, group_name, icon, is_default, sort_order, created_at FROM categories;
          DROP TABLE categories;
          ALTER TABLE categories_new RENAME TO categories;
        `);
      });
      this.db.exec("PRAGMA foreign_keys = ON");
    }
  }

  private tx<T>(fn: () => T): T {
    this.db.exec("BEGIN");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  private seedDefaults() {
    const { n } = this.db.prepare("SELECT COUNT(*) AS n FROM categories WHERE owner_id IS NULL").get() as { n: number };
    if (n > 0) return;
    const now = new Date().toISOString();
    const insert = this.db.prepare(
      "INSERT INTO categories (id, owner_id, name, group_name, icon, is_default, sort_order, created_at) VALUES (?, NULL, ?, ?, ?, 1, ?, ?)",
    );
    this.tx(() => DEFAULT_CATEGORIES.forEach((c, i) => insert.run(randomUUID(), c.name, c.groupName, c.icon, i, now)));
  }

  // ---------- users & sessions ----------

  async countUsers(): Promise<number> {
    return Number((this.db.prepare("SELECT COUNT(*) AS n FROM users").get() as Row).n);
  }

  async createUser(u: { email: string; name: string; passwordHash: string }): Promise<UserRecord> {
    const id = randomUUID();
    try {
      this.db
        .prepare("INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)")
        .run(id, u.email, u.name, u.passwordHash, new Date().toISOString());
    } catch (e) {
      if (String((e as Error).message).includes("UNIQUE")) throw new UserFacingError("כבר קיים חשבון עם האימייל הזה");
      throw e;
    }
    return (await this.getUser(id))!;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const r = this.db.prepare("SELECT * FROM users WHERE email = ?").get(email) as Row | undefined;
    return r ? toUser(r) : null;
  }

  async getUser(id: string): Promise<UserRecord | null> {
    const r = this.db.prepare("SELECT * FROM users WHERE id = ?").get(id) as Row | undefined;
    return r ? toUser(r) : null;
  }

  async setUserAdminCodeHash(userId: string, hash: string | null): Promise<void> {
    this.db.prepare("UPDATE users SET admin_code_hash = ? WHERE id = ?").run(hash, userId);
  }

  async createSession(tokenHash: string, userId: string, expiresAt: string): Promise<void> {
    const now = new Date().toISOString();
    this.db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now); // housekeeping
    this.db
      .prepare("INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .run(tokenHash, userId, expiresAt, now);
  }

  async getSessionUser(tokenHash: string): Promise<UserRecord | null> {
    const r = this.db
      .prepare("SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?")
      .get(tokenHash, new Date().toISOString()) as Row | undefined;
    return r ? toUser(r) : null;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
  }

  async claimUnownedRecipes(userId: string): Promise<number> {
    return this.tx(() => {
      const now = new Date().toISOString();
      this.db
        .prepare(
          `INSERT OR IGNORE INTO favorites (user_id, recipe_id, created_at)
           SELECT ?, id, ? FROM recipes WHERE owner_id IS NULL AND is_favorite = 1`,
        )
        .run(userId, now);
      const res = this.db.prepare("UPDATE recipes SET owner_id = ? WHERE owner_id IS NULL").run(userId);
      return Number(res.changes);
    });
  }

  // ---------- categories ----------

  async listCategories(userId: string): Promise<Category[]> {
    return (
      this.db
        .prepare("SELECT * FROM categories WHERE owner_id IS NULL OR owner_id = ? ORDER BY sort_order, created_at")
        .all(userId) as Row[]
    ).map(toCategory);
  }

  async getCategory(id: string): Promise<Category | null> {
    const r = this.db.prepare("SELECT * FROM categories WHERE id = ?").get(id) as Row | undefined;
    return r ? toCategory(r) : null;
  }

  async createCategory(input: CategoryInput, ownerId: string | null): Promise<Category> {
    const { m } = this.db.prepare("SELECT COALESCE(MAX(sort_order), -1) AS m FROM categories").get() as { m: number };
    const id = randomUUID();
    this.db
      .prepare(
        "INSERT INTO categories (id, owner_id, name, group_name, icon, is_default, sort_order, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)",
      )
      .run(id, ownerId, input.name, input.groupName, input.icon, m + 1, new Date().toISOString());
    return (await this.getCategory(id))!;
  }

  async updateCategory(id: string, input: CategoryInput): Promise<Category> {
    this.db
      .prepare("UPDATE categories SET name = ?, group_name = ?, icon = ? WHERE id = ?")
      .run(input.name, input.groupName, input.icon, id);
    const c = await this.getCategory(id);
    if (!c) throw new UserFacingError("הקטגוריה לא נמצאה");
    return c;
  }

  async deleteCategory(id: string): Promise<void> {
    // ON DELETE CASCADE removes only the recipe_categories links; recipes are untouched.
    this.db.prepare("DELETE FROM categories WHERE id = ?").run(id);
  }

  async reorderCategories(orderedIds: string[]): Promise<void> {
    const set = this.db.prepare("UPDATE categories SET sort_order = ? WHERE id = ?");
    this.tx(() => orderedIds.forEach((id, i) => set.run(i, id)));
  }

  // ---------- recipes ----------

  async listRecipes(userId: string): Promise<StoredRecipeSummary[]> {
    const rows = this.db
      .prepare("SELECT * FROM recipes WHERE owner_id = ? OR visibility = 'general' ORDER BY created_at DESC")
      .all(userId) as Row[];
    const ids = new Set(rows.map((r) => str(r.id)));
    const links = this.db.prepare("SELECT recipe_id, category_id FROM recipe_categories").all() as Row[];
    const ingredients = this.db.prepare("SELECT recipe_id, name FROM ingredients ORDER BY sort_order").all() as Row[];

    const catsByRecipe = new Map<string, string[]>();
    for (const l of links) {
      const k = str(l.recipe_id);
      if (ids.has(k)) catsByRecipe.set(k, [...(catsByRecipe.get(k) ?? []), str(l.category_id)]);
    }
    const ingByRecipe = new Map<string, string[]>();
    for (const i of ingredients) {
      const k = str(i.recipe_id);
      if (ids.has(k)) ingByRecipe.set(k, [...(ingByRecipe.get(k) ?? []), str(i.name)]);
    }
    return rows.map((r) => ({
      ...toSummary(r),
      categoryIds: catsByRecipe.get(str(r.id)) ?? [],
      ingredientNames: ingByRecipe.get(str(r.id)) ?? [],
    }));
  }

  async getRecipe(id: string): Promise<StoredRecipe | null> {
    const r = this.db.prepare("SELECT * FROM recipes WHERE id = ?").get(id) as Row | undefined;
    if (!r) return null;
    const categoryIds = (
      this.db
        .prepare(
          `SELECT rc.category_id FROM recipe_categories rc JOIN categories c ON c.id = rc.category_id
           WHERE rc.recipe_id = ? ORDER BY c.sort_order`,
        )
        .all(id) as Row[]
    ).map((x) => str(x.category_id));
    const ingredients = (
      this.db.prepare("SELECT * FROM ingredients WHERE recipe_id = ? ORDER BY sort_order").all(id) as Row[]
    ).map((i) => ({
      id: str(i.id),
      name: str(i.name),
      quantity: str(i.quantity),
      unit: str(i.unit),
      sortOrder: Number(i.sort_order),
    }));
    const steps = (
      this.db.prepare("SELECT * FROM preparation_steps WHERE recipe_id = ? ORDER BY sort_order").all(id) as Row[]
    ).map((s) => ({ id: str(s.id), description: str(s.description), sortOrder: Number(s.sort_order) }));
    return { ...toSummary(r), notes: str(r.notes), sourceUrl: strOrNull(r.source_url), categoryIds, ingredients, steps };
  }

  /** Replaces the categories / ingredients / steps of a recipe. Must run inside a transaction. */
  private writeChildren(recipeId: string, input: RecipeInput) {
    this.db.prepare("DELETE FROM recipe_categories WHERE recipe_id = ?").run(recipeId);
    this.db.prepare("DELETE FROM ingredients WHERE recipe_id = ?").run(recipeId);
    this.db.prepare("DELETE FROM preparation_steps WHERE recipe_id = ?").run(recipeId);

    // INSERT OR IGNORE + the composite primary key guarantee one link per (recipe, category).
    // Unknown category ids (e.g. deleted in another tab) are skipped.
    const link = this.db.prepare(
      `INSERT OR IGNORE INTO recipe_categories (recipe_id, category_id) SELECT ?, id FROM categories WHERE id = ?`,
    );
    for (const cid of new Set(input.categoryIds)) link.run(recipeId, cid);

    const ing = this.db.prepare(
      "INSERT INTO ingredients (id, recipe_id, name, quantity, unit, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
    );
    input.ingredients.forEach((i, idx) => ing.run(randomUUID(), recipeId, i.name, i.quantity, i.unit, idx));

    const step = this.db.prepare(
      "INSERT INTO preparation_steps (id, recipe_id, description, sort_order) VALUES (?, ?, ?, ?)",
    );
    input.steps.forEach((s, idx) => step.run(randomUUID(), recipeId, s.description, idx));
  }

  async createRecipe(
    input: RecipeInput,
    opts: { ownerId: string; visibility: Visibility; id?: string; createdAt?: string },
  ): Promise<StoredRecipe> {
    const id = opts.id ?? randomUUID();
    const now = new Date().toISOString();
    this.tx(() => {
      this.db
        .prepare(
          `INSERT INTO recipes (id, owner_id, visibility, title, description, image_url, preparation_time, cooking_time,
             servings, notes, source_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          opts.ownerId,
          opts.visibility,
          input.title,
          input.description,
          input.imageUrl,
          input.preparationTime,
          input.cookingTime,
          input.servings,
          input.notes,
          input.sourceUrl ?? null,
          opts.createdAt ?? now,
          now,
        );
      this.writeChildren(id, input);
    });
    return (await this.getRecipe(id))!;
  }

  async updateRecipe(id: string, input: RecipeInput, visibility: Visibility): Promise<StoredRecipe> {
    this.tx(() => {
      const res = this.db
        .prepare(
          `UPDATE recipes SET visibility = ?, title = ?, description = ?, image_url = ?, preparation_time = ?,
             cooking_time = ?, servings = ?, notes = ?, source_url = ?, updated_at = ? WHERE id = ?`,
        )
        .run(
          visibility,
          input.title,
          input.description,
          input.imageUrl,
          input.preparationTime,
          input.cookingTime,
          input.servings,
          input.notes,
          input.sourceUrl ?? null,
          new Date().toISOString(),
          id,
        );
      if (Number(res.changes) === 0) throw new UserFacingError("המתכון לא נמצא");
      this.writeChildren(id, input);
    });
    return (await this.getRecipe(id))!;
  }

  async deleteRecipe(id: string): Promise<{ imageUrl: string | null }> {
    const r = this.db.prepare("SELECT image_url FROM recipes WHERE id = ?").get(id) as Row | undefined;
    this.db.prepare("DELETE FROM recipes WHERE id = ?").run(id);
    return { imageUrl: strOrNull(r?.image_url) };
  }

  // ---------- favorites ----------

  async listFavoriteIds(userId: string): Promise<string[]> {
    return (this.db.prepare("SELECT recipe_id FROM favorites WHERE user_id = ?").all(userId) as Row[]).map((r) =>
      str(r.recipe_id),
    );
  }

  async setFavorite(userId: string, recipeId: string, isFavorite: boolean): Promise<void> {
    if (isFavorite) {
      this.db
        .prepare("INSERT OR IGNORE INTO favorites (user_id, recipe_id, created_at) VALUES (?, ?, ?)")
        .run(userId, recipeId, new Date().toISOString());
    } else {
      this.db.prepare("DELETE FROM favorites WHERE user_id = ? AND recipe_id = ?").run(userId, recipeId);
    }
  }
}
