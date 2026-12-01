import type { Metadata } from "next";
import { getService } from "@/lib/auth/session";
import { RecipeForm } from "@/components/recipe-form/recipe-form";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "מתכון חדש" };

export default async function NewRecipePage({ searchParams }: PageProps<"/recipes/new">) {
  const { category, visibility } = await searchParams;
  const svc = await getService();
  const categories = await svc.listCategories();
  const preselected = typeof category === "string" && categories.some((c) => c.id === category) ? [category] : [];

  return (
    <>
      <PageHeader
        title="מתכון חדש"
        subtitle="רק שם המתכון הוא חובה – את כל השאר אפשר להשלים גם אחר כך."
        crumbs={[{ href: "/recipes/new", label: "מתכון חדש" }]}
      />
      <RecipeForm
        categories={categories}
        initialCategoryIds={preselected}
        isAdmin={svc.viewer.isAdmin}
        viewerId={svc.viewer.userId}
        initialVisibility={visibility === "general" ? "general" : "private"}
      />
    </>
  );
}
