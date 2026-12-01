import type { Metadata } from "next";
import { Database } from "lucide-react";
import { getBackend } from "@/lib/data";
import { getService } from "@/lib/auth/session";
import { BackupPanel } from "@/components/backup-panel";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "גיבוי ושחזור" };

export default async function BackupPage() {
  const svc = await getService();
  const [all, categories] = await Promise.all([svc.listRecipes(), svc.listCategories()]);
  // A personal backup holds "המתכונים שלי"; general recipes belong to everyone.
  const recipes = all.filter((r) => r.isMine);
  const favorites = recipes.filter((r) => r.isFavorite).length;
  const withImages = recipes.filter((r) => r.imageUrl).length;
  const kind = getBackend().kind;

  const stats = [
    ["המתכונים שלי", recipes.length],
    ["מועדפים", favorites],
    ["עם תמונה", withImages],
    ["קטגוריות אישיות", categories.filter((c) => c.ownerId === svc.viewer.userId).length],
  ] as const;

  return (
    <>
      <PageHeader
        title="גיבוי ושחזור"
        subtitle="כדי שהמתכונים שלך יהיו תמיד בטוחים"
        crumbs={[{ href: "/backup", label: "גיבוי" }]}
      />
      <dl className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="card px-5 py-4">
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="font-display text-3xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <BackupPanel recipeCount={recipes.length} />
      <p className="mt-8 flex items-center gap-2 text-sm text-ink-soft">
        <Database className="h-4 w-4" aria-hidden />
        {kind === "supabase"
          ? "הנתונים נשמרים ב־Supabase (מסד נתונים ואחסון תמונות בענן)."
          : "הנתונים נשמרים במחשב הזה (מסד נתונים SQLite ותיקיית תמונות בתיקייה data)."}
      </p>
    </>
  );
}
