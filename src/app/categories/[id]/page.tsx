import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { getService } from "@/lib/auth/session";
import { groupLabel } from "@/lib/domain/types";
import { recipeCountLabel } from "@/lib/format";
import { RecipeBrowser } from "@/components/recipe-browser";
import { parseBrowserState } from "@/lib/domain/browser-state";
import { CategoryIcon } from "@/components/category-icon";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { btn } from "@/components/ui/button";

export async function generateMetadata({ params }: PageProps<"/categories/[id]">): Promise<Metadata> {
  const { id } = await params;
  const c = await (await getService()).getCategory(id);
  return { title: c?.name ?? "קטגוריה" };
}

export default async function CategoryPage({ params, searchParams }: PageProps<"/categories/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const svc = await getService();
  const [categories, recipes] = await Promise.all([svc.listCategories(), svc.listRecipes()]);
  const category = categories.find((c) => c.id === id);
  if (!category) notFound();

  // A recipe linked to several categories is the same record – it simply appears here too.
  const inCategory = recipes.filter((r) => r.categoryIds.includes(category.id));
  const addHref = `/recipes/new?category=${category.id}`;

  return (
    <>
      <PageHeader
        title={category.name}
        subtitle={`${groupLabel(category.groupName)} · ${recipeCountLabel(inCategory.length)}`}
        icon={
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-sage-light text-sage-dark">
            <CategoryIcon icon={category.icon} className="h-7 w-7" />
          </span>
        }
        crumbs={[
          { href: `/recipes?group=${encodeURIComponent(category.groupName)}`, label: groupLabel(category.groupName) },
          { href: `/categories/${category.id}`, label: category.name },
        ]}
        actions={
          <Link href={addHref} className={btn("primary")}>
            <Plus className="h-4 w-4" aria-hidden />
            מתכון חדש ב{category.name}
          </Link>
        }
      />
      <RecipeBrowser
        recipes={inCategory}
        categories={categories}
        initial={{ ...parseBrowserState(sp), category: null, group: null }}
        lockCategory
        emptyState={
          <EmptyState
            title={`עדיין אין כאן מתכונים`}
            action={
              <Link href={addHref} className={btn("primary", "lg")}>
                <Plus className="h-5 w-5" aria-hidden />
                הוספת מתכון ל{category.name}
              </Link>
            }
          >
            זה הזמן להוסיף את המתכון הראשון שלך! ❤️
          </EmptyState>
        }
      />
    </>
  );
}
