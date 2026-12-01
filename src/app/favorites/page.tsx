import type { Metadata } from "next";
import Link from "next/link";
import { Heart } from "lucide-react";
import { getService } from "@/lib/auth/session";
import { RecipeBrowser } from "@/components/recipe-browser";
import { parseBrowserState } from "@/lib/domain/browser-state";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { btn } from "@/components/ui/button";

export const metadata: Metadata = { title: "מועדפים" };

export default async function FavoritesPage({ searchParams }: PageProps<"/favorites">) {
  const sp = await searchParams;
  const svc = await getService();
  const [recipes, categories] = await Promise.all([svc.listRecipes(), svc.listCategories()]);
  const favorites = recipes.filter((r) => r.isFavorite);

  return (
    <>
      <PageHeader
        title="המועדפים שלי"
        subtitle="המתכונים שהכי אהובים עליך"
        icon={
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-rose-light text-rose-dark">
            <Heart className="h-7 w-7 fill-current" aria-hidden />
          </span>
        }
        crumbs={[{ href: "/favorites", label: "מועדפים" }]}
      />
      <RecipeBrowser
        recipes={favorites}
        categories={categories}
        initial={{ ...parseBrowserState(sp), favorites: false }}
        lockFavorites
        emptyState={
          <EmptyState
            title="עדיין אין מתכונים מועדפים"
            action={
              <Link href="/recipes" className={btn("secondary", "lg")}>
                לכל המתכונים
              </Link>
            }
          >
            לחיצה על הלב ❤️ בכרטיס של מתכון תוסיף אותו לכאן.
          </EmptyState>
        }
      />
    </>
  );
}
