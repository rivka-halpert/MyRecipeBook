import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getService } from "@/lib/auth/session";
import { RecipeForm } from "@/components/recipe-form/recipe-form";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "עריכת מתכון" };

export default async function EditRecipePage({ params }: PageProps<"/recipes/[id]/edit">) {
  const { id } = await params;
  const svc = await getService();
  const [recipe, categories] = await Promise.all([svc.getRecipe(id), svc.listCategories()]);
  if (!recipe) notFound();
  // Only the owner (or an admin, for general recipes) may edit; others go back to the recipe.
  if (!svc.canEdit(recipe)) redirect(`/recipes/${recipe.id}`);

  return (
    <>
      <PageHeader
        title="עריכת מתכון"
        subtitle={recipe.title}
        crumbs={[
          { href: `/recipes/${recipe.id}`, label: recipe.title },
          { href: `/recipes/${recipe.id}/edit`, label: "עריכה" },
        ]}
      />
      <RecipeForm categories={categories} recipe={recipe} isAdmin={svc.viewer.isAdmin} viewerId={svc.viewer.userId} />
    </>
  );
}
