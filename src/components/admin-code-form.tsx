"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { activateAdminAction } from "@/app/actions";
import { btn } from "./ui/button";
import { useToast } from "./ui/toast";

/** Asks for the admin code and unlocks adding/editing general recipes for this account. */
export function AdminCodeForm({ onActivated, compact = false }: { onActivated?: () => void; compact?: boolean }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const res = await activateAdminAction(code);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCode("");
      toast("הרשאות מנהל הופעלו ✨");
      router.refresh();
      onActivated?.();
    });

  return (
    <div>
      <div className={`flex gap-2 ${compact ? "" : "max-w-sm"}`}>
        <div className="relative flex-1">
          <KeyRound className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" aria-hidden />
          <label htmlFor="admin-code" className="sr-only">
            קוד מנהל
          </label>
          <input
            id="admin-code"
            type="password"
            autoComplete="off"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (code && !pending) submit();
              }
            }}
            placeholder="קוד מנהל"
            className="field ps-10"
            aria-invalid={!!error}
          />
        </div>
        <button type="button" className={btn("primary")} onClick={submit} disabled={!code || pending}>
          {pending ? "בודק…" : "אישור"}
        </button>
      </div>
      {error && (
        <p className="mt-2 text-sm font-semibold text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
