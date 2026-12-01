"use client";

import { useEffect } from "react";
import Link from "next/link";
import { btn } from "@/components/ui/button";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="card mx-auto max-w-lg px-6 py-12 text-center">
      <h1 className="text-2xl font-bold">אופס, משהו השתבש</h1>
      <p className="mt-2 text-ink-soft">לא הצלחנו לטעון את הדף. המתכונים שלך שמורים – אפשר לנסות שוב.</p>
      <div className="mt-6 flex justify-center gap-3">
        <button type="button" className={btn("primary")} onClick={reset}>
          לנסות שוב
        </button>
        <Link href="/" className={btn("secondary")}>
          לעמוד הראשי
        </Link>
      </div>
    </div>
  );
}
