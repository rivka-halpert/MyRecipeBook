"use client";

import { useState, useTransition } from "react";
import { Link2, Loader2, Sparkles } from "lucide-react";
import { importRecipeFromUrlAction } from "@/app/actions";
import type { UrlImportResult } from "@/lib/data/url-import";
import { btn } from "@/components/ui/button";

/** "Import from a link" box shown at the top of the new-recipe form. */
export function UrlImporter({ onImported }: { onImported: (data: UrlImportResult) => void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const res = await importRecipeFromUrlAction(url);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onImported(res.data);
      setUrl("");
    });
  };

  return (
    <section className="rounded-[var(--radius-card)] bg-sage-light/70 p-5 sm:p-6" aria-labelledby="url-import-title">
      <h2 id="url-import-title" className="flex items-center gap-2 text-lg font-bold sm:text-xl">
        <Sparkles className="h-5 w-5 text-sage-dark" aria-hidden />
        ייבוא מקישור
      </h2>
      <p className="hint mt-1">יש קישור למתכון מאתר? מדביקים אותו כאן והטופס יתמלא אוטומטית – אחר כך אפשר לבדוק, לתקן ולשמור.</p>
      {/* Not a nested <form>: this lives inside the recipe form. Enter triggers the import instead of saving. */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          {/* Physical right/left on purpose: the URL field itself is LTR inside an RTL page. */}
          <Link2 className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-soft" aria-hidden />
          <label htmlFor="import-url" className="sr-only">
            קישור למתכון
          </label>
          <input
            id="import-url"
            type="url"
            inputMode="url"
            dir="ltr"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (url.trim() && !pending) submit();
              }
            }}
            placeholder="https://…"
            className="field pr-12 pl-4 text-left"
            aria-invalid={!!error}
            aria-describedby={error ? "import-url-error" : undefined}
            disabled={pending}
          />
        </div>
        <button type="button" className={btn("primary", "md", "sm:min-w-32")} onClick={submit} disabled={pending || !url.trim()}>
          {pending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              קורא את הדף…
            </>
          ) : (
            "ייבוא"
          )}
        </button>
      </div>
      {error && (
        <p id="import-url-error" className="mt-2 text-sm font-semibold text-danger" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
