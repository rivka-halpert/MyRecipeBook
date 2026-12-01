import path from "node:path";
import type { RecipeRepository } from "./repository";
import { SqliteRecipeRepository } from "./sqlite-repository";
import { SupabaseRecipeRepository } from "./supabase-repository";
import { LocalImageStore, SupabaseImageStore, type ImageStore } from "./image-store";

/**
 * Chooses the storage backend from environment variables:
 *  - SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY → Supabase (PostgreSQL + Storage)
 *  - otherwise → local SQLite file + image folder under DATA_DIR (default ./data)
 * This module is server-only. Pages and actions go through lib/auth/session.ts (getService), which adds
 * the signed-in user and the permission rules on top.
 */

interface Backend {
  kind: "supabase" | "local";
  repo: RecipeRepository;
  images: ImageStore;
}

/**
 * Bump when the data layer changes shape (new columns, migrations). The dev server keeps the cached
 * backend across hot reloads, so a new version makes it build a fresh one that runs the new code.
 */
const BACKEND_VERSION = 3;

const g = globalThis as unknown as { __recipeBackend?: Backend & { version: number } };

function createBackend(): Backend {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) {
    return {
      kind: "supabase",
      repo: new SupabaseRecipeRepository(url, key),
      images: new SupabaseImageStore(url, key),
    };
  }
  // turbopackIgnore: the data folder is runtime state, not something to bundle or trace.
  const dataDir = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(process.cwd(), "data"));
  return {
    kind: "local",
    repo: new SqliteRecipeRepository(path.join(dataDir, "recipes.db")),
    images: new LocalImageStore(path.join(dataDir, "uploads")),
  };
}

export function getBackend(): Backend {
  // Cached on globalThis so dev hot-reloads don't open a new database connection each time.
  if (g.__recipeBackend?.version !== BACKEND_VERSION) {
    g.__recipeBackend = { ...createBackend(), version: BACKEND_VERSION };
  }
  return g.__recipeBackend;
}

