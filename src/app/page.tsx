import Link from "next/link";
import { ArrowLeft, Heart, Moon, Plus, Sun } from "lucide-react";
import { getService } from "@/lib/auth/session";
import { groupLabel, sortGroups, type CategoryWithCount, type RecipeSummary } from "@/lib/domain/types";
import { CategoryCard } from "@/components/category-card";
import { RecipeCard, RecipeGrid } from "@/components/recipe-card";
import { SearchBar } from "@/components/search-bar";
import { EmptyState } from "@/components/ui/empty-state";
import { btn } from "@/components/ui/button";
import { CategoryIcon } from "@/components/category-icon";

function SectionTitle({ title, href, linkLabel, icon }: { title: string; href?: string; linkLabel?: string; icon?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <h2 className="flex items-center gap-3 text-2xl font-bold sm:text-[1.75rem]">
        {icon}
        {title}
      </h2>
      {href && (
        <Link href={href} className="inline-flex items-center gap-1 text-[0.95rem] font-semibold text-brown hover:underline">
          {linkLabel}
          <ArrowLeft className="h-4 w-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}

function groupIcon(group: string) {
  if (group === "shabbat") return <span className="grid h-10 w-10 place-items-center rounded-full bg-rose-light text-rose-dark"><Moon className="h-5 w-5" aria-hidden /></span>;
  if (group === "weekday") return <span className="grid h-10 w-10 place-items-center rounded-full bg-sage-light text-sage-dark"><Sun className="h-5 w-5" aria-hidden /></span>;
  return <span className="grid h-10 w-10 place-items-center rounded-full bg-beige text-brown"><CategoryIcon icon="sparkles" className="h-5 w-5" /></span>;
}

function coverFor(category: CategoryWithCount, recipes: RecipeSummary[]) {
  return recipes.find((r) => r.imageUrl && r.categoryIds.includes(category.id))?.imageUrl ?? null;
}

export default async function HomePage() {
  const svc = await getService();
  const [categories, recipes] = await Promise.all([svc.listCategories(), svc.listRecipes()]);
  const favorites = recipes.filter((r) => r.isFavorite);
  const recent = recipes.slice(0, 8);
  const groups = sortGroups(categories.map((c) => c.groupName));
  // Built-in sections are always shown (even if all their categories were deleted, they simply show nothing).
  const shownGroups = groups.filter((g) => categories.some((c) => c.groupName === g));

  return (
    <div className="space-y-14 sm:space-y-16">
      {/* Hero */}
      <section className="relative animate-fade-up overflow-hidden rounded-[2rem] bg-beige/60 px-6 py-10 sm:px-12 sm:py-14">
        <div className="pointer-events-none absolute -top-16 -start-16 h-56 w-56 rounded-full bg-rose/30 blur-2xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-20 end-0 h-64 w-64 rounded-full bg-sage/30 blur-2xl" aria-hidden />
        <div className="relative flex flex-col items-start gap-6">
          <div>
            <p className="mb-2 text-[0.95rem] font-semibold text-sage-dark">ספר המתכונים שלי</p>
            <h1 className="text-4xl font-bold sm:text-5xl">מה מבשלים היום?</h1>
            <p className="mt-3 max-w-lg text-lg text-ink-soft">
              כל המתכונים האהובים שלך, במקום אחד חם ומסודר – לשבת וליום חול.
            </p>
          </div>
          <SearchBar />
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/recipes/new" className={btn("primary", "lg")}>
              <Plus className="h-5 w-5" aria-hidden />
              הוספת מתכון חדש
            </Link>
            <dl className="flex gap-5 text-ink-soft">
              <div className="flex items-baseline gap-1.5">
                <dt className="sr-only">מתכונים</dt>
                <dd className="font-display text-2xl font-bold text-ink">{recipes.length}</dd>
                <span aria-hidden>מתכונים</span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="sr-only">מועדפים</dt>
                <dd className="font-display text-2xl font-bold text-ink">{favorites.length}</dd>
                <span aria-hidden>מועדפים</span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="sr-only">קטגוריות</dt>
                <dd className="font-display text-2xl font-bold text-ink">{categories.length}</dd>
                <span aria-hidden>קטגוריות</span>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Category groups: שבת, יום חול, then custom groups */}
      {shownGroups.map((group) => {
        const cats = categories.filter((c) => c.groupName === group);
        return (
          <section key={group} aria-labelledby={`group-${group}`}>
            <div id={`group-${group}`}>
              <SectionTitle title={groupLabel(group)} icon={groupIcon(group)} href={`/recipes?group=${encodeURIComponent(group)}`} linkLabel={`כל מתכוני ${groupLabel(group)}`} />
            </div>
            <div className={`grid grid-cols-2 gap-4 sm:gap-5 ${cats.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
              {cats.map((c, i) => (
                <CategoryCard key={c.id} category={c} coverUrl={coverFor(c, recipes)} index={i} />
              ))}
            </div>
          </section>
        );
      })}

      {recipes.length === 0 ? (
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
      ) : (
        <>
          <section aria-labelledby="favorites-title">
            <div id="favorites-title">
              <SectionTitle
                title="המועדפים שלי"
                icon={<span className="grid h-10 w-10 place-items-center rounded-full bg-rose-light text-rose-dark"><Heart className="h-5 w-5 fill-current" aria-hidden /></span>}
                href={favorites.length ? "/favorites" : undefined}
                linkLabel="לכל המועדפים"
              />
            </div>
            {favorites.length === 0 ? (
              <p className="card px-6 py-8 text-center text-ink-soft">
                עוד לא סימנת מתכונים כמועדפים. לחיצה על הלב ❤️ בכרטיס מתכון תוסיף אותו לכאן.
              </p>
            ) : (
              <RecipeGrid>
                {favorites.slice(0, 4).map((r, i) => (
                  <RecipeCard key={r.id} recipe={r} categories={categories} index={i} />
                ))}
              </RecipeGrid>
            )}
          </section>

          <section aria-labelledby="recent-title">
            <div id="recent-title">
              <SectionTitle title="נוספו לאחרונה" href="/recipes?sort=recent" linkLabel="לכל המתכונים" />
            </div>
            <RecipeGrid>
              {recent.map((r, i) => (
                <RecipeCard key={r.id} recipe={r} categories={categories} index={i} />
              ))}
            </RecipeGrid>
          </section>
        </>
      )}
    </div>
  );
}
