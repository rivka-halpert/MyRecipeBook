import type { Metadata } from "next";
import { getService } from "@/lib/auth/session";
import { CategoryManager } from "@/components/category-manager";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "קטגוריות" };

export default async function CategoriesPage() {
  const svc = await getService();
  const categories = await svc.listCategories();
  return (
    <>
      <PageHeader
        title="ניהול קטגוריות"
        subtitle="קטגוריות משותפות לכולם וקטגוריות אישיות שלך. מחיקת קטגוריה לא מוחקת את המתכונים שבה."
        crumbs={[{ href: "/categories", label: "קטגוריות" }]}
      />
      <CategoryManager categories={categories} isAdmin={svc.viewer.isAdmin} viewerId={svc.viewer.userId} />
    </>
  );
}
