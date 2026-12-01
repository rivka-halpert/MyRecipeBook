"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { BookHeart, Globe, Heart, House, LogOut, Plus, ShieldCheck, Tags, UserRound } from "lucide-react";
import { btn } from "./ui/button";
import { logoutAction } from "@/app/actions";

interface NavItem {
  href: string;
  label: string;
  short?: string;
  Icon: typeof House;
  /** For /recipes links: which scope tab this item stands for. */
  scope?: "mine" | "general";
}

const NAV: NavItem[] = [
  { href: "/", label: "ראשי", Icon: House },
  { href: "/recipes?scope=mine", label: "המתכונים שלי", short: "שלי", Icon: BookHeart, scope: "mine" },
  { href: "/recipes?scope=general", label: "מתכונים כלליים", short: "כלליים", Icon: Globe, scope: "general" },
  { href: "/favorites", label: "מועדפים", Icon: Heart },
  { href: "/categories", label: "קטגוריות", Icon: Tags },
];

const NO_HEADER = ["/login", "/register"];

export function SiteHeader({ user }: { user: { name: string; isAdmin: boolean } | null }) {
  const pathname = usePathname();
  const scope = useSearchParams().get("scope");
  if (NO_HEADER.includes(pathname) || !user) return null;

  const isActive = (item: NavItem) => {
    if (item.href === "/") return pathname === "/";
    if (item.scope) return pathname === "/recipes" && scope === item.scope;
    return pathname === item.href || pathname.startsWith(item.href + "/");
  };
  const mobile = [NAV[0], NAV[1], null, NAV[2], NAV[3]];

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-beige/80 bg-cream/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="group flex items-center gap-2.5" aria-label="ספר המתכונים שלי – לעמוד הראשי">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-rose-light text-rose-dark transition-transform duration-300 group-hover:-rotate-6">
              <BookHeart className="h-5 w-5" strokeWidth={1.7} aria-hidden />
            </span>
            <span className="leading-tight">
              <span className="block font-display text-lg font-bold text-ink">ספר המתכונים שלי</span>
              <span className="hidden text-[0.68rem] tracking-[0.2em] text-ink-soft min-[400px]:block" dir="ltr">
                MY RECIPE BOOK
              </span>
            </span>
          </Link>

          <nav aria-label="ניווט ראשי" className="hidden items-center gap-1 xl:flex">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item) ? "page" : undefined}
                className="rounded-full px-3.5 py-2 text-[0.95rem] text-ink-soft transition-colors hover:bg-beige/60 hover:text-ink aria-[current=page]:bg-beige aria-[current=page]:font-semibold aria-[current=page]:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1.5">
            <span className="hidden md:block">
              <Link href="/recipes/new" className={btn("primary", "md")}>
                <Plus className="h-4 w-4" aria-hidden />
                מתכון חדש
              </Link>
            </span>
            <Link
              href="/account"
              className="flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-ink-soft transition-colors hover:bg-beige/60 hover:text-ink"
              title="החשבון שלי"
            >
              {user.isAdmin ? (
                <ShieldCheck className="h-5 w-5 text-sage-dark" aria-label="מנהל" />
              ) : (
                <UserRound className="h-5 w-5" aria-hidden />
              )}
              <span className="max-w-24 truncate">{user.name}</span>
            </Link>
            <form action={logoutAction}>
              <button type="submit" className={btn("ghost", "icon")} aria-label="יציאה מהחשבון" title="יציאה">
                <LogOut className="h-5 w-5" />
              </button>
            </form>
          </div>
        </div>
        <nav aria-label="ניווט משני" className="hidden border-t border-beige/60 md:block xl:hidden">
          <ul className="mx-auto flex max-w-6xl gap-1 px-4 py-1.5 sm:px-6">
            {[...NAV, { href: "/backup", label: "גיבוי", Icon: House }].map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item) ? "page" : undefined}
                  className="block rounded-full px-3.5 py-1.5 text-[0.95rem] text-ink-soft hover:bg-beige/60 hover:text-ink aria-[current=page]:bg-beige aria-[current=page]:font-semibold aria-[current=page]:text-ink"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="ניווט תחתון"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-beige bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5 items-end">
          {mobile.map((item) =>
            item ? (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item) ? "page" : undefined}
                  className="flex flex-col items-center gap-0.5 py-2.5 text-[0.72rem] text-ink-soft aria-[current=page]:font-semibold aria-[current=page]:text-brown"
                >
                  <item.Icon className="h-5 w-5" aria-hidden />
                  {item.short ?? item.label}
                </Link>
              </li>
            ) : (
              <li key="new" className="flex justify-center">
                <Link
                  href="/recipes/new"
                  className="-mt-5 grid h-14 w-14 place-items-center rounded-full bg-brown text-cream shadow-lift ring-4 ring-cream transition-transform active:scale-95"
                  aria-label="הוספת מתכון חדש"
                >
                  <Plus className="h-6 w-6" />
                </Link>
              </li>
            ),
          )}
        </ul>
      </nav>
    </>
  );
}
