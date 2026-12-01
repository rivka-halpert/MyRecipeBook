import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock, ExternalLink, Flame, Globe, NotebookPen, Timer, Users } from "lucide-react";
import { getService } from "@/lib/auth/session";
import { groupLabel, totalTime } from "@/lib/domain/types";
import { formatDate, formatMinutes } from "@/lib/format";
import { CategoryIcon } from "@/components/category-icon";
import { FavoriteButton } from "@/components/favorite-button";
import { RecipeImage } from "@/components/recipe-image";
import { PageHeader } from "@/components/ui/page-header";
import { IngredientsPanel } from "@/components/recipe-view/ingredients-panel";
import { RecipeActions } from "@/components/recipe-view/recipe-actions";
import { ServingsProvider } from "@/components/recipe-view/servings-context";
import { StepsList } from "@/components/recipe-view/steps-list";

export async function generateMetadata({ params }: PageProps<"/recipes/[id]">): Promise<Metadata> {
  const { id } = await params;
  const recipe = await (await getService()).getRecipe(id);
  return { title: recipe?.title ?? "מתכון לא נמצא" };
}

function sourceLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-paper px-4 py-3 shadow-soft">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sage-light text-sage-dark">{icon}</span>
      <div className="leading-tight">
        <dt className="text-xs text-ink-soft">{label}</dt>
        <dd className="font-semibold">{value}</dd>
      </div>
    </div>
  );
}

export default async function RecipePage({ params }: PageProps<"/recipes/[id]">) {
  const { id } = await params;
  const svc = await getService();
  const [recipe, categories] = await Promise.all([svc.getRecipe(id), svc.listCategories()]);
  if (!recipe) notFound();

  const cats = categories.filter((c) => recipe.categoryIds.includes(c.id));
  const total = totalTime(recipe);

  return (
    <ServingsProvider original={recipe.servings}>
      <article>
        <PageHeader
          title={recipe.title}
          crumbs={[
            ...(cats[0] ? [{ href: `/categories/${cats[0].id}`, label: cats[0].name }] : [recipe.visibility === "general" ? { href: "/recipes?scope=general", label: "מתכונים כלליים" } : { href: "/recipes?scope=mine", label: "המתכונים שלי" }]),
            { href: `/recipes/${recipe.id}`, label: recipe.title },
          ]}
          actions={<FavoriteButton recipeId={recipe.id} isFavorite={recipe.isFavorite} variant="pill" />}
        />

        <div className="grid gap-8 lg:grid-cols-[1.15fr_1fr] lg:items-start">
          <div className={`overflow-hidden rounded-[1.75rem] shadow-soft ${recipe.imageUrl ? "" : "print:hidden"}`}>
            <RecipeImage src={recipe.imageUrl} alt={recipe.title} eager className="aspect-[4/3] w-full print:max-h-72" />
          </div>

          <div className="space-y-6">
            {recipe.visibility === "general" && (
              <p className="inline-flex items-center gap-2 rounded-full bg-rose-light px-3.5 py-1.5 text-sm font-semibold text-rose-dark">
                <Globe className="h-4 w-4" aria-hidden />
                מתכון כללי – גלוי לכל המשתמשים
              </p>
            )}
            {recipe.description && <p className="text-lg leading-relaxed text-ink-soft">{recipe.description}</p>}

            {cats.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="קטגוריות">
                {cats.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/categories/${c.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-sage-light px-3.5 py-1.5 text-sm text-sage-dark transition-colors hover:bg-sage hover:text-white"
                    >
                      <CategoryIcon icon={c.icon} className="h-4 w-4" />
                      <span className="opacity-75">{groupLabel(c.groupName)} ·</span> {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            <dl className="grid grid-cols-2 gap-3">
              {recipe.preparationTime != null && (
                <Stat icon={<Timer className="h-5 w-5" aria-hidden />} label="זמן הכנה" value={formatMinutes(recipe.preparationTime)} />
              )}
              {recipe.cookingTime != null && (
                <Stat icon={<Flame className="h-5 w-5" aria-hidden />} label="זמן בישול" value={formatMinutes(recipe.cookingTime)} />
              )}
              {total != null && recipe.preparationTime != null && recipe.cookingTime != null && (
                <Stat icon={<Clock className="h-5 w-5" aria-hidden />} label="סה״כ" value={formatMinutes(total)} />
              )}
              {recipe.servings != null && (
                <Stat icon={<Users className="h-5 w-5" aria-hidden />} label="מנות במקור" value={String(recipe.servings)} />
              )}
            </dl>

            <RecipeActions recipe={recipe} canEdit={svc.canEdit(recipe)} />
          </div>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:items-start">
          <section className="card p-5 sm:p-7 lg:sticky lg:top-24" aria-labelledby="ingredients-title">
            <h2 id="ingredients-title" className="mb-4 text-2xl font-bold">
              מצרכים
            </h2>
            <IngredientsPanel ingredients={recipe.ingredients} originalServings={recipe.servings} />
          </section>

          <div className="space-y-8">
            <section className="card p-5 sm:p-7" aria-labelledby="steps-title">
              <h2 id="steps-title" className="mb-4 text-2xl font-bold">
                אופן ההכנה
              </h2>
              <StepsList steps={recipe.steps} />
            </section>

            {recipe.notes && (
              <section className="print-break-avoid rounded-[var(--radius-card)] bg-rose-light/60 p-5 sm:p-7" aria-labelledby="notes-title">
                <h2 id="notes-title" className="mb-3 flex items-center gap-2 text-2xl font-bold">
                  <NotebookPen className="h-5 w-5 text-rose-dark" aria-hidden />
                  הערות וטיפים
                </h2>
                <p className="whitespace-pre-line leading-relaxed">{recipe.notes}</p>
              </section>
            )}
          </div>
        </div>

        <footer className="mt-10 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
          <span>
            נוסף ב־{formatDate(recipe.createdAt)}
            {recipe.updatedAt !== recipe.createdAt && <> · עודכן ב־{formatDate(recipe.updatedAt)}</>}
          </span>
          {recipe.sourceUrl && (
            <span className="inline-flex items-center gap-1">
              ·
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              מקור:{" "}
              <a
                href={recipe.sourceUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="font-semibold text-brown hover:underline"
                dir="ltr"
              >
                {sourceLabel(recipe.sourceUrl)}
              </a>
            </span>
          )}
        </footer>
      </article>
    </ServingsProvider>
  );
}
