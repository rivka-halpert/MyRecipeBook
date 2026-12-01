"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Upload } from "lucide-react";
import { btn } from "./ui/button";
import { useToast } from "./ui/toast";

export function BackupPanel({ recipeCount }: { recipeCount: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const toast = useToast();
  const router = useRouter();

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const text = await file.text();
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error("הקובץ אינו קובץ JSON תקין");
      }
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        recipesAdded?: number;
        recipesSkipped?: number;
        categoriesAdded?: number;
      };
      if (!res.ok) throw new Error(json.error ?? "הייבוא נכשל");
      const msg = `נוספו ${json.recipesAdded} מתכונים${json.categoriesAdded ? ` ו־${json.categoriesAdded} קטגוריות` : ""}${
        json.recipesSkipped ? `. ${json.recipesSkipped} מתכונים כבר היו בספר ולא שוכפלו` : ""
      }.`;
      setResult(msg);
      toast("הייבוא הושלם ✨");
      router.refresh();
    } catch (e) {
      toast(e instanceof Error ? e.message : "הייבוא נכשל", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="card p-6 sm:p-7" aria-labelledby="export-title">
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-sage-light text-sage-dark">
          <Download className="h-6 w-6" aria-hidden />
        </span>
        <h2 id="export-title" className="text-xl font-bold">
          ייצוא גיבוי
        </h2>
        <p className="mt-2 text-ink-soft">
          הורדת קובץ JSON עם {recipeCount} &quot;המתכונים שלי&quot;, הקטגוריות והתמונות שלהם. מומלץ לשמור עותק מדי פעם.
        </p>
        <a href="/api/export" className={btn("primary", "md", "mt-5")} download>
          <Download className="h-4 w-4" aria-hidden />
          הורדת קובץ גיבוי
        </a>
      </section>

      <section className="card p-6 sm:p-7" aria-labelledby="import-title">
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-rose-light text-rose-dark">
          <Upload className="h-6 w-6" aria-hidden />
        </span>
        <h2 id="import-title" className="text-xl font-bold">
          ייבוא מגיבוי
        </h2>
        <p className="mt-2 text-ink-soft">
          טעינת מתכונים מקובץ גיבוי אל &quot;המתכונים שלי&quot;. מתכונים שכבר קיימים לא ישוכפלו ולא יידרסו.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          id="import-file"
          onChange={(e) => {
            void onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button type="button" className={btn("secondary", "md", "mt-5")} onClick={() => inputRef.current?.click()} disabled={busy}>
          <Upload className="h-4 w-4" aria-hidden />
          {busy ? "מייבא…" : "בחירת קובץ גיבוי"}
        </button>
        {result && (
          <p className="mt-4 rounded-xl bg-sage-light px-4 py-3 text-sm text-ink" role="status">
            {result}
          </p>
        )}
      </section>
    </div>
  );
}
