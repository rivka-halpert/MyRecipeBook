import type { Recipe } from "./types";
import { formatAmount, scaleQuantity } from "./scaling";

/** Plain-text version of a recipe, for "copy" and native sharing. `factor` scales the quantities. */
export function recipeToText(
  recipe: Pick<Recipe, "title" | "description" | "preparationTime" | "cookingTime" | "servings" | "notes" | "ingredients" | "steps"> & {
    sourceUrl?: string | null;
  },
  factor = 1,
): string {
  const lines: string[] = [recipe.title];
  if (recipe.description) lines.push("", recipe.description);

  const meta: string[] = [];
  if (recipe.preparationTime != null) meta.push(`זמן הכנה: ${recipe.preparationTime} דקות`);
  if (recipe.cookingTime != null) meta.push(`זמן בישול: ${recipe.cookingTime} דקות`);
  if (recipe.servings != null) meta.push(`מנות: ${formatAmount(recipe.servings * factor)}`);
  if (meta.length) lines.push("", meta.join(" | "));

  if (recipe.ingredients.length) {
    lines.push("", "מצרכים:");
    for (const i of recipe.ingredients) {
      const amount = [scaleQuantity(i.quantity, factor), i.unit].filter(Boolean).join(" ");
      lines.push(`• ${amount ? `${amount} ` : ""}${i.name}`);
    }
  }
  if (recipe.steps.length) {
    lines.push("", "אופן ההכנה:");
    recipe.steps.forEach((s, idx) => lines.push(`${idx + 1}. ${s.description}`));
  }
  if (recipe.notes) lines.push("", "הערות:", recipe.notes);
  if (recipe.sourceUrl) lines.push("", `מקור: ${recipe.sourceUrl}`);
  return lines.join("\n");
}
