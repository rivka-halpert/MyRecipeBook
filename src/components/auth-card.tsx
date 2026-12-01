import type { InputHTMLAttributes, ReactNode } from "react";
import { BookHeart } from "lucide-react";

/** Centered card used by the login and registration pages. */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="grid min-h-[75vh] place-items-center">
      <div className="card w-full max-w-sm animate-fade-up p-7 text-center sm:p-8">
        <span className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-full bg-rose-light text-rose-dark">
          <BookHeart className="h-8 w-8" strokeWidth={1.5} aria-hidden />
        </span>
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mb-6 mt-1 text-ink-soft">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}

export function AuthField({
  label,
  hint,
  ...props
}: { label: string; hint?: string; name: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = `auth-${props.name}`;
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input id={id} className={`field ${props.dir === "ltr" ? "text-left" : ""}`} required {...props} />
      {hint && <p className="hint mt-1">{hint}</p>}
    </div>
  );
}
