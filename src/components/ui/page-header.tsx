import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export interface Crumb {
  href: string;
  label: string;
}

/** Page title with breadcrumbs, so the user always knows where they are. */
export function PageHeader({
  title,
  subtitle,
  crumbs = [],
  actions,
  icon,
}: {
  title: string;
  subtitle?: ReactNode;
  crumbs?: Crumb[];
  actions?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <header className="mb-8 animate-fade-up">
      {crumbs.length > 0 && (
        <nav aria-label="נתיב ניווט" className="no-print mb-3">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-ink-soft">
            <li>
              <Link href="/" className="hover:text-ink hover:underline">
                ראשי
              </Link>
            </li>
            {crumbs.map((c) => (
              <li key={c.href} className="flex items-center gap-1">
                <ChevronLeft className="h-3.5 w-3.5 opacity-60" aria-hidden />
                <Link href={c.href} className="hover:text-ink hover:underline">
                  {c.label}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          {icon}
          <div>
            <h1 className="text-3xl font-bold sm:text-4xl">{title}</h1>
            {subtitle && <p className="mt-1 text-ink-soft">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}
