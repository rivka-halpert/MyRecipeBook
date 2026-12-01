import type { Backup } from "@/lib/domain/schemas";
import type { RecipeInput } from "@/lib/domain/types";
import type { RecipeService } from "@/lib/services/recipes";
import type { ImportResult } from "./repository";
import { LOCAL_IMAGE_PREFIX, type ImageStore } from "./image-store";
import { dataUrlToBuffer, optimizeImage } from "./images";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function imageToDataUrl(url: string, images: ImageStore): Promise<string | null> {
  try {
    let buf: Buffer | null = null;
    if (url.startsWith(LOCAL_IMAGE_PREFIX) && images.read) {
      buf = await images.read(url.slice(LOCAL_IMAGE_PREFIX.length));
    } else if (/^https?:\/\//.test(url)) {
      const res = await fetch(url);
      if (res.ok) buf = Buffer.from(await res.arrayBuffer());
    }
    return buf ? `data:image/webp;base64,${buf.toString("base64")}` : null;
  } catch {
    return null;
  }
}

/**
 * Backup of the viewer's own recipes ("המתכונים שלי"), with images embedded as data URLs so the
 * file is self-contained. General recipes belong to everyone and are not part of a personal backup.
 */
export async function exportBackup(service: RecipeService, images: ImageStore): Promise<Backup> {
  const categories = await service.listCategories();
  const mine = (await service.listRecipes()).filter((r) => r.isMine);
  const recipes: Backup["recipes"] = [];
  for (const s of mine) {
    const r = await service.getRecipe(s.id);
    if (!r) continue;
    recipes.push({
      id: r.id,
      title: r.title,
      description: r.description,
      image: r.imageUrl ? await imageToDataUrl(r.imageUrl, images) : null,
      preparationTime: r.preparationTime,
      cookingTime: r.cookingTime,
      servings: r.servings,
      notes: r.notes,
      sourceUrl: r.sourceUrl,
      isFavorite: r.isFavorite,
      createdAt: r.createdAt,
      categoryIds: r.categoryIds,
      ingredients: r.ingredients.map(({ name, quantity, unit }) => ({ name, quantity, unit })),
      steps: r.steps.map(({ description }) => ({ description })),
    });
  }
  const used = new Set(recipes.flatMap((r) => r.categoryIds));
  return {
    app: "my-recipe-book",
    version: 1,
    exportedAt: new Date().toISOString(),
    categories: categories
      .filter((c) => used.has(c.id) || c.ownerId !== null)
      .map(({ id, name, groupName, icon, sortOrder }) => ({ id, name, groupName, icon, sortOrder })),
    recipes,
  };
}

/**
 * Imports a backup into "המתכונים שלי" without creating duplicates: categories are matched by group +
 * name (missing ones become the viewer's own), and recipes the viewer already has are skipped.
 */
export async function importBackup(service: RecipeService, images: ImageStore, backup: Backup): Promise<ImportResult> {
  const result: ImportResult = { recipesAdded: 0, recipesSkipped: 0, categoriesAdded: 0 };

  const existing = await service.listCategories();
  const categoryIdMap = new Map<string, string>();
  const ordered = [...backup.categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  for (const c of ordered) {
    const name = c.name.trim();
    const groupName = c.groupName.trim();
    if (!name || !groupName) continue;
    let match = existing.find((e) => e.groupName === groupName && e.name === name);
    if (!match) {
      const created = await service.createCategory({ name, groupName, icon: c.icon || "utensils" }, false);
      match = { ...created, recipeCount: 0 };
      existing.push(match);
      result.categoriesAdded++;
    }
    categoryIdMap.set(c.id, match.id);
  }

  const mine = (await service.listRecipes()).filter((r) => r.isMine);
  const myIds = new Set(mine.map((r) => r.id));
  const myTitles = new Set(mine.map((r) => r.title.trim()));

  for (const r of backup.recipes) {
    const hasUuid = UUID.test(r.id);
    // Real backups carry UUIDs; hand-written files may not, so fall back to matching by title.
    if ((hasUuid && myIds.has(r.id)) || myTitles.has(r.title.trim())) {
      result.recipesSkipped++;
      continue;
    }
    myTitles.add(r.title.trim());

    let imageUrl: string | null = null;
    if (r.image?.startsWith("data:")) {
      const buf = dataUrlToBuffer(r.image);
      if (buf) {
        try {
          imageUrl = await images.save(await optimizeImage(buf), "image/webp");
        } catch {
          imageUrl = null; // a broken image should not block the recipe itself
        }
      }
    } else if (r.image && /^https?:\/\//.test(r.image)) {
      imageUrl = r.image;
    }

    const input: RecipeInput = {
      title: r.title.trim(),
      description: r.description ?? "",
      imageUrl,
      preparationTime: r.preparationTime ?? null,
      cookingTime: r.cookingTime ?? null,
      servings: r.servings ?? null,
      notes: r.notes ?? "",
      sourceUrl: r.sourceUrl && /^https?:\/\//i.test(r.sourceUrl) ? r.sourceUrl : null,
      visibility: "private",
      isFavorite: r.isFavorite ?? false,
      categoryIds: r.categoryIds.map((id) => categoryIdMap.get(id)).filter((x): x is string => !!x),
      ingredients: r.ingredients.filter((i) => i.name.trim()),
      steps: r.steps.filter((s) => s.description.trim()),
    };
    // Keep the original id only if nobody on this server uses it yet (e.g. restoring onto a new server).
    const keepId = hasUuid && !(await service.idExists(r.id));
    await service.createRecipe(input, { id: keepId ? r.id : undefined, createdAt: r.createdAt });
    result.recipesAdded++;
  }
  return result;
}
