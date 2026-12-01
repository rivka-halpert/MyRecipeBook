import type { ReactNode } from "react";
import { BookHeart } from "lucide-react";

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center sm:py-16">
      <div className="mb-5 grid h-20 w-20 place-items-center rounded-full bg-rose-light text-rose-dark">
        <BookHeart className="h-9 w-9" strokeWidth={1.5} aria-hidden />
      </div>
      <h2 className="text-xl font-semibold sm:text-2xl">{title}</h2>
      {children && <div className="mt-2 max-w-md text-ink-soft">{children}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
