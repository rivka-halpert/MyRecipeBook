import { extractRecipeFromHtml, type ImportedRecipe } from "@/lib/domain/recipe-import";
import type { ImageStore } from "./image-store";
import { MAX_UPLOAD_BYTES, optimizeImage } from "./images";
import { decodeHtml, safeFetch, SafeFetchError } from "./safe-fetch";

export interface UrlImportResult extends ImportedRecipe {
  sourceUrl: string;
  /** Set when the page was read but its photo could not be downloaded. */
  imageFailed: boolean;
}

const MAX_HTML_BYTES = 5 * 1024 * 1024;

/**
 * Reads a recipe page and returns form-ready data. Nothing is saved as a recipe here; only the photo
 * is downloaded and stored, so the recipe keeps working even if the original site changes.
 */
export async function importRecipeFromUrl(url: string, images: ImageStore): Promise<UrlImportResult> {
  const page = await safeFetch(url, {
    maxBytes: MAX_HTML_BYTES,
    accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
  });
  if (page.contentType && !/html|xml/i.test(page.contentType)) {
    throw new SafeFetchError("הקישור אינו מוביל לדף אינטרנט");
  }
  const recipe = extractRecipeFromHtml(decodeHtml(page.body, page.contentType), page.finalUrl);
  if (!recipe) throw new SafeFetchError("לא מצאנו מתכון בדף הזה");

  let imageUrl: string | null = null;
  let imageFailed = false;
  if (recipe.imageUrl) {
    try {
      const img = await safeFetch(recipe.imageUrl, { maxBytes: MAX_UPLOAD_BYTES, accept: "image/*" });
      if (img.contentType && !img.contentType.startsWith("image/")) throw new Error("not an image");
      imageUrl = await images.save(await optimizeImage(img.body), "image/webp");
    } catch {
      imageFailed = true; // the recipe text is still useful without the photo
    }
  }

  return { ...recipe, imageUrl, imageFailed, sourceUrl: url.trim() };
}
