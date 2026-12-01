import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { getService } from "@/lib/auth/session";
import { RecipeBrowser } from "@/components/recipe-browser";
import { parseBrowserState } from "@/lib/domain/browser-state";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { btn } from "@/components/ui/button";

export const metadata: Metadata = { title: "המתכונים" };

export default async function RecipesPage({ searchParams }: PageProps<"/recipes">) {
  const sp = await searchParams;
  const svc = await getService();
  const [recipes, categories] = await Promise.all([svc.listRecipes(), svc.listCategories()]);

  return (
    <>
      <PageHeader
        title="המתכונים"
        subtitle="המתכונים שלי והמתכונים הכלליים – חיפוש, סינון ומיון"
        crumbs={[{ href: "/recipes", label: "המתכונים" }]}
        actions={
          <Link href="/recipes/new" className={btn("primary")}>
            <Plus className="h-4 w-4" aria-hidden />
            מתכון חדש
          </Link>
        }
      />
      <RecipeBrowser
        // Header links switch the scope via the URL: start fresh from it.
        key={typeof sp.scope === "string" ? sp.scope : "all"}
        recipes={recipes}
        categories={categories}
        initial={parseBrowserState(sp)}
        emptyState={
          <EmptyState
            title="עדיין אין כאן מתכונים"
            action={
              <Link href="/recipes/new" className={btn("primary", "lg")}>
                <Plus className="h-5 w-5" aria-hidden />
                להוספת המתכון הראשון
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
