import type { Metadata } from "next";
import { Globe, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { requireViewer } from "@/lib/auth/session";
import { adminCodeConfigured } from "@/lib/auth/crypto";
import { deactivateAdminAction, logoutAction } from "@/app/actions";
import { AdminCodeForm } from "@/components/admin-code-form";
import { PageHeader } from "@/components/ui/page-header";
import { btn } from "@/components/ui/button";

export const metadata: Metadata = { title: "החשבון שלי" };

export default async function AccountPage() {
  const viewer = await requireViewer();

  return (
    <>
      <PageHeader title="החשבון שלי" crumbs={[{ href: "/account", label: "החשבון שלי" }]} />
      <div className="grid gap-6 md:grid-cols-2">
        <section className="card p-6 sm:p-7" aria-labelledby="me-title">
          <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-sage-light text-sage-dark">
            <UserRound className="h-6 w-6" aria-hidden />
          </span>
          <h2 id="me-title" className="text-xl font-bold">
            {viewer.name}
          </h2>
          <p className="mt-1 text-ink-soft" dir="ltr">
            {viewer.email}
          </p>
          <p className="mt-4 text-ink-soft">
            &quot;המתכונים שלי&quot; גלויים רק לך. &quot;מתכונים כלליים&quot; גלויים לכל מי שיש לו חשבון.
          </p>
          <form action={logoutAction} className="mt-5">
            <button type="submit" className={btn("secondary")}>
              <LogOut className="h-4 w-4" aria-hidden />
              יציאה מהחשבון
            </button>
          </form>
        </section>

        <section className="card p-6 sm:p-7" aria-labelledby="admin-title">
          <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-rose-light text-rose-dark">
            {viewer.isAdmin ? <ShieldCheck className="h-6 w-6" aria-hidden /> : <Globe className="h-6 w-6" aria-hidden />}
          </span>
          <h2 id="admin-title" className="text-xl font-bold">
            הרשאות מנהל
          </h2>
          {viewer.isAdmin ? (
            <>
              <p className="mt-2 text-ink-soft">
                יש לך הרשאות מנהל: אפשר להוסיף, לערוך ולמחוק מתכונים כלליים וקטגוריות משותפות.
              </p>
              <form action={deactivateAdminAction} className="mt-5">
                <button type="submit" className={btn("secondary")}>
                  ביטול הרשאות המנהל בחשבון הזה
                </button>
              </form>
            </>
          ) : adminCodeConfigured() ? (
            <>
              <p className="mb-4 mt-2 text-ink-soft">
                כדי להוסיף מתכונים לכלליים צריך להזין את קוד המנהל. ההרשאה נשמרת בחשבון שלך.
              </p>
              <AdminCodeForm />
            </>
          ) : (
            <p className="mt-2 text-ink-soft">
              עוד לא הוגדר קוד מנהל בשרת. מי שמתקין את האפליקציה מגדיר אותו במשתנה הסביבה ADMIN_CODE.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
